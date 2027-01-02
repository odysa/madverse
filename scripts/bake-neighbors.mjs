import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {bake} from './venue-bake.mjs';
import {assemble} from '../src/venue-build.js';
import {encodeLight} from '../src/venue-light.js';
import {neighborModel} from '../src/neighbor-visit.js';
import {neighbors} from '../src/union-neighbors.js';

for(const site of neighbors){
  if(process.argv.length>2&&!process.argv.slice(2).includes(site.slug))continue;
  const model=assemble(neighborModel(site));
  const file=gzipSync(encodeLight(model,await bake(model,{rays:64,threads:3})),{level:9});
  writeFileSync('public/inside/'+site.slug+'.bin',file);
  console.log(site.slug,model.vertices,file.length)
}
