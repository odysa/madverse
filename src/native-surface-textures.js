// Native texture inputs are the decoded campus assets. They are never copied
// through a GL framebuffer. Each array layer filters independently and uses
// the same orientation, alpha convention and layer index as the source.

export const outlookKinds=new Map([
  ['Mendota through glass',80],['Terrace through windows',81],
  ['Maples through glass',82],['View along Park Street',83],
  ['Window foliage',84],['Lake Mendota keelboats',85],['Reflected sails',86],
  ['Armory outlook',88]
]);
function outlookTable(kind,u){
  if(kind===82||kind===84){
    const a=u.modelInfo.value,table=new Float32Array(128);
    for(let i=0;i<a.length/3;i++)table.set(a.subarray(i*3,i*3+3),i*4);
    return table
  }
  if(kind===85||kind===86){
    const table=new Float32Array(128);
    u.courses.value.forEach((v,i)=>v.toArray(table,i*4));
    u.speeds.value.forEach((v,i)=>v.toArray(table,64+i*4));
    return table
  }
}

export async function createSurface(device,game,pond={view:null}){
  const queue=device.queue;
  const memory={bytes:0,count:0};
  function track(texture){
    memory.bytes+=surfaceBytes(texture);memory.count++;
    return texture
  }
  function release(texture){
    memory.bytes-=surfaceBytes(texture);memory.count--;
    texture.destroy()
  }
  const kernel=device.createShaderModule({label:'Campus texture mip chain',code:`
    @group(0) @binding(0) var src:texture_2d_array<f32>;
    @group(0) @binding(1) var dst:texture_storage_2d_array<rgba8unorm,write>;
    @group(0) @binding(2) var linear:sampler;
    @compute @workgroup_size(8,8)
    fn down(@builtin(global_invocation_id) id:vec3u){
      let size=textureDimensions(dst);
      if(any(id.xy>=size)){return;}
      let uv=(vec2f(id.xy)+0.5)/vec2f(size);
      textureStore(dst,id.xy,id.z,textureSampleLevel(src,linear,uv,id.z,0.));
    }`});
  const mip=await device.createComputePipelineAsync({layout:'auto',compute:{module:kernel,entryPoint:'down'}});
  const mipClamp=device.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'});
  const clamp=device.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',
    maxAnisotropy:game.software?1:4});
  const repeat=device.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',
    addressModeU:'repeat',addressModeV:'repeat',maxAnisotropy:game.software?2:8});
  const live=new Set(),cache=new WeakMap(),sheets=new WeakMap(),updates=new WeakMap();
  function upload(image,array=false,chart=false,layered=array){
    const {data,width,height,depth=1}=image.image;
    if(array&&data?.levels){
      const texture=track(uploadBlocks(device,data));
      live.add(()=>release(texture));
      image.image.data=null;
      return texture.createView({dimension:'2d-array'})
    }
    // Temin path distance fields are single-channel, linearly filtered
    // survey data. Keep all resolutions on the same grid as WebGL.
    const red=!array&&data?.byteLength===width*height;
    const half=!array&&data instanceof Uint16Array&&data.length===width*height*4;
    // The library's ceiling lights need blurred copies, which need four channels.
    const blur=red&&image.generateMipmaps;
    const levelCount=chart||red&&!blur||half?1:1+Math.floor(Math.log2(Math.max(width,height)));
    const texture=device.createTexture({
      label:image.name||'Campus surface',size:[width,height,depth],format:red&&!blur?'r8unorm':half?'rgba16float':'rgba8unorm',
      mipLevelCount:levelCount,usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|
        (levelCount>1?GPUTextureUsage.STORAGE_BINDING:0)|(data?0:GPUTextureUsage.RENDER_ATTACHMENT)
    });
    track(texture);
    function write(){
      if(data){
        const pixels=blur?Uint8Array.from({length:data.length*4},(_,i)=>data[i>>2]):data;
        queue.writeTexture({texture},pixels,{bytesPerRow:red&&!blur?width:width*(half?8:4),rowsPerImage:height},[width,height,depth])
      }else{
        queue.copyExternalImageToTexture({source:image.image,flipY:!!image.flipY},
          {texture,premultipliedAlpha:!!image.premultiplyAlpha},[width,height])
      }
      if(levelCount>1){
        const encoder=device.createCommandEncoder();
        const view=baseMipLevel=>texture.createView({dimension:'2d-array',baseMipLevel,mipLevelCount:1});
        let previous=view(0);
        for(let k=1;k<levelCount;k++){
          const next=view(k);
          const bind=device.createBindGroup({layout:mip.getBindGroupLayout(0),entries:[
            {binding:0,resource:previous},{binding:1,resource:next},{binding:2,resource:mipClamp}
          ]});
          const p=encoder.beginComputePass();
          p.setPipeline(mip);p.setBindGroup(0,bind);
          p.dispatchWorkgroups(Math.ceil(Math.max(1,width>>k)/8),Math.ceil(Math.max(1,height>>k)/8),depth);
          p.end();previous=next
        }
        queue.submit([encoder.finish()])
      }
    }
    write();
    // Bus destination sheets acquire new strips as routes enter view.
    // Refresh the existing texture and its mip chain without rebinding it.
    if(image.isCanvasTexture){
      let version=image.version;
      updates.set(image,()=>{
        if(version!==image.version){write();version=image.version}
      })
    }
    function dispose(){
      image.removeEventListener?.('dispose',dispose);
      live.delete(dispose);cache.delete(image);sheets.delete(image);updates.delete(image);release(texture)
    }
    live.add(dispose);if(!array)image.addEventListener?.('dispose',dispose);
    return texture.createView({dimension:layered?'2d-array':'2d'})
  }
  // One small unfiltered survey grid locates every blade on the same
  // triangles as the ground mesh, even as the active survey scrolls.
  const lawn=device.createTexture({size:[24,24],format:'rgba32float',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  track(lawn);
  let survey,revision;
  const layout=device.createBindGroupLayout({entries:[
    ...[0,1].map(binding=>({binding,visibility:GPUShaderStage.FRAGMENT,sampler:{type:'filtering'}})),
    ...[2,3,4,5,6,7,8,9,10,12].map(binding=>({binding,visibility:GPUShaderStage.FRAGMENT,
      texture:{viewDimension:binding>=5?'2d':'2d-array'}})),
    {binding:11,visibility:GPUShaderStage.VERTEX,texture:{sampleType:'unfilterable-float'}}
  ]});
  const u=game.light.u;
  const white={image:{width:1,height:1,data:new Uint8Array([255,255,255,255])}};
  const inputs=[u.palette,u.reliefMap,u.closeTex].map(t=>upload(t?.value?.image?.data?t.value:white,true));
  const defaults=[repeat,clamp,...inputs].map((resource,binding)=>({binding,resource}));
  defaults.push({binding:11,resource:lawn.createView()});
  const neutral=upload(white);
  defaults.push({binding:12,resource:neutral});
  function sheet(t){
    if(!t||t===white)return neutral;
    if(!sheets.has(t))sheets.set(t,upload(t));
    return sheets.get(t)
  }
  // Dedicated persistent sky dome texture: light.setAfternoon() disposes the
  // old Three texture immediately, so copying into a persistent GPU texture
  // avoids destroying a texture still referenced by cached bind groups (like
  // surface.group in native-details.js) and avoids rebuilding bind groups.
  let skyTex=null,skyTexView=neutral,skyTexW=0,skyTexH=0,skySrc=null,skyVer=-1;
  let cachedSky=neutral,skyEpoch=0,frontage=null;
  const epochs=new WeakMap();
  function syncSky(){
    const dome=u.skyDome?.value;
    const img=dome?.image;
    const w=img?.width|0,h=img?.height|0;
    if(w>0&&h>0&&(dome!==skySrc||dome.version!==skyVer)){
      const levelCount=1+Math.floor(Math.log2(Math.max(w,h)));
      if(!skyTex||skyTexW!==w||skyTexH!==h){
        const old=skyTex;
        skyTex=device.createTexture({
          label:'Campus sky dome',size:[w,h,1],format:'rgba8unorm',mipLevelCount:levelCount,
          usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|
            (levelCount>1?GPUTextureUsage.STORAGE_BINDING:0)|(img.data?0:GPUTextureUsage.RENDER_ATTACHMENT)
        });
        skyTexView=skyTex.createView({dimension:'2d'});
        skyTexW=w;skyTexH=h;
        const t=skyTex;
        track(t);live.add(()=>release(t));
        void old
      }
      if(img.data){
        queue.writeTexture({texture:skyTex},img.data,{bytesPerRow:w*4,rowsPerImage:h},[w,h,1])
      }else{
        queue.copyExternalImageToTexture({source:img,flipY:!!dome.flipY},
          {texture:skyTex,premultipliedAlpha:!!dome.premultiplyAlpha},[w,h])
      }
      if(levelCount>1){
        const encoder=device.createCommandEncoder();
        const view=baseMipLevel=>skyTex.createView({dimension:'2d-array',baseMipLevel,mipLevelCount:1});
        let previous=view(0);
        for(let k=1;k<levelCount;k++){
          const next=view(k);
          const bind=device.createBindGroup({layout:mip.getBindGroupLayout(0),entries:[
            {binding:0,resource:previous},{binding:1,resource:next},{binding:2,resource:mipClamp}
          ]});
          const p=encoder.beginComputePass();
          p.setPipeline(mip);p.setBindGroup(0,bind);
          p.dispatchWorkgroups(Math.ceil(Math.max(1,w>>k)/8),Math.ceil(Math.max(1,h>>k)/8),1);
          p.end();previous=next
        }
        queue.submit([encoder.finish()])
      }
      skySrc=dome;skyVer=dome.version
    }
    if(skyTexView!==cachedSky){
      cachedSky=skyTexView;
      // Binding 12 carries skyDome for all non-pond outdoor materials (cars,
      // bronze, fountains, etc.) while staying strictly within 16 textures.
      defaults[defaults.length-1]={binding:12,resource:cachedSky};
      frontage=null;
      skyEpoch++;
      if(group!==undefined){group=bind(white);groupEpoch=skyEpoch}
    }
    return cachedSky
  }
  let group,groupEpoch=-1;
  function bind(image,room,grass,shoulders,windows){
    // All pages, including glass, share one set of light charts per visit.
    // The adjacent light patches are independent. Mips would bleed across seams.
    syncSky();
    const map=t=>sheet(t?.value);
    const views=room?[map(room.specimens),upload(image,false,true),
      upload((room.glazing??room.sunlight).value,false,true),map(room.paintings??room.prints),
      map(room.probes),map(room.wool??room.bindings)]:
      [sheet(image),sheet(grass),sheet(shoulders),...(windows||[neutral,neutral,neutral])];
    // No pond is seen from a room, so the lettering upstairs takes its place.
    const extra=room?.letters?map(room.letters):windows&&pond.view;
    const bindings=extra?defaults.slice(0,-1).concat({binding:12,resource:extra}):defaults.slice();
    // Rooms have no outdoor close-ups. The ceiling lights of the library use their place.
    if(room?.strips?.value)bindings[4]={binding:4,resource:upload(room.strips.value,false,false,true)};
    const result=device.createBindGroup({layout,entries:[...bindings,
      ...views.map((resource,i)=>({binding:i+5,resource}))]});
    if(!windows){cache.set(image,result);epochs.set(image,skyEpoch)}
    return result
  }
  group=bind(white);groupEpoch=skyEpoch;
  // One facade material can visit several shops without changing letter
  // masks. Rebind only on a decoded image or tenant change. The distant
  // facade can share the same letters but never these shop bindings.
  function windows(image,u){
    const sky=syncSky();
    const hasSide=!!u.sideMap.value.image?.width;
    const hasBay=!!(u.bayPlate.value&&u.bayMap.value.image?.width);
    const canopy=u.canopyAtlas?.value?.image?.width?sheet(u.canopyAtlas.value):neutral;
    const side=hasSide?sheet(u.sideMap.value):canopy;
    const bay=hasBay?sheet(u.bayMap.value):sky;
    const rooms=sheet(u.frontagesReady.value>0?u.frontagesMap.value:null);
    const trees=u.treeGrid?.value?.image?.width?u.treeGrid.value:null;
    const walls=u.wallGrid?.value?.image?.width?u.wallGrid.value:null;
    if(frontage?.image!==image||frontage.side!==side||frontage.bay!==bay||frontage.rooms!==rooms||
       frontage.pool!==pond.view||frontage.trees!==trees||frontage.walls!==walls){
      frontage={image,side,bay,rooms,pool:pond.view,trees,walls,
        group:bind(image,null,trees,walls,[side,bay,rooms])}
    }
    return frontage.group
  }
  const trafficGroups=new WeakMap();
  function traffic(u){
    syncSky();
    const signs=u.signs?.value;
    updates.get(signs)?.();
    const key=signs||u.wisconsin?.value||u;
    if(!trafficGroups.has(key)||epochs.get(key)!==skyEpoch){
      const sheets=[signs,u.wisconsin?.value,u.wallGrid?.value,u.treeGrid?.value,u.canopyAtlas?.value,null];
      const entries=sheets.map((image,i)=>({binding:i+5,resource:image?.image?.width?sheet(image):neutral}));
      trafficGroups.set(key,device.createBindGroup({layout,entries:[...defaults,...entries]}));
      epochs.set(key,skyEpoch)
    }
    return trafficGroups.get(key)
  }
  const enamelGroups=new WeakMap();
  function enamel(u){
    syncSky();
    const stopMap=u.stopPlate?.value,cartMap=u.cartPrint?.value,plateMap=u.wisconsin?.value;
    updates.get(stopMap)?.();updates.get(cartMap)?.();updates.get(plateMap)?.();
    const stop=sheet(stopMap?.image?.width?stopMap:null);
    const cart=sheet(cartMap?.image?.width?cartMap:null);
    const plate=sheet(plateMap?.image?.width?plateMap:null);
    let state=enamelGroups.get(u);
    if(!state||state.stop!==stop||state.cart!==cart||state.plate!==plate||state.epoch!==skyEpoch){
      const views=[stop,cart,plate,neutral,neutral,neutral];
      state={stop,cart,plate,epoch:skyEpoch,group:device.createBindGroup({layout,entries:[...defaults,
        ...views.map((resource,i)=>({binding:i+5,resource}))]})};
      enamelGroups.set(u,state)
    }
    return state.group
  }
  const outlooks=new WeakMap();
  function bindOutlook(m,kind,u){
    // The lighting switch replaces and disposes both the sky and crown
    // textures. Never reuse a group that still refers to the previous sky.
    const gym=kind===88,sky=kind===80,tree=kind===82||kind===84;
    const image=sheet(tree?(u.boughs??u.crowns).value:u.specimens?.value);
    const survey=sheet((gym?u.canopy:sky?u.bank:u.shadowSheet??u.planeShade)?.value);
    const panorama=gym?syncSky():sky?sheet(u.panorama?.value):neutral;
    let state=outlooks.get(m);
    if(!state){
      state={};outlooks.set(m,state);
      // The exterior grass grid is idle inside. Its vertex slot carries
      // the indoor fleet courses or measured tree registration instead.
      const table=outlookTable(kind,u);
      if(table){
        const texture=device.createTexture({label:m.name,size:[16,2],format:'rgba32float',
          usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
        track(texture);
        queue.writeTexture({texture},table,{bytesPerRow:256},[16,2]);
        state.grid=texture.createView();
        function dispose(){
          m.removeEventListener('dispose',dispose);outlooks.delete(m);live.delete(dispose);release(texture)
        }
        m.addEventListener('dispose',dispose);live.add(dispose)
      }
    }
    if(image!==state.image||survey!==state.survey||panorama!==state.panorama){
      const entries=defaults.slice();
      if(state.grid)entries[entries.findIndex(e=>e.binding===11)]={binding:11,resource:state.grid};
      const maps=[image,survey,panorama,neutral,gym?sheet(u.probes.value):neutral,neutral];
      maps.forEach((resource,i)=>entries.push({binding:i+5,resource}));
      Object.assign(state,{image,survey,panorama,group:device.createBindGroup({layout,entries})})
    }
    return state.group
  }
  function forMaterial(m){
    syncSky();
    if(groupEpoch!==skyEpoch){group=bind(white);groupEpoch=skyEpoch}
    const cached=img=>cache.has(img)&&epochs.get(img)===skyEpoch?cache.get(img):null;
    const u=m.uniforms;
    if(u?.ride)return traffic(u);
    if(u?.campusSignals)return enamel(u);
    if(u?.wardrobe&&u.detailMap?.value?.image?.width){
      const image=u.wardrobe.value;
      return cached(image)??bind(image,null,u.detailMap.value)
    }
    if(u?.pantry){
      const image=u.pantry.value;
      return cached(image)??bind(image,null,u.swatch.value)
    }
    const grid=u?.sodHeights?.value;
    if(grid&&(grid!==survey||grid.version!==revision)){
      queue.writeTexture({texture:lawn},grid.image.data,{bytesPerRow:24*16},[24,24]);
      survey=grid;revision=grid.version
    }
    const field=(u?.shoots??u?.nature??u?.florets)?.value;
    if(field?.image?.data){
      if(cached(field))return cached(field);
      const entries=defaults.slice();
      entries[3]={binding:3,resource:upload(field,true)};
      for(let i=5;i<=10;i++)entries.push({binding:i,resource:i===5?sheet(u.trees?.value):neutral});
      const result=device.createBindGroup({layout,entries});
      cache.set(field,result);epochs.set(field,skyEpoch);
      return result
    }
    // Local and visiting sailboats share one pigment atlas and cloth texture.
    if(u?.sailPrint?.value)return cached(u.sailPrint.value)??bind(u.sailPrint.value,null,u.swatch?.value);
    if(u?.rig&&u?.curve&&u.swatch?.value)return cached(u.swatch.value)??bind(u.swatch.value);
    if(u?.notices?.value)return cached(u.notices.value)??bind(u.notices.value);
    const view=outlookKinds.get(m.name);
    if(view)return bindOutlook(m,view,u);
    const chart=(u?.baked??u?.illumination)?.value;
    if(chart&&u.chartScale)return cached(chart)??bind(chart,u);
    const map=u?.groundMap??u?.tufts??u?.crowns??u?.trees??u?.woods??u?.wardrobe??u?.buckyMap??(u?.rider?u.swatch:null)??u?.letterMask??u?.signs??u?.board??u?.plates??u?.banners??u?.map;
    const image=map?.value??m.map??m.emissiveMap;
    if(!image?.image?.width||image.isRenderTargetTexture||image.isDataArrayTexture||
       (image.image.data&&image.image.data.byteLength!==4*image.image.width*image.image.height))return group;
    updates.get(image)?.();
    if(u?.bayPlate)return windows(image,u);
    return cached(image)??bind(image,null,u?.grassMap?.value,u?.shoulders?.value)
  }
  // A dedicated shader (e.g. the motorcycle's animated instruments) can
  // share the same upload, mip generation and disposal as the city.
  function texture(image){
    updates.get(image)?.();
    return sheet(image)
  }
  return {layout,memory,get group(){syncSky();return group},forMaterial,texture,pond,palette:inputs[0],repeat,destroy(){pond.destroy?.();release(lawn);for(const dispose of live)dispose()}}
}

export function uploadBlocks(device,{format,levels}){
  const texture=device.createTexture({label:'Close surfaces',format,size:[1024,1024,8],
    mipLevelCount:11,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  try{
    for(let mipLevel=0;mipLevel<11;mipLevel++){
      // WebGPU copies use physical block extents even for the 2x2 and 1x1 tail.
      const blocks=Math.max(1,256>>mipLevel);
      device.queue.writeTexture({texture,mipLevel},levels[mipLevel],
        {bytesPerRow:blocks*16,rowsPerImage:blocks},[blocks*4,blocks*4,8])
    }
    return texture
  }catch(error){texture.destroy();throw error}
}

// Texel payload only. Driver padding, tiling and residency are not exposed.
export function surfaceBytes(texture){
  const {format,width,height,mipLevelCount,depthOrArrayLayers}=texture;
  const blocks=/^(bc7|astc|etc2)/.test(format);
  const stride=blocks||format==='rgba32float'?16:format==='rgba16float'?8:format==='r8unorm'?1:4;
  let bytes=0;
  for(let mip=0;mip<mipLevelCount;mip++){
    const w=Math.max(1,width>>mip),h=Math.max(1,height>>mip);
    bytes+=stride*(blocks?Math.ceil(w/4)*Math.ceil(h/4):w*h)
  }
  return bytes*depthOrArrayLayers
}
