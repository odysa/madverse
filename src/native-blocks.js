// All three formats use one 16-byte block per 4x4 pixels, preserving the
// height channel in alpha. Codec IDs follow Basis Universal's transcoder.
export function blockFormat(features){
  for(const [family,format,codec] of [['bc','bc7-rgba-unorm',7],['astc','astc-4x4-unorm',10],['etc2','etc2-rgba8unorm',1]]){
    const feature='texture-compression-'+family;
    if(features.has(feature))return {feature,format,codec}
  }
}
