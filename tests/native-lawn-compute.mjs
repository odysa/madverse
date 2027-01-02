// Test the actual WGSL, including stable order, rejected patches, indirect
// argument layout and multiple non-overlapping ranges in one submission.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
  '--enable-gpu','--enable-features=Vulkan,WebGPUService','--use-angle=swiftshader',
  '--use-vulkan=swiftshader','--disable-vulkan-surface','--enable-unsafe-swiftshader',
  '--enable-unsafe-webgpu','--ignore-gpu-blocklist','--disable-dev-shm-usage'
]});
try{
  const page=await browser.newPage();
  const url=process.env.URL||'http://127.0.0.1:5174/';
  await page.routeWebSocket('**/*',()=>{});
  await page.route(new URL('/',url).href,r=>r.fulfill({contentType:'text/html',body:'<title>Visibility</title>'}));
  await page.goto(url);
  const result=await page.evaluate(async()=>{
    const {lawnCompute}=await import('/src/native-lawn-compute.js');
    const {packLawn}=await import('/src/native-lawn.js');
    const {MeshCache}=await import('/src/native-mesh.js');
    const {blockFormat}=await import('/src/native-blocks.js');
    const {uploadBlocks,surfaceBytes}=await import('/src/native-surface-textures.js');
    const {closeBlocks}=await import('/src/close-ktx.js');
    const adapter=await navigator.gpu.requestAdapter(),blocks=blockFormat(adapter.features);
    const d=await adapter.requestDevice({requiredFeatures:blocks?[blocks.feature]:[]});
    d.pushErrorScope('validation');
    const gpu=await lawnCompute(d),cache=new MeshCache(d);
    cache.computeLawn=true;cache.begin();gpu.begin();
    const encoder=d.createCommandEncoder();
    const planes=Array.from({length:6},(_,i)=>({
      normal:{x:1,y:0,z:0,toArray:(out,j)=>out.set([1,0,0],j)},constant:i?100:0
    }));
    const eye={x:0,y:0,z:0},renderer={cache,frustum:{planes},game:{camera:{position:eye},q:2},encoder};
    const items=[64,196,256,63].map((n,k)=>{
      const a=new Float32Array(16*n);
      for(let i=0;i<n;i++){
        a[i*16]=a[i*16+5]=a[i*16+10]=a[i*16+15]=1;
        a[i*16+12]=k===0?-5:k===2?1:i%3===0?-1:i%4===0?25:2
      }
      const g={userData:{radius:.15},index:{},attributes:{}};
      const o={name:'Lawn',geometry:g,count:n,isInstancedMesh:true,addEventListener(){},removeEventListener(){},
        instanceMatrix:{array:a},instanceColor:{getX:i=>i,getY:()=>1,getZ:()=>0}};
      return {g,o,m:{uniforms:{tufts:{}}},instances:n,count:9,first:k}
    });
    gpu.prepare(renderer,items.slice(0,1));
    gpu.prepare(renderer,items.slice(1));
    // Consume the computed ranges in the same submission as the visibility pass.
    const module=d.createShaderModule({code:`
      @vertex fn vert(@location(0) root:vec4f)->@builtin(position) vec4f{return root;}
      @fragment fn frag()->@location(0) vec4f{return vec4f(1.);}
    `});
    const format='rgba8unorm';
    const target=d.createTexture({size:[4,4],format,usage:GPUTextureUsage.RENDER_ATTACHMENT});
    const indices=d.createBuffer({size:48,usage:GPUBufferUsage.INDEX});
    const pipeline=d.createRenderPipeline({
      layout:'auto',vertex:{module,buffers:[{arrayStride:80,stepMode:'instance',
        attributes:[{shaderLocation:0,offset:48,format:'float32x4'}]}]},
      fragment:{module,targets:[{format}]}
    });
    const pass=encoder.beginRenderPass({colorAttachments:[
      {view:target.createView(),loadOp:'clear',storeOp:'discard'}
    ]});
    pass.setPipeline(pipeline);
    pass.setIndexBuffer(indices,'uint32');
    for(const item of items.slice(0,3)){
      pass.setVertexBuffer(0,gpu.output,item.lawnOffset);
      pass.drawIndexedIndirect(gpu.indirect,item.indirectOffset)
    }
    pass.end();
    const read=buffer=>{
      const dst=d.createBuffer({size:buffer.size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      encoder.copyBufferToBuffer(buffer,0,dst,0,buffer.size);
      return dst
    };
    const args=read(gpu.indirect),verts=read(gpu.output);
    d.queue.submit([encoder.finish()]);
    await Promise.all([args,verts].map(b=>b.mapAsync(GPUMapMode.READ)));
    const commands=new Uint32Array(args.getMappedRange()),out=new Float32Array(verts.getMappedRange());
    const expected=new Float32Array(256*20),counts=[];
    for(const item of items.slice(0,3)){
      const n=packLawn(item.o,eye,2,planes,expected,0,null),j=item.indirectOffset/4;
      const actual=out.subarray(item.lawnOffset/4,item.lawnOffset/4+n);
      if(commands.slice(j,j+5).join()!==[9,n/20,item.first,0,0].join()||
        actual.some((x,i)=>x!==expected[i])){
        const error=await d.popErrorScope();
        throw Error(error?.message||'GPU packing differs for '+item.instances+' roots')
      }
      counts.push(n/20)
    }
    if(items[3].indirectOffset!==undefined)throw Error('Small patch escaped CPU fallback');
    let bytes;
    if(blocks){
      const data=await closeBlocks(blocks);
      const texture=uploadBlocks(d,data);
      bytes=surfaceBytes(texture);
      texture.destroy()
    }
    const error=await d.popErrorScope();
    target.destroy();indices.destroy();args.destroy();verts.destroy();cache.destroy();gpu.destroy();d.destroy();
    return {counts,bytes,error:error?.message}
  });
  assert.equal(result.error,undefined);
  assert.deepEqual(result.counts,[0,98,256]);
  if(result.bytes)assert.equal(result.bytes,11185024);
  console.log('Visible instances and compressed surface bytes',result)
}finally{await browser.close()}
