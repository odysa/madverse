// One indexed lawn patch per workgroup. A bit mask and prefix popcount
// preserve source order without a global counter or a CPU visibility readback.
const shader=`
struct Patch {
  planes:array<vec4f,6>,
  eye:vec4f,
  range:vec4u,
  draw:vec4u,
}
struct Instance { transform:mat4x4f, tint:vec4f }
struct Draw { indices:u32, instances:u32, first:u32, base:i32, offset:u32 }
@group(0) @binding(0) var<uniform> batch:Patch;
@group(0) @binding(1) var<storage,read> roots:array<Instance>;
@group(0) @binding(2) var<storage,read_write> visible:array<Instance>;
@group(0) @binding(3) var<storage,read_write> commands:array<Draw>;
var<workgroup> mask:array<atomic<u32>,8>;

@compute @workgroup_size(256)
fn cull(@builtin(local_invocation_index) i:u32){
  let word=i/32u;
  let bit=1u<<(i%32u);
  var keep=i<batch.range.x;
  if(keep){
    let matrix=roots[i].transform;
    let p=matrix[3].xyz;
    let delta=p.xz-batch.eye.xy;
    // Small outward bias for float32 relative to packLawn's JS doubles.
    let pad=batch.eye.w*length(matrix[0].xz)+0.141;
    keep=dot(delta,delta)<=batch.eye.z+0.001;
    for(var j=0u;j<6u;j++){
      let plane=batch.planes[j];
      keep=keep && dot(plane,vec4f(p,1.))>=-pad-2.5*abs(plane.y);
    }
    if(keep){atomicOr(&mask[word],bit);}
  }
  workgroupBarrier();
  if(keep || i==255u){
    var prefix=0u;
    for(var j=0u;j<word;j++){prefix+=countOneBits(atomicLoad(&mask[j]));}
    prefix+=countOneBits(atomicLoad(&mask[word])&(bit-1u));
    if(keep){visible[batch.range.y+prefix]=roots[i];}
    if(i==255u){
      commands[batch.range.z]=Draw(batch.draw.x,prefix+select(0u,1u,keep),batch.draw.y,0,0u);
    }
  }
}`;

const maxDraws=128,maxRoots=8192,record=80;
export async function lawnCompute(device){
  const usage=GPUBufferUsage;
  const layout=device.createBindGroupLayout({entries:['uniform','read-only-storage','storage','storage']
    .map((type,binding)=>({binding,visibility:GPUShaderStage.COMPUTE,buffer:{type,hasDynamicOffset:binding===0}}))});
  const pipeline=await device.createComputePipelineAsync({
    layout:device.createPipelineLayout({bindGroupLayouts:[layout]}),
    compute:{module:device.createShaderModule({label:'Lawn visibility',code:shader}),entryPoint:'cull'}
  });
  const stride=Math.max(256,device.limits.minUniformBufferOffsetAlignment);
  const floats=new Float32Array(maxDraws*stride/4),ints=new Uint32Array(floats.buffer);
  const params=device.createBuffer({size:floats.byteLength,usage:usage.UNIFORM|usage.COPY_DST});
  const output=device.createBuffer({size:maxRoots*record,usage:usage.STORAGE|usage.VERTEX|usage.COPY_SRC});
  const indirect=device.createBuffer({size:maxDraws*20,usage:usage.STORAGE|usage.INDIRECT|usage.COPY_SRC});
  const groups=new WeakMap();
  return {
    output,indirect,bytes:params.size+output.size+indirect.size,
    begin(){this.draws=this.roots=0},
    prepare(renderer,items){
      const {cache,encoder,frustum,game,timer}=renderer;
      const eye=game.camera.position,reach=.91*(6.27+game.q*1.54+1.17);
      let pass;
      const first=this.draws;
      for(const item of items){
        const {o,g,m,instances}=item;
        if(this.draws>=maxDraws)break;
        if(o.name!=='Lawn'||!g.index||!m.uniforms?.tufts||!o.isInstancedMesh||!o.instanceColor||
           !Number.isFinite(g.userData.radius)||instances<64||instances>256||this.roots+instances>maxRoots)continue;
        const source=cache.instance(o);
        let group=groups.get(source);
        if(!group){
          group=device.createBindGroup({layout,entries:[
            {binding:0,resource:{buffer:params,size:144}},
            {binding:1,resource:{buffer:source}},
            {binding:2,resource:{buffer:output}},
            {binding:3,resource:{buffer:indirect}}
          ]});
          groups.set(source,group)
        }
        if(!pass){
          pass=encoder.beginComputePass({label:'Lawn visibility',timestampWrites:timer?.pass('lawnCull')});
          pass.setPipeline(pipeline)
        }
        const offset=this.draws*stride,j=offset/4;
        frustum.planes.forEach(({normal,constant},i)=>{
          normal.toArray(floats,j+i*4);floats[j+i*4+3]=constant
        });
        floats.set([eye.x,eye.z,reach*reach,g.userData.radius],j+24);
        ints.set([instances,this.roots,this.draws,0,item.count,item.first],j+28);
        pass.setBindGroup(0,group,[offset]);pass.dispatchWorkgroups(1);
        item.lawnOffset=this.roots*record;
        item.indirectOffset=this.draws*20;
        this.roots+=instances;this.draws++
      }
      if(pass){
        pass.end();
        device.queue.writeBuffer(params,first*stride,floats.buffer,first*stride,(this.draws-first)*stride)
      }
    },
    destroy(){params.destroy();output.destroy();indirect.destroy()}
  }
}
