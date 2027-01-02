// Stable public room numbers. The point is on the approach outside the door.
// Dimensions describe the public portion of the building, not the entire lot.
export const neighbors=[
  [9,'memorial-library','Memorial Library',431,150.43,218.48,1.1,3.53,24,29,4.3,'West Corridor'],
  [10,'historical','Wisconsin Historical Society',401,31.6,177.66,270.9,5.76,19,32,9.4,'Library Reading Room'],
  [11,'pyle','Pyle Center',450,163.46,110.62,1.3,3.63,16,24,3.7,'Lee Lounge'],
  [12,'one-alumni','One Alumni Place',null,143,34,90,3,11,16,4,'Alumni Welcome Center'],
  [13,'science-hall','Science Hall',457,-72.25,125.92,271,11.89,15,21,6,'Geography'],
  [14,'radio-hall','Radio Hall',451,-139.12,91.86,164.6,13.71,10,12,3.5,'Radio Hall Lobby'],
  [15,'water-science','Water Science and Engineering Laboratory',488,-156.2,-1.16,318.6,6.28,11,15,3.8,'Water Science'],
  [16,'education','Education Building',372,-187.14,162.33,.7,21.71,18,20,5.2,'Education Commons']
].map(([id,slug,name,mapId,x,z,yaw,floor,width,depth,h,area])=>{
  const angle=yaw*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle);
  const origin={x:x+1.7*s,z:z-1.7*c};
  const X=origin.x+s*depth/2,Z=origin.z-c*depth/2;
  const dx=(Math.abs(c)*width+Math.abs(s)*depth)/2+2,dz=(Math.abs(c)*depth+Math.abs(s)*width)/2+2;
  return {id,slug,name,mapId,floor,origin,angle,width,depth,h,area,sound:'hall',
    entries:[{name,label:name,x,z,yaw,pitch:3,mode:'walk'}],bounds:[X-dx,Z-dz,X+dx,Z+dz]}
});
