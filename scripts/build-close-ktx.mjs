// ImageMagick 6 and Basis Universal 1.16.3. Preserve atlas-pixels.js layer
// order: split in reading order, then flip each layer independently.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const art=fileURLToPath(new URL('../public/art/',import.meta.url));
const dir=mkdtempSync(join(tmpdir(),'madverse-ktx-'));
try{
  execFileSync('convert',[join(art,'close.webp'),'-crop','1024x1024','+repage','-flip','PNG32:layer-%d.png'],{cwd:dir});
  execFileSync(process.env.BASISU||'basisu',['-ktx2','-tex_type','2darray','-tex_array','-linear',
    '-mipmap','-mip_filter','box','-q','255','-comp_level','2','-max_threads','4',
    ...Array.from({length:8},(_,i)=>'layer-'+i+'.png'),'-output_file',join(art,'close.ktx2')],
    {cwd:dir,stdio:'inherit'})
}finally{rmSync(dir,{recursive:true,force:true})}
