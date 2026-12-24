import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

export const batchTerm = k => 'e2burstgroup'+String(k).padStart(3,'0')+'x';
export function burstFile(i) {
  const group = Math.floor(i/100), n=String(i).padStart(4,'0');
  const title='Burst '+n;
  return {group,title,path:'ExternalBurst/ext-'+n+'.md',text:'# '+title+'\n\n'+batchTerm(group)+' external '+n+'\n'};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const dir=fs.realpathSync(process.argv[2]);
  if (!process.send || path.basename(dir)!=='vault' ||
      !path.basename(path.dirname(dir)).startsWith('.scratch-') ||
      path.dirname(path.dirname(path.dirname(dir)))!==fs.realpathSync(import.meta.dirname)) throw new Error('Unexpected writer location');
  process.once('message',msg=>{
    if (msg!=='start') throw new Error('Unexpected command');
    const t=performance.now();
    for(let i=0;i<2000;i++){
      const file=burstFile(i);
      fs.writeFileSync(path.join(dir,file.path),file.text,{flag:'wx'});
    }
    process.send({count:2000,writeMs:performance.now()-t,pid:process.pid},()=>process.disconnect());
  });
  process.send({ready:true});
}
