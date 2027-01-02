// Exercise the optional profiler with a deterministic WebGL timer and no browser.
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import * as T from 'three';
import {HISTORY,PerfProbe,buildBackendSwitchUrl} from '../devtool/perf/probe.js';
import {perfDevtoolPlugin} from '../devtool/perf/vite-plugin.mjs';

function fixture(timer=false){
  const noop=()=>{};
  const gl=Object.create({
    shaderSource:noop,attachShader:noop,compileShader:noop,linkProgram:noop,getProgramParameter:noop,
    bufferData:noop,bufferSubData:noop,texImage2D:noop,texSubImage2D:noop,
    getExtension:name=>timer&&name.startsWith('EXT_')?{}:null,isContextLost:()=>false,
    getParameter:()=>false,createQuery:()=>({}),deleteQuery:noop,beginQuery:(_,q)=>{q.ready=false},endQuery:noop,
    QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,getQueryParameter:(q,key)=>key===1?q.ready:q.ns
  });
  gl.linkProgram=()=>true;
  const info={programs:[],render:{calls:1,triangles:1},memory:{}};
  const probe=new PerfProbe({renderer:{getContext:()=>gl,info},state:{},canvas:{},settings:{},scale:1});
  return {gl,probe};
}

const {gl,probe:p}=fixture();
const link=gl.linkProgram,upload=gl.bufferSubData;
assert.deepEqual(Object.keys(gl),['linkProgram']);
p.startCapture();
assert.notEqual(gl.linkProgram,link);
assert.notEqual(gl.bufferSubData,upload);
const data=new Float32Array(1024);
p.noteRaf(100);p.beginFrame(100,16.7,90);
gl.bufferData(0,8192,0); // reservation, no payload
gl.bufferData(0,data,0,2,4);
gl.bufferSubData(0,0,data,25,3);
gl.bufferSubData(0,0,data,1022);
assert.equal(gl.linkProgram({}),true);
p.endFrame(190);
p.noteRaf(190);p.beginFrame(190,90,5);p.endFrame(195);
p.resetPacing(); // return from map
p.noteRaf(490);p.beginFrame(490,16);p.endFrame(494);
const opts={includeFrames:true,inspect:false};
const cap=p.stopCapture(opts);
assert.deepEqual(cap.frames.map(f=>f.dt),[16.7,90,16]);
assert.equal(cap.uploads.totalBytes,(4+3+2)*4);
assert.equal(cap.shaders.linksDuringCapture,1);
assert.equal(gl.linkProgram,link);
assert.equal(gl.bufferSubData,upload);
assert.deepEqual(Object.keys(gl),['linkProgram']);
p.setHudVisible(true);
let scans=0;
const stats=p.pacingStats.bind(p);
p.pacingStats=()=>{scans++;return stats()};
for(let i=0;i<HISTORY+30;i++){p.beginFrame(i*16,16);p.endFrame(i*16+1)}
assert.equal(scans,10);
p.setHudVisible(false);
assert.equal(gl.linkProgram,link);

const {probe:q}=fixture(true);
q.startCapture();
function draw(t){
  q.beginFrame(t,16);q.beginPass('main');q.endPass('main');q.endFrame(t+2);
}
draw(16);draw(32);
Object.assign(q.gpu.pending[0].queries[0].query,{ready:true,ns:5e6});
draw(48);draw(64);
const sample=q.stopCapture(opts);
assert.deepEqual(sample.frames.map(f=>f.gpuTotal),[5,null,null,null]);
assert.equal(sample.gpuMs.samples,1);
assert.equal(sample.gpuMs.byPass.main,5);
q.setHudVisible(true);
q.startCapture();draw(80);
const late=q.stopCapture(opts);
Object.assign(q.gpu.pending[0].queries[0].query,{ready:true,ns:4e6});
q.startCapture();draw(96);
assert.equal(q.stopCapture(opts).gpuMs,null);
assert.equal(late.frames[0].gpuTotal,null);
q.setHudVisible(false);

// A garden bed uses an instanced mesh. Its depth-only copy is on layer 1.
p.runtime.camera=new T.PerspectiveCamera();
p.runtime.scene=new T.Scene();
const plants=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial(),1);
plants.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-5));
const shadows=plants.clone();
shadows.layers.set(1);
p.runtime.scene.add(plants,shadows);
assert.equal(p.inspectView().totalVisibleTris,2);

for(const [url,enabled] of [['http://localhost/',false],['http://localhost/?perf=1',false],
  ['https://example.org/?perflog=1',false],['http://127.0.0.1/?perflog=1',true]]){
  globalThis.location=new URL(url);
  assert.equal(fixture().probe.active,enabled,url);
}
delete globalThis.location;

const root=mkdtempSync(join(tmpdir(),'madverse-probe-'));
try{
  const plugin=perfDevtoolPlugin(),routes=new Map();
  const cfg=plugin.config({root});
  assert.ok(cfg.server.watch.ignored.includes('**/devtool/perf/logs/*.json*'));
  plugin.configureServer({middlewares:{use:(k,v)=>routes.set(k,v)}});
  const data=p.buildSessionLog(),file=data.file;
  function post(url,origin='http://localhost:5174'){
    const req=Object.assign(new EventEmitter(),{method:'POST',url,socket:{remoteAddress:'127.0.0.1'},
      headers:{host:'localhost:5174',origin,'content-type':'application/json'}});
    const res={end(){}};
    routes.get('/__madverse_perf/log')(req,res);
    req.emit('data',Buffer.from(JSON.stringify({file,data})));req.emit('end');
    return res.statusCode;
  }
  assert.equal(post('/'),403);
  assert.equal(post('/?perflog=1','https://example.org'),403);
  assert.equal(post('/?perflog=1'),204);
  assert.equal(JSON.parse(readFileSync(join(root,'devtool/perf/logs',file))).file,file);
}finally{rmSync(root,{recursive:true,force:true})}

// Backend switcher URL helper preserves query params & hash and toggles renderer with perf=1.
assert.equal(
  buildBackendSwitchUrl('http://localhost:4173/?perf=1','webgpu'),
  'http://localhost:4173/?perf=1&renderer=webgl2'
);
assert.equal(
  buildBackendSwitchUrl('http://localhost:4173/?start=terrace&mode=walk&renderer=webgl2&stats=1#room=ABCD','webgl2'),
  'http://localhost:4173/?start=terrace&mode=walk&renderer=webgpu&stats=1&perf=1#room=ABCD'
);
assert.equal(
  buildBackendSwitchUrl('http://localhost:4173/?renderer=webgpu&renderer=webgl2&inside=union','webgpu'),
  'http://localhost:4173/?renderer=webgl2&inside=union&perf=1'
);

// WebGPU PerfProbe lifecycle: activates native timer on syncActive, reports gpu.supported, deactivates on close.
const timerCalls=[];
const nativeTimer={
  latest:null,
  setActive(on,interval){timerCalls.push([on,interval])},
};
const wgProbe=new PerfProbe({
  native:{adapter:{vendor:'apple',description:'Apple M3'},timer:nativeTimer},
  renderer:{info:{programs:[],render:{calls:6,triangles:1200},memory:{geometries:2,textures:1}}},
  state:{x:0,z:0,yaw:0,mode:'walk'},
  canvas:{width:1280,height:720},
  settings:{quality:'high',rays:'off'},
  scale:1,q:2,software:false,compact:false,
},{quietConsole:true});
assert.equal(wgProbe.backend,'webgpu');
assert.equal(wgProbe.gpu.supported,true);
assert.equal(wgProbe.active,false);
assert.deepEqual(timerCalls,[]);
wgProbe.setHudVisible(true);
assert.equal(wgProbe.active,true);
assert.deepEqual(timerCalls,[[true,8]]);
// Frame/pass hooks must not throw when !gl and gpu.supported === true.
wgProbe.beginFrame(100,16.67);
wgProbe.beginPass('main');
wgProbe.endPass('main');
nativeTimer.latest={passes:{scene:5.2},total:6.8,cpu:1.1,readback:0.5};
wgProbe.endFrame(104);
assert.equal(wgProbe.hasGpuSample,true);
assert.equal(wgProbe.snapshot().environment.gpuTimerSupported,true);
assert.equal(wgProbe.snapshot().environment.backend,'webgpu');
wgProbe.setHudVisible(false);
assert.equal(wgProbe.active,false);
assert.deepEqual(timerCalls,[[true,8],[false,undefined]]);
assert.equal(wgProbe.snapshot().environment.gpuTimerSupported,true);
console.log('Perf probe lifecycle, pacing, partial uploads, GPU samples, WebGPU gating and local log opt-in passed.');
wgProbe.runtime.renderer.info.memory.surfaceBytes=11185024;
wgProbe.startCapture();
for(const [i,passes] of [{scene:4,lawnCull:.5},{scene:6}].entries()){
  wgProbe.beginFrame(120+i*16,16);
  nativeTimer.latest={passes,total:passes.scene+1};
  wgProbe.endFrame(124+i*16)
}
const gpuCapture=wgProbe.stopCapture(opts);
assert.equal(gpuCapture.gpuMs.nativePasses.scene.avg,5);
assert.deepEqual(gpuCapture.gpuMs.nativePasses.lawnCull,{samples:1,avg:.5,p95:.5});
assert.equal(gpuCapture.memory.surfaceBytes,11185024);
