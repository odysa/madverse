// Shared by scene builders and the texture worker without importing the campus.
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export function random(seed) {
  return () => {let n=seed=(seed+0x6d2b79f5)|0; n=Math.imul(n^n>>>15,1|n);
    n=(n+Math.imul(n^n>>>7,61|n))^n;return ((n^n>>>14)>>>0)/4294967296};
}
export function vec(a,b){return [b[0]-a[0],b[1]-a[1],b[2]-a[2]]}
export function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
export function unit(a){const d=Math.hypot(...a)||1;return [a[0]/d,a[1]/d,a[2]/d]}
export function plus(a,b,f=1){return [a[0]+b[0]*f,a[1]+b[1]*f,a[2]+b[2]*f]}
