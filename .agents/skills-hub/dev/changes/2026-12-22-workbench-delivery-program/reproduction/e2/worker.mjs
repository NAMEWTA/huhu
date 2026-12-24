import fs from 'node:fs';
import path from 'node:path';
import { failure, memory } from './observations.mjs';

const [phase,scratch,browser] = process.argv.slice(2);
if (!process.send || !scratch || !path.basename(scratch).startsWith('.scratch-') ||
    path.dirname(path.dirname(fs.realpathSync(scratch))) !== fs.realpathSync(import.meta.dirname))
  throw new Error('Invoke through run.mjs');
try {
  if (phase === 'dispatcher' || phase === 'index') await (await import('./search.mjs'))[phase](scratch);
  else if (phase === 'reads' || phase === 'restricted' || phase === 'watch' || phase === 'editor')
    await (await import('./engine.mjs')).enginePhase(phase,scratch,browser);
  else if (phase === 'sftp') await (await import('./browser.mjs')).sftp(scratch,browser);
  else if (['prepare','import','cancel'].includes(phase)) await (await import('./packages.mjs')).packages(phase,scratch);
  else throw new Error();
} catch (err) {
  if (!err?.recorded) process.send({type:'sample',name:phase+'.setup-or-operation',step:'setup-or-operation',...failure(err)});
}
process.send({type:'detail',name:'workerExit',data:memory()});
await new Promise(resolve => process.send({type:'done'},resolve));
process.disconnect();
