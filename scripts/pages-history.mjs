// Archive each build BEFORE merging. Re-archiving old chunks would retain them forever.
import {copyFileSync,constants,readFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

export function mergeAssets(previous,current){
  for(const item of readdirSync(previous,{withFileTypes:true})){
    if(!item.isFile()||!/^[\w-][.\w-]*-[-\w]{8}\.(js|css|wasm)$/.test(item.name))
      throw Error('Unexpected Pages asset '+item.name);
    const from=join(previous,item.name),to=join(current,item.name);
    try{copyFileSync(from,to,constants.COPYFILE_EXCL)}
    catch(error){
      if(error.code!=='EEXIST'||!readFileSync(from).equals(readFileSync(to)))throw error
    }
  }
}

if(resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8'});
  const runs=JSON.parse(gh('run','list','--workflow','deploy.yml','--branch','main',
    '--status','success','--limit','2','--json','databaseId'));
  for(const {databaseId} of runs){
    const name='pages-assets';
    const {artifacts}=JSON.parse(gh('api',`repos/{owner}/{repo}/actions/runs/${databaseId}/artifacts?name=${name}`));
    if(!artifacts.some(a=>a.name===name&&!a.expired)){
      console.warn('No retained assets for deployment',databaseId);
      continue
    }
    const dir=join(process.env.RUNNER_TEMP,String(databaseId));
    gh('run','download',String(databaseId),'--name',name,'--dir',dir);
    mergeAssets(dir,'dist-pages/assets');
    console.log('Included assets from deployment',databaseId)
  }
}
