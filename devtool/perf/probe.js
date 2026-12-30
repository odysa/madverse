import * as T from 'three';

export const HISTORY=120;
export const PASS_DEFS=[
  {id:'shadow',label:'Shadow',color:'#f59e0b'},
  {id:'reflect',label:'Reflect',color:'#38bdf8'},
  {id:'main',label:'Main',color:'#34d399'},
  {id:'raylight',label:'RayLight',color:'#c084fc'},
  {id:'post',label:'Post',color:'#fb7185'},
  {id:'overlay',label:'Overlay',color:'#94a3b8'},
];
export const CPU_DEFS=[
  {id:'sim',label:'Sim & Life',color:'#60a5fa'},
  {id:'stream',label:'Streaming',color:'#fbbf24'},
  {id:'raybvh',label:'Ray BVH',color:'#c084fc'},
  {id:'render',label:'Draw JS',color:'#34d399'},
  {id:'ui',label:'UI & Map',color:'#94a3b8'},
];
const COMPLETION_STATUS_KHR=0x91B1;
const PERF_META=typeof __MADVERSE_PERF_META__!=='undefined'
  ?__MADVERSE_PERF_META__
  :{commit:'unknown',commitShort:'nogit',branch:'unknown',dirty:false,builtAt:null};

function isLocalPerfHost(){
  if(typeof location==='undefined')return false;
  if(!/^https?:$/.test(location.protocol))return false;
  if(!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname))return false;
  return new URLSearchParams(location.search).get('perflog')==='1';
}
function makeSessionFile(){
  const stamp=new Date().toISOString().replace(/\.\d+Z$/,'Z').replace(/:/g,'-');
  const commit=(PERF_META.commitShort||'nogit').replace(/[^0-9a-z]/gi,'').slice(0,12)||'nogit';
  const rand=Math.floor(Math.random()*0x1000000).toString(16).padStart(6,'0');
  return `${stamp}-${commit}-${rand}.json`;
}

export function fmtMs(v){
  if(v==null||!Number.isFinite(v))return '—';
  return v>=100?v.toFixed(0):v.toFixed(1);
}
export function fmtCount(n){
  if(!Number.isFinite(n))return '0';
  if(n>=1e6)return (n/1e6).toFixed(2)+'M';
  if(n>=1e3)return (n/1e3).toFixed(n>=1e5?0:1)+'k';
  return String(Math.round(n));
}
export function fmtBytes(b){
  if(!b||!Number.isFinite(b))return '0 B';
  if(b>=1048576)return (b/1048576).toFixed(1)+' MB';
  if(b>=1024)return Math.round(b/1024)+' KB';
  return Math.round(b)+' B';
}
export function shortenGpu(raw){
  if(!raw)return 'WebGL2 GPU';
  const s=raw.replace(/^ANGLE\s*\(/i,'').replace(/\)$/,'');
  const parts=s.split(',').map(p=>p.trim()).filter(Boolean);
  if(parts.length>=2){
    const core=parts[1].replace(/^ANGLE Metal Renderer:\s*/i,'').replace(/Direct3D\d+.*$/i,'').trim();
    if(core)return core;
  }
  return s.replace(/^ANGLE Metal Renderer:\s*/i,'').trim()||'WebGL2 GPU';
}

export function humanChunkName(raw){
  if(!raw)return 'Scene object';
  const m=/^([btg])(-?\d+)_(-?\d+)$/.exec(raw);
  if(m){
    const kind=m[1]==='b'?'Buildings':m[1]==='t'?'Trees':'Terrain';
    return `${kind} (${m[2]},${m[3]})`;
  }
  if(raw.startsWith('Tree line '))return 'Distant tree canopy';
  return raw;
}

function summarizeTiles(tiles){
  let b=0,t=0,g=0;
  for(const s of tiles){
    if(s[0]==='b')b++;else if(s[0]==='t')t++;else if(s[0]==='g')g++;
  }
  const parts=[];
  if(b)parts.push(`${b} building${b>1?'s':''}`);
  if(t)parts.push(`${t} tree${t>1?'s':''}`);
  if(g)parts.push(`${g} terrain`);
  if(!parts.length)return `${tiles.length} chunk${tiles.length>1?'s':''}`;
  return parts.join(', ');
}

function classifyShader(src){
  if(!src)return 'shader';
  if(src.includes('facadePoint')||src.includes('letterMask'))return 'facade';
  if(src.includes('shaftDepth')||src.includes('contactWithSun'))return 'optics-ao';
  if(src.includes('frameHistory')||src.includes('spatialWeight'))return 'optics-finish';
  if(src.includes('focusPoint')||src.includes('photoTaps'))return 'optics-dof';
  if(src.includes('rayHeader')||src.includes('rayAtlas'))return 'ray-trace';
  if(src.includes('mirrorVP')||src.includes('hasMirror'))return 'water';
  if(src.includes('groundMap'))return 'ground';
  if(src.includes('leafOrigin'))return 'foliage';
  if(src.includes('writeBlocker')||src.includes('sunVP'))return 'shadow';
  if(src.includes('skyDome'))return 'sky';
  if(src.includes('joint')||src.includes('actor'))return 'visitor';
  return 'shader';
}

function percentile(sorted,p){
  if(!sorted.length)return 0;
  return sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))];
}
function round2(v){return Number((v||0).toFixed(2))}

// Preserve both native prototype methods and any own methods set by the renderer.
function remember(gl,names){
  const own=names.map(name=>Object.getOwnPropertyDescriptor(gl,name));
  return ()=>names.forEach((name,i)=>{
    if(own[i])Object.defineProperty(gl,name,own[i]);
    else delete gl[name];
  });
}

function attachCompileHook(gl,previous){
  const stats=previous||{
    totalCompiles:0,totalLinks:0,totalMs:0,
    frameCompiles:0,frameLinks:0,frameMs:0,
    frameTags:new Set(),
    events:[],
    shaderTags:new WeakMap(),
    programTags:new WeakMap(),
    pushEvent(kind,tag,ms){
      this.events.push({time:performance.now(),kind,tag,ms:round2(ms)});
      if(this.events.length>80)this.events.shift();
    },
    resetFrame(){
      this.frameCompiles=0;this.frameLinks=0;this.frameMs=0;
      this.frameTags.clear();
    }
  };
  stats.detach=remember(gl,['shaderSource','attachShader','compileShader','linkProgram','getProgramParameter']);
  const origSource=gl.shaderSource.bind(gl);
  const origAttach=gl.attachShader.bind(gl);
  const origCompile=gl.compileShader.bind(gl);
  const origLink=gl.linkProgram.bind(gl);
  const origGetProgParam=gl.getProgramParameter.bind(gl);

  gl.shaderSource=function(shader,source){
    const tag=classifyShader(source);
    if(tag!=='shader'||!stats.shaderTags.has(shader))stats.shaderTags.set(shader,tag);
    return origSource(shader,source);
  };
  gl.attachShader=function(program,shader){
    const tag=stats.shaderTags.get(shader);
    if(tag&&(tag!=='shader'||!stats.programTags.has(program)))stats.programTags.set(program,tag);
    return origAttach(program,shader);
  };
  gl.compileShader=function(shader){
    const t0=performance.now();
    const out=origCompile(shader);
    const dt=performance.now()-t0;
    stats.totalCompiles++;stats.frameCompiles++;
    stats.totalMs+=dt;stats.frameMs+=dt;
    const tag=stats.shaderTags.get(shader)||'shader';
    stats.frameTags.add(tag);
    if(dt>=1)stats.pushEvent('compile',tag,dt);
    return out;
  };
  gl.linkProgram=function(program){
    const t0=performance.now();
    const out=origLink(program);
    const dt=performance.now()-t0;
    stats.totalLinks++;stats.frameLinks++;
    stats.totalMs+=dt;stats.frameMs+=dt;
    const tag=stats.programTags.get(program)||'shader';
    stats.frameTags.add(tag);
    stats.pushEvent('link',tag,dt);
    return out;
  };
  gl.getProgramParameter=function(program,pname){
    if(pname===gl.LINK_STATUS||pname===COMPLETION_STATUS_KHR){
      const t0=performance.now();
      const out=origGetProgParam(program,pname);
      const dt=performance.now()-t0;
      if(dt>.25){
        stats.totalMs+=dt;stats.frameMs+=dt;
        const tag=stats.programTags.get(program)||'shader';
        stats.frameTags.add(tag);
        if(dt>=1)stats.pushEvent('sync',tag,dt);
      }
      return out;
    }
    return origGetProgParam(program,pname);
  };
  return stats;
}

// WebGL 2 source offsets and lengths are elements, not bytes. A zero length
// means the entire remaining view. A numeric bufferData size has no payload.
function bufferBytes(data,start=0,length=0){
  const stride=data?.BYTES_PER_ELEMENT||1;
  const available=Math.max(0,(data?.byteLength||0)-start*stride);
  return length?Math.min(available,length*stride):available;
}

function estimateTexBytes(isSub,args){
  if(isSub){
    // texSubImage2D(target, level, xoffset, yoffset, width, height, format, type, pixels, [srcOffset])
    if(args.length>=9&&typeof args[4]==='number'&&typeof args[5]==='number'){
      const type=args[7];
      const bpp=type===5126?16:type===5131?8:4;
      return args[4]*args[5]*bpp;
    }
    const src=args[args.length-1];
    if(src&&(src.width||src.naturalWidth))return (src.naturalWidth||src.width)*(src.naturalHeight||src.height)*4;
    return 0;
  }
  // texImage2D(target, level, internalformat, width, height, border, format, type, pixels, [srcOffset])
  if(args.length>=9&&typeof args[3]==='number'&&typeof args[4]==='number'){
    const src=args[8];
    if(src===null||src===undefined)return 0; // empty render target allocation, not a CPU->GPU upload
    const type=args[7];
    const bpp=type===5126?16:type===5131?8:4;
    return args[3]*args[4]*bpp;
  }
  // 6-arg overload: texImage2D(target, level, internalformat, format, type, source)
  const src=args[5];
  if(src&&(src.width||src.naturalWidth))return (src.naturalWidth||src.width)*(src.naturalHeight||src.height)*4;
  return 0;
}

// Attached ONLY while PerfProbe is active; restored cleanly when disabled.
class UploadTracker{
  constructor(gl){
    this.gl=gl;
    this.installed=false;
    this.orig=null;
    this.resetFrame();
  }
  resetFrame(){
    this.texCount=0;this.texBytes=0;
    this.bufCount=0;this.bufBytes=0;
    this.ms=0;
  }
  install(){
    if(this.installed||!this.gl)return;
    const gl=this.gl,self=this;
    this.orig={
      texImage2D:gl.texImage2D,
      texSubImage2D:gl.texSubImage2D,
      bufferData:gl.bufferData,
      bufferSubData:gl.bufferSubData,
    };
    this.restore=remember(gl,Object.keys(this.orig));
    gl.texImage2D=function(...args){
      const bytes=estimateTexBytes(false,args);
      const t0=performance.now();
      const out=self.orig.texImage2D.apply(this,args);
      const dt=performance.now()-t0;
      if(bytes>0||dt>=.5){self.ms+=dt;self.texCount++;self.texBytes+=bytes}
      return out;
    };
    gl.texSubImage2D=function(...args){
      const bytes=estimateTexBytes(true,args);
      const t0=performance.now();
      const out=self.orig.texSubImage2D.apply(this,args);
      const dt=performance.now()-t0;
      if(bytes>0||dt>=.5){self.ms+=dt;self.texCount++;self.texBytes+=bytes}
      return out;
    };
    gl.bufferData=function(target,srcData,...rest){
      const t0=performance.now();
      const out=self.orig.bufferData.call(this,target,srcData,...rest);
      self.ms+=performance.now()-t0;
      self.bufCount++;
      self.bufBytes+=bufferBytes(srcData,rest[1],rest[2]);
      return out;
    };
    gl.bufferSubData=function(target,offset,srcData,...rest){
      const t0=performance.now();
      const out=self.orig.bufferSubData.call(this,target,offset,srcData,...rest);
      self.ms+=performance.now()-t0;
      self.bufCount++;
      self.bufBytes+=bufferBytes(srcData,rest[0],rest[1]);
      return out;
    };
    this.installed=true;
  }
  uninstall(){
    if(!this.installed||!this.gl||!this.orig)return;
    this.restore();
    this.restore=null;
    this.orig=null;
    this.installed=false;
  }
}

class GpuTimer{
  constructor(gl,onSample){
    this.gl=gl;
    this.onSample=onSample;
    this.supported=false;
    this.frameOnly=false;
    this.pool=[];
    this.pending=[];
    this.current=null;
    this.activeQuery=null;
  }
  enable(frameOnly){
    this.ext=this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.supported=!!this.ext;
    this.frameOnly=frameOnly;
  }
  acquire(){return this.pool.length?this.pool.pop():this.gl.createQuery()}
  release(q){
    if(!q)return;
    if(this.pool.length<48)this.pool.push(q);
    else if(!this.gl.isContextLost())this.gl.deleteQuery(q);
  }
  beginFrame(){
    if(!this.supported||this.gl.isContextLost())return;
    if(this.activeQuery)this.finishQuery();
    this.poll();
    this.current=[];
    this.activeQuery=null;
    if(this.frameOnly)this.startQuery('__frame');
  }
  startQuery(name){
    const q=this.acquire();
    if(!q)return;
    try{
      this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT,q);
      this.activeQuery={name,query:q};
    }catch{this.release(q)}
  }
  beginPass(name){
    if(!this.supported||this.frameOnly||!this.current||this.activeQuery||this.gl.isContextLost())return;
    if(this.current.length>=16)return;
    this.startQuery(name);
  }
  endPass(){
    if(this.frameOnly||!this.activeQuery)return;
    this.finishQuery();
  }
  finishQuery(){
    if(!this.activeQuery)return;
    const entry=this.activeQuery;
    this.activeQuery=null;
    if(this.gl.isContextLost())return;
    try{
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      this.current?.push(entry);
    }catch{this.release(entry.query)}
  }
  endFrame(record,captured){
    if(!this.current)return;
    if(this.current.length){
      // Attach the result to its originating frame, never to the frame
      // that happened to poll it. A sample can arrive several frames late.
      this.pending.push({queries:this.current,record,captured});
      while(this.pending.length>8){
        for(const e of this.pending.shift().queries)this.release(e.query);
      }
    }
    this.current=null;
  }
  poll(){
    if(!this.supported||!this.pending.length||this.gl.isContextLost())return;
    const {gl,ext}=this;
    if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
      while(this.pending.length){
        for(const e of this.pending.shift().queries)this.release(e.query);
      }
      return;
    }
    while(this.pending.length){
      const frame=this.pending[0],{queries}=frame;
      const last=queries[queries.length-1].query;
      if(!gl.getQueryParameter(last,gl.QUERY_RESULT_AVAILABLE))break;
      this.pending.shift();
      const sums=this.frameOnly?null:{};
      let total=0;
      for(const e of queries){
        const ns=gl.getQueryParameter(e.query,gl.QUERY_RESULT);
        const ms=Number.isFinite(ns)?ns/1e6:NaN;
        if(sums)sums[e.name]=(sums[e.name]||0)+ms;
        total+=ms;
        this.release(e.query);
      }
      if(Number.isFinite(total))this.onSample(frame,total,sums);
    }
  }
  reset(){
    if(this.activeQuery&&!this.gl?.isContextLost()){
      try{this.gl.endQuery(this.ext.TIME_ELAPSED_EXT)}catch{}
      this.release(this.activeQuery.query);
    }
    this.activeQuery=null;
    if(this.current){
      for(const e of this.current)this.release(e.query);
      this.current=null;
    }
    while(this.pending.length){
      for(const e of this.pending.shift().queries)this.release(e.query);
    }
    if(this.pool.length&&!this.gl.isContextLost())for(const q of this.pool)this.gl.deleteQuery(q);
    this.pool.length=0;
  }
}

export class PerfProbe{
  constructor(runtime){
    this.runtime=runtime;
    this.gl=runtime.renderer.getContext();
    this.compile=null;
    this.uploads=new UploadTracker(this.gl);
    this.gpuLabel='WebGL2 GPU';
    this.gpu=new GpuTimer(this.gl,(frame,total,sums)=>this.recordGpu(frame,total,sums));
    this.hud=null;
    this.hudVisible=false;
    this.capture=null;
    this.autoLog=isLocalPerfHost();
    this.sessionFile=makeSessionFile();
    this.sessionStartedAt=new Date().toISOString();
    this.sessionStartPerf=performance.now();
    this.sessionFrames=0;
    this.sessionSpikes=[];
    this.sessionByTag={};
    this.sessionByArea={};
    this.sessionTotalQualifying=0;
    this.sessionMaxDtMs=0;
    this.sessionDirty=false;
    this.sessionFlushTimer=0;
    this.sessionFlushDisabled=false;
    this.active=false;

    // Ring buffer of rendered frames
    this.history=new Array(HISTORY);
    this.head=0;
    this.count=0;
    this.baselineMs=16.67;
    this.lastPrograms=0;
    this.lastRayGen=0;
    this.lastRaf=0;
    this.maxRafGapSinceRender=0;
    this.longTaskMs=0;
    this.longTaskObserver=null;
    this.spikes=[];
    this.lastInspect=null;

    // Per-frame scratch accumulators
    this.inFrame=false;
    this.frameDt=0;
    this.cpuStarts={};
    this.cpuFrame={sim:0,stream:0,raybvh:0,render:0,ui:0};
    this.passStack=null;
    this.passCpu={shadow:0,reflect:0,main:0,raylight:0,post:0,overlay:0};
    this.passCalls={shadow:0,reflect:0,main:0,raylight:0,post:0,overlay:0};
    this.passTris={shadow:0,reflect:0,main:0,raylight:0,post:0,overlay:0};

    // Smoothed rolling metrics
    this.emaCpu={sim:0,stream:0,raybvh:0,render:0,ui:0,total:0};
    this.emaGpu={shadow:0,reflect:0,main:0,raylight:0,post:0,overlay:0,total:0};
    this.emaUploadMs=0;
    this.recentUploadInfo=null; // {time, bytes, ms, label}
    this.hasGpuSample=false;
    this.hasGpuPerPass=false;

    this.exposeGlobal();
    this.bindUnloadFlush();
    this.syncActive();
  }
  bindUnloadFlush(){
    if(!this.autoLog||typeof window==='undefined')return;
    const flushNow=()=>this.flushSessionLog(true);
    window.addEventListener('pagehide',flushNow);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flushNow()});
  }
  syncActive(){
    const next=this.hudVisible||!!this.capture||this.autoLog;
    if(next===this.active)return;
    this.active=next;
    if(next){
      const dbg=this.gl.getExtension('WEBGL_debug_renderer_info');
      this.gpuRaw=dbg?this.gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'';
      this.gpuLabel=shortenGpu(this.gpuRaw);
      this.gpu.enable(/ANGLE Metal/i.test(this.gpuRaw));
      this.compile=attachCompileHook(this.gl,this.compile);
      this.uploads.install();
      this.startLongTaskObserver();
      this.resetPacing();
    }else{
      this.compile.detach();
      this.uploads.uninstall();
      this.stopLongTaskObserver();
      this.gpu.reset();
      this.inFrame=false;
    }
  }
  resetPacing(){
    this.lastRaf=0;
    this.maxRafGapSinceRender=0;
    this.longTaskMs=0;
    this.longTaskObserver?.takeRecords();
    this.lastPrograms=this.runtime.renderer.info.programs?.length||0;
    this.lastRayGen=this.runtime.rays?.generation||0;
  }
  startLongTaskObserver(){
    if(this.longTaskObserver||typeof PerformanceObserver==='undefined')return;
    try{
      if(!PerformanceObserver.supportedEntryTypes?.includes('longtask'))return;
      const obs=new PerformanceObserver(list=>{
        for(const entry of list.getEntries())this.longTaskMs+=entry.duration;
      });
      obs.observe({type:'longtask',buffered:false});
      this.longTaskObserver=obs;
    }catch{}
  }
  stopLongTaskObserver(){
    this.longTaskObserver?.disconnect();
    this.longTaskObserver=null;
    this.longTaskMs=0;
  }
  setHudVisible(visible){
    this.hudVisible=!!visible;
    this.syncActive();
    this.onHudVisibility?.(this.hudVisible);
  }
  attachHud(hud){this.hud=hud}
  cycle(){this.hud?.cycle()}
  setMode(mode){this.hud?.setMode(mode)}
  clearSpikes(){
    this.spikes=[];
    this.hud?.onSpikesChanged(performance.now());
  }

  // Called on every rAF tick (even when 120Hz skips rendering) so off-frame
  // stalls and rAF gaps are never lost.
  noteRaf(now){
    if(!this.active)return;
    if(this.lastRaf>0){
      const gap=now-this.lastRaf;
      if(gap>this.maxRafGapSinceRender&&gap<2000)this.maxRafGapSinceRender=gap;
    }
    this.lastRaf=now;
  }

  // ---- Per-frame hooks (ONLY called when game.render actually runs) ----
  beginFrame(now,dt,preSimMs=0,preUiMs=0){
    if(!this.active)return;
    this.inFrame=true;
    this.frameDt=Math.max(.5,dt||16.67);
    this.compile?.resetFrame();
    this.uploads.resetFrame();
    this.gpu.beginFrame();
    this.cpuFrame.sim=preSimMs;
    this.cpuFrame.stream=0;
    this.cpuFrame.raybvh=0;
    this.cpuFrame.render=0;
    this.cpuFrame.ui=preUiMs;
    for(const p of PASS_DEFS){
      this.passCpu[p.id]=0;this.passCalls[p.id]=0;this.passTris[p.id]=0;
    }
    this.passStack=null;
  }
  beginCpu(name){
    if(!this.inFrame)return;
    this.cpuStarts[name]=performance.now();
  }
  endCpu(name){
    if(!this.inFrame)return;
    const t0=this.cpuStarts[name];
    if(t0!==undefined){
      this.cpuFrame[name]=(this.cpuFrame[name]||0)+(performance.now()-t0);
      this.cpuStarts[name]=undefined;
    }
  }
  beginPass(name){
    if(!this.inFrame)return;
    const info=this.runtime.renderer.info.render;
    this.passStack={name,t0:performance.now(),calls:info.calls,tris:info.triangles};
    this.gpu.beginPass(name);
  }
  endPass(name){
    if(!this.inFrame||!this.passStack)return;
    const s=this.passStack;
    this.passStack=null;
    this.gpu.endPass();
    const dt=performance.now()-s.t0;
    const info=this.runtime.renderer.info.render;
    const key=name||s.name;
    this.passCpu[key]=(this.passCpu[key]||0)+dt;
    this.passCalls[key]=(this.passCalls[key]||0)+Math.max(0,info.calls-s.calls);
    this.passTris[key]=(this.passTris[key]||0)+Math.max(0,info.triangles-s.tris);
    this.cpuFrame.render+=dt;
  }
  recordGpu({record,captured},total,sums){
    record.gpuTotal=total;
    if(record.sessionEntry)record.sessionEntry.gpuMs=round2(total);
    if(captured){
      captured.gpuTotal=round2(total);
      if(sums)captured.gpu=Object.fromEntries(PASS_DEFS.map(p=>[p.id,round2(sums[p.id]||0)]));
    }
    const a=this.hasGpuSample?.14:1;
    if(sums){
      for(const p of PASS_DEFS){
        this.emaGpu[p.id]=this.emaGpu[p.id]*(1-a)+(sums[p.id]||0)*a;
      }
      this.hasGpuPerPass=true;
    }
    this.emaGpu.total=this.emaGpu.total*(1-a)+total*a;
    this.hasGpuSample=true;
  }
  endFrame(now){
    if(!this.inFrame)return;
    this.inFrame=false;
    // End the whole-frame timer before processing the capture itself.
    if(this.gpu.activeQuery)this.gpu.finishQuery();

    // A long CPU submission affects the *next* frame interval. Measuring it
    // as time elapsed on this frame too double-counts the same stall.
    const dt=Math.max(this.frameDt,this.maxRafGapSinceRender);
    this.maxRafGapSinceRender=0;
    const longTaskMs=this.longTaskMs;
    this.longTaskMs=0;

    const cpuTotal=this.cpuFrame.sim+this.cpuFrame.stream+this.cpuFrame.raybvh+this.cpuFrame.render+this.cpuFrame.ui;
    const rInfo=this.runtime.renderer.info;
    const progCount=rInfo.programs?.length||0;
    const newProgs=this.count===0?0:Math.max(0,progCount-this.lastPrograms);
    this.lastPrograms=progCount;

    const rayGen=this.runtime.rays?.generation||0;
    const rayUploaded=this.count>0&&!this.runtime.interior&&rayGen!==this.lastRayGen;
    this.lastRayGen=rayGen;

    const compileMs=this.compile?.frameMs||0;
    const compileLinks=this.compile?.frameLinks||0;
    const compileTags=this.compile?Array.from(this.compile.frameTags):[];

    const uploadMs=this.uploads.ms;
    const uploadBytes=this.uploads.texBytes+this.uploads.bufBytes;
    const texUploads=this.uploads.texCount,texBytes=this.uploads.texBytes;
    const bufUploads=this.uploads.bufCount,bufBytes=this.uploads.bufBytes;
    if(uploadBytes>=262144||uploadMs>=1.5){
      const label=rayUploaded?'ray-tracing map':texBytes>=bufBytes?`${texUploads} texture${texUploads>1?'s':''}`:`${bufUploads} mesh buffer${bufUploads>1?'s':''}`;
      this.recentUploadInfo={time:now,bytes:uploadBytes,ms:uploadMs,label};
    }

    const a=this.count>0?.14:1;
    for(const c of CPU_DEFS){
      this.emaCpu[c.id]=this.emaCpu[c.id]*(1-a)+(this.cpuFrame[c.id]||0)*a;
    }
    this.emaCpu.total=this.emaCpu.total*(1-a)+cpuTotal*a;
    this.emaUploadMs=this.emaUploadMs*(1-a)+(uploadMs+compileMs)*a;

    // Update adaptive baseline every 15 frames
    if(this.count>=12&&this.sessionFrames%15===0){
      const p=this.pacingStats();
      this.baselineMs=Math.max(8.3,Math.min(33.3,p.p50||16.67));
    }

    // Adaptive stutter / glitch detection:
    // Catches single dropped frames on 60Hz (~26ms+), 2-frame drops on 120Hz (~22ms+),
    // lazy runtime shader compiles, slow GPU uploads, streaming stalls,
    // shadow map rebuilds, and browser/GC long tasks.
    const stutterThreshold=Math.max(24,Math.min(34,this.baselineMs*1.65));
    const built=this.runtime.stream?.lastBuilt||[];
    const shaderEvent=(compileLinks>0||newProgs>0)&&(compileMs>=1.5||dt>=stutterThreshold);
    const uploadEvent=uploadMs>=3.5||(rayUploaded&&dt>=stutterThreshold)||(uploadBytes>=2*1048576&&dt>=stutterThreshold);
    const isStutter=this.count>=3&&(dt>=stutterThreshold||shaderEvent||uploadEvent||cpuTotal>=15||longTaskMs>=35);

    let tag='ok';
    if(shaderEvent)tag='shader';
    else if(isStutter){
      if(this.cpuFrame.stream>=4||(built.length>=2&&this.cpuFrame.stream>=2.5))tag='stream';
      else if(uploadMs>=3.5||rayUploaded||(uploadBytes>=2*1048576&&uploadMs>=1))tag='upload';
      else if(this.cpuFrame.raybvh>=3.5)tag='raybvh';
      else if(this.passCpu.shadow>=4||this.passCalls.shadow>=20)tag='shadow';
      else if(longTaskMs>=35&&cpuTotal<10)tag='gc';
      else if(cpuTotal>=15)tag='cpu';
      else if(dt>=stutterThreshold&&cpuTotal<6)tag='gc';
      else tag='gpu';
    }

    const rec={
      dt,cpuTotal,gpuTotal:null,compileMs,newProgs,
      uploadMs,uploadBytes,texUploads,bufUploads,rayUploaded,longTaskMs,
      streamMs:this.cpuFrame.stream,raybvhMs:this.cpuFrame.raybvh,
      shadowCpu:this.passCpu.shadow,tag,
      calls:rInfo.render.calls,tris:rInfo.render.triangles
    };
    this.history[this.head]=rec;
    this.head=(this.head+1)%HISTORY;
    if(this.count<HISTORY)this.count++;
    this.sessionFrames++;

    let spike=null;
    if(tag!=='ok'){
      spike=this.recordSpike(now,rec,built,compileTags);
      if(this.autoLog&&!this.sessionFlushDisabled){
        this.appendSessionSpike(now,rec,spike,built,compileTags);
      }
    }
    if(this.capture)this.recordCaptureFrame(now,rec,built,compileTags,spike);
    this.gpu.endFrame(rec,this.capture?.frames.at(-1));
    this.hud?.onFrame(now);
  }

  currentLocation(){
    const rt=this.runtime;
    const areaEl=typeof document!=='undefined'?document.getElementById('area'):null;
    const area=rt.interior?.id
      ?`Indoor: ${rt.interior.id}`
      :(areaEl?.textContent?.trim()||'Campus');
    if(rt.drone?.flying){
      return {
        area,mode:'drone',interior:null,
        x:round2(rt.drone.x),y:round2(rt.drone.y),z:round2(rt.drone.z),yaw:Math.round(rt.drone.yaw)
      };
    }
    return {
      area,mode:rt.state.mode,interior:rt.interior?.id||null,
      x:round2(rt.state.x),y:0,z:round2(rt.state.z),yaw:Math.round(rt.state.yaw)
    };
  }

  appendSessionSpike(now,rec,spike,built,compileTags){
    // Two-tier persistence policy:
    // - Passive (HUD off): only log investigation-worthy hitches (>=65ms freeze,
    //   >=45ms CPU stall, >=10ms shader compile, or >=20ms GPU upload), capped at 15.
    // - Active (HUD on intentionally): log richer debugging telemetry (>=40ms,
    //   >=25ms CPU, >=5ms shader, >=8ms upload, or lazy shader links), capped at 40.
    const activeHud=this.hudVisible;
    const significant=activeHud
      ?(rec.dt>=40||rec.cpuTotal>=25||rec.compileMs>=5||rec.uploadMs>=8||rec.tag==='shader')
      :(rec.dt>=65||rec.cpuTotal>=45||rec.compileMs>=10||rec.uploadMs>=20);
    if(!significant)return;
    const coalesceWindow=activeHud?1.5:3.0;
    const maxKept=activeHud?40:15;
    const loc=this.currentLocation();
    const dtMs=round2(rec.dt);
    this.sessionTotalQualifying++;
    this.sessionByTag[spike.tag]=(this.sessionByTag[spike.tag]||0)+1;
    this.sessionByArea[loc.area]=(this.sessionByArea[loc.area]||0)+1;
    if(dtMs>this.sessionMaxDtMs)this.sessionMaxDtMs=dtMs;

    const entry={
      at:new Date().toISOString(),
      t:round2((now-this.sessionStartPerf)/1000),
      tag:spike.tag,
      title:spike.title,
      detail:spike.detail,
      dtMs,
      cpuMs:round2(rec.cpuTotal),
      ...(rec.uploadMs>=1?{uploadMs:round2(rec.uploadMs),uploadKB:Math.round((rec.uploadBytes||0)/1024)}:{}),
      ...(rec.compileMs>=1||rec.newProgs?{compileMs:round2(rec.compileMs),newProgs:rec.newProgs||0}:{}),
      ...(rec.longTaskMs>=35?{longTaskMs:round2(rec.longTaskMs)}:{}),
      ...(activeHud?{hudOpen:true}:{}),
      location:loc,
      calls:rec.calls,
      tris:rec.tris,
      ...(compileTags.length?{shaderTags:compileTags}:{}),
      ...(built.length?{builtTiles:built.slice(0,6)}:{}),
    };

    rec.sessionEntry=entry;
    // Coalesce back-to-back spikes with the same cause & area within the window,
    // keeping the worst sample and incrementing burst count.
    const prev=this.sessionSpikes[this.sessionSpikes.length-1];
    if(prev&&prev.tag===entry.tag&&prev.location.area===entry.location.area&&entry.t-prev.t<=coalesceWindow){
      const count=(prev.count||1)+1;
      if(entry.dtMs>=prev.dtMs){
        entry.count=count;
        this.sessionSpikes[this.sessionSpikes.length-1]=entry;
      }else{
        prev.count=count;
      }
    }else{
      this.sessionSpikes.push(entry);
      // Keep at most maxKept worst spikes (always preserving shader compiles).
      if(this.sessionSpikes.length>maxKept){
        let dropIdx=-1,minDt=Infinity;
        for(let i=0;i<this.sessionSpikes.length;i++){
          const s=this.sessionSpikes[i];
          if(s.tag==='shader')continue;
          if(s.dtMs<minDt){minDt=s.dtMs;dropIdx=i}
        }
        if(dropIdx>=0)this.sessionSpikes.splice(dropIdx,1);
        else this.sessionSpikes.shift();
      }
    }

    this.sessionDirty=true;
    if(!this.sessionFlushTimer){
      this.sessionFlushTimer=setTimeout(()=>{
        this.sessionFlushTimer=0;
        this.flushSessionLog(false);
      },2500);
    }
  }

  buildSessionLog(){
    const rt=this.runtime;
    const pacing=this.pacingStats();
    const nav=typeof navigator!=='undefined'?navigator:{};
    const rawPlat=String(nav.userAgentData?.platform||nav.platform||'');
    const os=/mac/i.test(rawPlat)?'macOS':/win/i.test(rawPlat)?'Windows':/iphone|ipad/i.test(rawPlat)?'iOS':/android/i.test(rawPlat)?'Android':/linux/i.test(rawPlat)?'Linux':'other';
    // Strictly PII-free telemetry safe for GitHub: no usernames, nicknames,
    // room codes, URLs, IP addresses, local paths, or personal branch names.
    return {
      schemaVersion:1,
      file:this.sessionFile,
      startedAt:this.sessionStartedAt,
      updatedAt:new Date().toISOString(),
      game:{
        commit:PERF_META.commit,
        commitShort:PERF_META.commitShort,
        dirty:PERF_META.dirty,
      },
      device:{
        gpu:this.gpuLabel,
        os,
        software:rt.software,
        compact:rt.compact,
        gpuTimerSupported:this.gpu.supported,
        gpuTimerMode:this.gpu.frameOnly?'frame-only':'per-pass',
        viewport:[typeof innerWidth!=='undefined'?innerWidth:0,typeof innerHeight!=='undefined'?innerHeight:0],
        resolution:[rt.canvas.width,rt.canvas.height],
        dpr:typeof devicePixelRatio!=='undefined'?Number(devicePixelRatio.toFixed(2)):1,
        cores:nav.hardwareConcurrency||null,
        memoryGB:nav.deviceMemory||null,
      },
      settings:{
        qualitySetting:rt.settings.quality,
        effectiveQuality:rt.q,
        scale:Number(rt.scale.toFixed(3)),
        raysSetting:rt.settings.rays||'auto',
        raysActive:!!this.sceneRays?.active,
        afternoon:!!rt.settings.afternoon,
        summerPiers:!!rt.settings.summerPiers,
      },
      summary:{
        renderedFrames:this.sessionFrames,
        totalSpikes:this.sessionTotalQualifying,
        keptSpikes:this.sessionSpikes.length,
        byTag:this.sessionByTag,
        byArea:this.sessionByArea,
        maxDtMs:round2(this.sessionMaxDtMs),
        recentP50Ms:round2(pacing.p50),
        recentP95Ms:round2(pacing.p95),
        totalShaderLinks:this.compile?.totalLinks||0,
        totalShaderCompileMs:round2(this.compile?.totalMs||0),
      },
      spikes:this.sessionSpikes,
    };
  }

  flushSessionLog(useBeacon=false){
    if(!this.autoLog||this.sessionFlushDisabled||!this.sessionDirty||!this.sessionSpikes.length)return;
    this.sessionDirty=false;
    const body=JSON.stringify({file:this.sessionFile,data:this.buildSessionLog()});
    const url='/__madverse_perf/log?perflog=1';
    if(useBeacon&&typeof navigator!=='undefined'&&navigator.sendBeacon){
      try{navigator.sendBeacon(url,new Blob([body],{type:'application/json'}));return}catch{}
    }
    if(typeof fetch!=='function')return;
    fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:useBeacon})
      .then(res=>{if(!res.ok)this.sessionFlushDisabled=true})
      .catch(()=>{this.sessionFlushDisabled=true});
  }

  recordSpike(now,rec,built,compileTags){
    let title='',detail='';
    if(rec.tag==='shader'){
      title='Shader compile';
      const names=compileTags.length?compileTags.slice(0,3).join(', '):'material';
      const n=Math.max(rec.newProgs,this.compile?.frameLinks||0);
      detail=`Compiled ${n?n+' ':''}${names} (${fmtMs(rec.compileMs)} ms)`;
    }else if(rec.tag==='upload'){
      title=rec.rayUploaded?'Ray-tracing upload':'GPU upload';
      if(rec.rayUploaded){
        detail=`Uploaded ${fmtBytes(rec.uploadBytes||this.runtime.rays?.stats?.textureBytes||0)} ray-tracing map (${fmtMs(rec.uploadMs)} ms)`;
      }else if(rec.texUploads&&rec.uploadBytes){
        detail=`Uploaded ${fmtBytes(rec.uploadBytes)} (${rec.texUploads} tex, ${rec.bufUploads} mesh · ${fmtMs(rec.uploadMs)} ms)`;
      }else{
        detail=`Uploaded ${fmtBytes(rec.uploadBytes)} to GPU (${fmtMs(rec.uploadMs)} ms)`;
      }
    }else if(rec.tag==='stream'){
      title='Loading map';
      detail=built.length
        ?`Built ${summarizeTiles(built)} (${fmtMs(rec.streamMs)} ms)`
        :`Updated nearby map tiles (${fmtMs(rec.streamMs)} ms)`;
    }else if(rec.tag==='raybvh'){
      title='Ray-tracing prep';
      const mb=this.runtime.rays?.stats?.bytes?fmtBytes(this.runtime.rays.stats.bytes):'';
      detail=`Copied ${mb||'scene'} geometry to worker (${fmtMs(rec.raybvhMs)} ms)`;
    }else if(rec.tag==='shadow'){
      title='Sun shadow update';
      detail=`Redrew sun shadow map (${fmtMs(rec.shadowCpu)} ms CPU, ${this.passCalls.shadow} draws)`;
    }else if(rec.tag==='gpu'){
      title='Heavy GPU frame';
      detail=`${fmtCount(rec.tris)} tris in ${rec.calls} draws`;
    }else if(rec.tag==='cpu'){
      title='Heavy game CPU';
      let top='Draw JS',topMs=0;
      for(const c of CPU_DEFS){
        const v=this.cpuFrame[c.id]||0;
        if(v>topMs){topMs=v;top=c.label}
      }
      detail=`${top} took ${fmtMs(topMs)} ms`;
    }else{
      title='Browser / GC pause';
      const extra=rec.longTaskMs>=35?` (${Math.round(rec.longTaskMs)} ms main-thread block)`:'';
      detail=`Paused outside render${extra} · JS ${fmtMs(rec.cpuTotal)} ms`;
    }
    const {state,drone}=this.runtime;
    const pos=drone?.flying?[drone.x,drone.y,drone.z]:[state.x,0,state.z];
    const entry={
      time:now,dt:rec.dt,tag:rec.tag,title,detail,indoor:!!this.runtime.interior,
      pos:pos.map(v=>Math.round(v))
    };
    this.spikes.unshift(entry);
    if(this.spikes.length>10)this.spikes.length=10;
    return entry;
  }

  // ---- Agent-friendly session capture API ----
  startCapture(label='capture'){
    this.capture={
      label,
      startedAt:performance.now(),
      startPrograms:this.runtime.renderer.info.programs?.length||0,
      startCompileLinks:this.compile?.totalLinks||0,
      startCompileMs:this.compile?.totalMs||0,
      frames:[],
      spikes:[],
      shaderTags:new Set(),
      streamTiles:new Set(),
      totalUploadBytes:0,
      totalUploadMs:0,
    };
    this.syncActive();
    return {ok:true,label};
  }
  recordCaptureFrame(now,rec,built,compileTags,spike){
    const c=this.capture;
    if(!c)return;
    for(const t of compileTags)c.shaderTags.add(t);
    for(const b of built)c.streamTiles.add(b);
    c.totalUploadBytes+=rec.uploadBytes||0;
    c.totalUploadMs+=rec.uploadMs||0;
    c.frames.push({
      t:round2(now-c.startedAt),
      dt:round2(rec.dt),
      cpuTotal:round2(rec.cpuTotal),
      cpu:{
        sim:round2(this.cpuFrame.sim),stream:round2(this.cpuFrame.stream),
        raybvh:round2(this.cpuFrame.raybvh),render:round2(this.cpuFrame.render),
        ui:round2(this.cpuFrame.ui)
      },
      gpuTotal:null,gpu:null,
      passCpu:Object.fromEntries(PASS_DEFS.map(p=>[p.id,round2(this.passCpu[p.id]||0)])),
      uploadMs:round2(rec.uploadMs),uploadBytes:rec.uploadBytes,
      calls:rec.calls,tris:rec.tris,
      passCalls:{...this.passCalls},passTris:{...this.passTris},
      compileMs:round2(rec.compileMs),newProgs:rec.newProgs,tag:rec.tag,
    });
    if(spike)c.spikes.push({
      t:round2(now-c.startedAt),dtMs:round2(spike.dt),
      tag:spike.tag,title:spike.title,detail:spike.detail,pos:spike.pos
    });
  }
  stopCapture({includeFrames=false,inspect=true}={}){
    const c=this.capture;
    if(!c)return null;
    this.gpu.poll();
    // Return a stable snapshot even when the visible HUD keeps polling.
    for(const frame of this.gpu.pending)frame.captured=null;
    this.capture=null;
    this.syncActive();
    const durationMs=performance.now()-c.startedAt;
    const n=c.frames.length;
    const dts=c.frames.map(f=>f.dt).sort((a,b)=>a-b);
    const cpus=c.frames.map(f=>f.cpuTotal).sort((a,b)=>a-b);
    const gpus=c.frames.map(f=>f.gpuTotal).filter(v=>v!=null).sort((a,b)=>a-b);
    const avg=arr=>arr.length?arr.reduce((s,v)=>s+v,0)/arr.length:0;

    const avgCpuByPhase=Object.fromEntries(CPU_DEFS.map(d=>[d.id,round2(avg(c.frames.map(f=>f.cpu[d.id])))]));
    const avgPassCpu=Object.fromEntries(PASS_DEFS.map(d=>[d.id,round2(avg(c.frames.map(f=>f.passCpu[d.id])))]));
    const gpuFrames=c.frames.filter(f=>f.gpu);
    const avgGpuByPass=gpuFrames.length
      ?Object.fromEntries(PASS_DEFS.map(d=>[d.id,round2(avg(gpuFrames.map(f=>f.gpu[d.id])))]))
      :null;
    const avgCalls=Math.round(avg(c.frames.map(f=>f.calls)));
    const avgTris=Math.round(avg(c.frames.map(f=>f.tris)));
    const avgPassCalls=Object.fromEntries(PASS_DEFS.map(d=>[d.id,Math.round(avg(c.frames.map(f=>f.passCalls[d.id])))]));
    const avgPassTris=Object.fromEntries(PASS_DEFS.map(d=>[d.id,Math.round(avg(c.frames.map(f=>f.passTris[d.id])))]));

    const rt=this.runtime;
    const info=rt.renderer.info;
    const inspectResult=inspect?this.inspectView():null;
    const avgDt=avg(dts);
    const summary={
      label:c.label,
      durationMs:round2(durationMs),
      frameCount:n,
      fps:avgDt>0?round2(1000/avgDt):0,
      frameMs:{
        avg:round2(avgDt),p50:round2(percentile(dts,.5)),
        p95:round2(percentile(dts,.95)),p99:round2(percentile(dts,.99)),
        max:round2(dts[dts.length-1]||0),
        over16ms:c.frames.filter(f=>f.dt>16.7).length,
        over33ms:c.frames.filter(f=>f.dt>33.3).length,
      },
      cpuMs:{
        avg:round2(avg(cpus)),p95:round2(percentile(cpus,.95)),max:round2(cpus[cpus.length-1]||0),
        byPhase:avgCpuByPhase,byPassSubmission:avgPassCpu,
      },
      gpuMs:gpus.length?{
        samples:gpus.length,
        avg:round2(avg(gpus)),p95:round2(percentile(gpus,.95)),max:round2(gpus[gpus.length-1]||0),
        byPass:avgGpuByPass,
      }:null,
      uploads:{
        totalBytes:c.totalUploadBytes,
        totalMs:round2(c.totalUploadMs),
      },
      render:{avgCalls,avgTris,byPassCalls:avgPassCalls,byPassTris:avgPassTris},
      shaders:{
        programsEnd:info.programs?.length||0,
        newPrograms:(info.programs?.length||0)-c.startPrograms,
        linksDuringCapture:(this.compile?.totalLinks||0)-c.startCompileLinks,
        compileMsDuringCapture:round2((this.compile?.totalMs||0)-c.startCompileMs),
        totalSessionLinks:this.compile?.totalLinks||0,
        totalSessionCompileMs:round2(this.compile?.totalMs||0),
        compiledTags:Array.from(c.shaderTags),
      },
      streaming:{
        tilesBuiltDuringCapture:Array.from(c.streamTiles),
        ...this.streamSummary(),
      },
      rayBvh:this.raySummary(),
      memory:{
        geometries:info.memory.geometries,
        textures:info.memory.textures,
        jsHeapMB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null,
      },
      environment:this.environmentInfo(),
      spikes:c.spikes.slice(0,15),
      inspectView:inspectResult,
    };
    summary.findings=this.buildFindings(summary);
    if(includeFrames)summary.frames=c.frames;
    return summary;
  }

  buildFindings(s){
    const out=[];
    if(s.shaders.linksDuringCapture>0||s.shaders.compileMsDuringCapture>=3){
      out.push({
        severity:s.shaders.compileMsDuringCapture>=12?'high':'medium',
        category:'shader_compile',
        message:`Lazy shader compilation during run: ${s.shaders.linksDuringCapture} link(s), ${s.shaders.compileMsDuringCapture}ms (${s.shaders.compiledTags.join(', ')||'unknown'}). Consider precompiling with compileAsync.`,
      });
    }
    if(s.uploads.totalBytes>=4*1048576||s.uploads.totalMs>=10){
      out.push({
        severity:s.uploads.totalMs>=25?'high':'medium',
        category:'gpu_upload',
        message:`Significant GPU uploads during capture: ${fmtBytes(s.uploads.totalBytes)} (${s.uploads.totalMs}ms).`,
      });
    }
    if(s.gpuMs){
      if(s.gpuMs.byPass){
        const entries=Object.entries(s.gpuMs.byPass).sort((a,b)=>b[1]-a[1]);
        const [topPass,topMs]=entries[0]||['main',0];
        if(s.gpuMs.avg>13){
          out.push({
            severity:s.gpuMs.avg>24?'high':'medium',
            category:'gpu_bound',
            message:`GPU-bound (${s.gpuMs.avg}ms avg, p95 ${s.gpuMs.p95}ms). Dominant pass: ${topPass} (${topMs}ms, ${Math.round(topMs/Math.max(s.gpuMs.avg,.1)*100)}% of GPU).`,
          });
        }
      }else if(s.gpuMs.avg>13){
        out.push({
          severity:s.gpuMs.avg>24?'high':'medium',
          category:'gpu_bound',
          message:`GPU-bound (${s.gpuMs.avg}ms avg, p95 ${s.gpuMs.p95}ms frame GPU timer; Main ${fmtCount(s.render.byPassTris.main)} tris/${s.render.byPassCalls.main}dc, Reflect ${fmtCount(s.render.byPassTris.reflect)} tris/${s.render.byPassCalls.reflect}dc).`,
        });
      }
    }else if(s.frameMs.avg>20&&s.cpuMs.avg<s.frameMs.avg*.55){
      out.push({
        severity:s.frameMs.avg>33?'high':'medium',
        category:'gpu_bound_inferred',
        message:`Likely GPU-bound (frame avg ${s.frameMs.avg}ms vs CPU ${s.cpuMs.avg}ms; EXT_disjoint_timer_query_webgl2 unavailable). Main pass draws ${fmtCount(s.render.byPassTris.main)} tris in ${s.render.byPassCalls.main} calls.`,
      });
    }
    if(s.cpuMs.avg>12||s.cpuMs.p95>22){
      const top=Object.entries(s.cpuMs.byPhase).sort((a,b)=>b[1]-a[1])[0];
      out.push({
        severity:s.cpuMs.avg>20?'high':'medium',
        category:'cpu_bound',
        message:`High CPU frame cost (avg ${s.cpuMs.avg}ms, p95 ${s.cpuMs.p95}ms). Heaviest phase: ${top[0]} (${top[1]}ms avg).`,
      });
    }
    const streamSpikes=s.spikes.filter(k=>k.tag==='stream');
    if(streamSpikes.length){
      out.push({
        severity:'medium',
        category:'streaming_hitch',
        message:`${streamSpikes.length} streaming stutter(s) while building tiles (${s.streaming.tilesBuiltDuringCapture.slice(0,5).join(', ')}).`,
      });
    }
    if(s.inspectView?.top?.length){
      const top=s.inspectView.top[0];
      if(top.sharePct>=22&&top.tris>=40000){
        out.push({
          severity:top.tris>=150000?'high':'low',
          category:'geometry_hotspot',
          message:`Heaviest visible chunk "${top.label}" (${top.name}) accounts for ${top.sharePct}% of visible triangles (${fmtCount(top.tris)} tris, ${top.calls} draw calls).`,
        });
      }
    }
    if(s.render.avgCalls>250){
      out.push({
        severity:'medium',
        category:'draw_calls',
        message:`High draw call count (${s.render.avgCalls}/frame: Main ${s.render.byPassCalls.main}, Shadow ${s.render.byPassCalls.shadow}, Reflect ${s.render.byPassCalls.reflect}).`,
      });
    }
    if(!out.length){
      out.push({
        severity:'ok',
        category:'healthy',
        message:`Frame pacing healthy (${s.fps} FPS, avg ${s.frameMs.avg}ms, p95 ${s.frameMs.p95}ms, ${s.spikes.length} stutters).`,
      });
    }
    return out;
  }

  // Rooms use baked light. The outdoor ray worker and its atlas can stay
  // ready for the return trip without contributing to the indoor frame.
  get sceneRays(){return this.runtime.interior?null:this.runtime.rays}
  raySummary(){
    const rays=this.sceneRays;
    return rays?.stats?{...rays.stats,active:rays.active,level:this.runtime.optics?.rayBudget?.level}:null;
  }

  environmentInfo(){
    const rt=this.runtime;
    const opt=rt.optics;
    return {
      gpu:this.gpuRaw||this.gpuLabel,
      gpuShort:this.gpuLabel,
      gpuTimerSupported:this.gpu.supported,
      resolution:[rt.canvas.width,rt.canvas.height],
      qualitySetting:rt.settings.quality,
      effectiveQuality:rt.q,
      scale:Number(rt.scale.toFixed(3)),
      msaa:opt?.samples||0,
      fp16:!!opt?.wide,
      raysActive:!!this.sceneRays?.active,
      rayBudgetLevel:rt.interior?null:opt?.rayBudget?.level??null,
      software:rt.software,
      compact:rt.compact,
      interior:rt.interior?.id||null,
      position:rt.drone?.flying
        ?{mode:'drone',x:Math.round(rt.drone.x),y:Math.round(rt.drone.y),z:Math.round(rt.drone.z),yaw:Math.round(rt.drone.yaw)}
        :{mode:rt.state.mode,x:Math.round(rt.state.x),z:Math.round(rt.state.z),yaw:Math.round(rt.state.yaw)},
    };
  }

  streamSummary(){
    const st=this.runtime.stream;
    if(!st)return {active:false,buildings:0,trees:0,ground:0,lod0:0,pendingJobs:0,workerTodo:0};
    let buildings=0,trees=0,ground=0,lod0=0;
    for(const [id,entry] of st.active){
      if(id[0]==='b')buildings++;else if(id[0]==='t')trees++;else if(id[0]==='g')ground++;
      if(entry.lod===0)lod0++;
    }
    return {
      active:true,buildings,trees,ground,lod0,
      pendingJobs:st.jobs.length,
      workerTodo:st.queue?.todo?.size||0,
      workerReady:st.queue?.ready?.size||0,
    };
  }

  pacingStats(){
    const dts=[];
    let sum=0,max=0;
    const start=(this.head-this.count+HISTORY)%HISTORY;
    for(let i=0;i<this.count;i++){
      const d=this.history[(start+i)%HISTORY].dt;
      dts.push(d);sum+=d;if(d>max)max=d;
    }
    dts.sort((a,b)=>a-b);
    return {
      count:dts.length,
      fps:sum?1000*dts.length/sum:0,
      avg:dts.length?sum/dts.length:0,
      p50:percentile(dts,.5),
      p95:percentile(dts,.95),
      max,
    };
  }

  diagnose(now,avgDt,p95Dt){
    const latestSpike=this.spikes[0];
    if(latestSpike&&now-latestSpike.time<3500){
      const cls=latestSpike.tag==='shader'?'shader'
        :latestSpike.tag==='upload'||latestSpike.tag==='raybvh'?'upload'
        :latestSpike.tag==='stream'||latestSpike.tag==='shadow'?'stream'
        :latestSpike.tag==='gpu'?'gpu':'cpu';
      return {text:`Stutter · ${latestSpike.title} (${fmtMs(latestSpike.dt)} ms)`,cls};
    }
    if(this.hasGpuSample&&this.emaGpu.total>14&&this.emaGpu.total>=this.emaCpu.total){
      if(this.hasGpuPerPass){
        let top=PASS_DEFS[0],best=0;
        for(const p of PASS_DEFS){if(this.emaGpu[p.id]>best){best=this.emaGpu[p.id];top=p}}
        return {text:`GPU busy · ${top.label} (${fmtMs(best)} ms)`,cls:'gpu'};
      }
      return {text:`GPU busy · ${fmtMs(this.emaGpu.total)} ms`,cls:'gpu'};
    }
    if(this.emaCpu.total>13){
      let top=CPU_DEFS[0],best=0;
      for(const c of CPU_DEFS){if(this.emaCpu[c.id]>best){best=this.emaCpu[c.id];top=c}}
      return {text:`CPU busy · ${top.label} (${fmtMs(best)} ms)`,cls:'cpu'};
    }
    if(avgDt>21&&!this.hasGpuSample&&this.emaCpu.total<avgDt*.55){
      return {text:`GPU busy · ${fmtMs(avgDt)} ms`,cls:'gpu'};
    }
    if(p95Dt>Math.max(24,this.baselineMs*1.6)){
      return {text:`Occasional stutter · p95 ${fmtMs(p95Dt)} ms`,cls:'stream'};
    }
    return {text:avgDt?`Smooth · ${Math.round(1000/avgDt)} FPS`:'Measuring…',cls:''};
  }

  labelRoot(root){
    const rt=this.runtime;
    if(root.name)return root.name;
    if(root===rt.terrace?.root)return 'Terrace';
    if(root===rt.lake?.group)return 'Lake & Piers';
    if(root===rt.weather?.group)return 'Weather & Lake';
    if(root===rt.wildlife?.group)return 'Wildlife';
    if(root===rt.life?.group)return 'Campus Life';
    if(root===rt.landscape?.root||root===rt.landscape?.group)return 'Landscape';
    if(root===rt.woodland?.root||root===rt.woodland?.group)return 'Woodland';
    if(root===rt.leaves?.group)return 'Falling Leaves';
    if(root===rt.hotdog?.group)return 'Hot Dog Mobile';
    const childName=root.children?.find(c=>c.name)?.name;
    if(childName)return childName;
    return root.type||'Object';
  }

  // On-demand single-frame frustum complexity breakdown (zero per-frame cost).
  inspectView(limit=8){
    const rt=this.runtime;
    const targetScene=rt.interior?rt.interior.scene:rt.scene;
    const cam=rt.camera;
    cam.updateMatrixWorld();
    const frustum=new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    );
    const groups=new Map();
    let totalTris=0,totalCalls=0,totalVerts=0;
    for(const root of targetScene.children){
      if(!root.visible)continue;
      const rawName=this.labelRoot(root);
      let tris=0,calls=0,verts=0;
      root.traverseVisible(o=>{
        if(!o.isMesh||!o.geometry)return;
        const geo=o.geometry;
        // Instanced meshes use object bounds, including the placed instances.
        if(!o.layers.test(cam.layers)||o.material?.visible===false)return;
        if(o.frustumCulled&&!frustum.intersectsObject(o))return;
        const inst=o.isInstancedMesh?o.count:1;
        if(inst<=0)return;
        const posCount=geo.attributes.position?.count||0;
        const idxCount=geo.index?geo.index.count:posCount;
        const range=geo.drawRange;
        const used=Math.min(idxCount-(range?.start||0),range?.count??idxCount);
        if(used<=0)return;
        tris+=Math.floor(used/3)*inst;
        verts+=posCount*inst;
        calls+=1;
      });
      if(calls>0){
        const prev=groups.get(rawName)||{name:rawName,label:humanChunkName(rawName),tris:0,calls:0,verts:0};
        prev.tris+=tris;prev.calls+=calls;prev.verts+=verts;
        groups.set(rawName,prev);
        totalTris+=tris;totalCalls+=calls;totalVerts+=verts;
      }
    }
    const denom=totalTris||1;
    const top=Array.from(groups.values())
      .sort((a,b)=>b.tris-a.tris)
      .slice(0,limit)
      .map(g=>({...g,sharePct:Math.round(g.tris/denom*100)}));
    this.lastInspect={totalVisibleTris:totalTris,totalVisibleVerts:totalVerts,totalVisibleCalls:totalCalls,top};
    return this.lastInspect;
  }

  snapshot(){
    const now=performance.now();
    const rt=this.runtime;
    const info=rt.renderer.info;
    const pacing=this.pacingStats();
    const badge=this.diagnose(now,pacing.avg,pacing.p95);
    const cStats=this.compile;
    return {
      timestamp:new Date().toISOString(),
      environment:this.environmentInfo(),
      fps:round2(pacing.fps),
      frameMs:{avg:round2(pacing.avg),p50:round2(pacing.p50),p95:round2(pacing.p95),max:round2(pacing.max)},
      bottleneck:badge.text,
      gpuMs:this.hasGpuSample
        ?(this.hasGpuPerPass
          ?Object.fromEntries(Object.entries(this.emaGpu).map(([k,v])=>[k,round2(v)]))
          :{total:round2(this.emaGpu.total),perPassSupported:false})
        :null,
      cpuMs:Object.fromEntries(Object.entries(this.emaCpu).map(([k,v])=>[k,round2(v)])),
      render:{
        calls:info.render.calls,
        triangles:info.render.triangles,
        byPassCalls:{...this.passCalls},
        byPassTris:{...this.passTris},
      },
      shaders:{
        programs:info.programs?.length||0,
        totalCompiles:cStats?.totalCompiles||0,
        totalLinks:cStats?.totalLinks||0,
        totalCompileMs:round2(cStats?.totalMs||0),
        recentEvents:cStats?.events.slice(-10)||[],
      },
      streaming:this.streamSummary(),
      rayBvh:this.raySummary(),
      memory:{
        geometries:info.memory.geometries,
        textures:info.memory.textures,
        jsHeapMB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null,
      },
      spikes:this.spikes.map(s=>({dtMs:round2(s.dt),tag:s.tag,title:s.title,detail:s.detail,pos:s.pos})),
      inspectView:this.lastInspect||undefined,
    };
  }

  exposeGlobal(){
    if(typeof window==='undefined')return;
    window.__madversePerf={
      get mode(){return this._probe.hud?.mode||'off'},
      get active(){return this._probe.active},
      get sessionFile(){return this._probe.sessionFile},
      _probe:this,
      setMode:m=>this.setMode(m),
      cycle:()=>this.cycle(),
      snapshot:()=>this.snapshot(),
      sessionLog:()=>this.buildSessionLog(),
      flushLog:()=>this.flushSessionLog(false),
      inspectView:limit=>this.inspectView(limit),
      startCapture:label=>this.startCapture(label),
      stopCapture:opts=>this.stopCapture(opts),
      clearSpikes:()=>this.clearSpikes(),
    };
  }
}
