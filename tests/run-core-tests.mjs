import {buildSync} from 'esbuild';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');const dir=mkdtempSync(join(tmpdir(),'factory-core-'));
try{for(const name of ['management','economy','engineering','billing','android','machine-sales','electric','retention','closing','recruitment','pickups','pricing','yard','handover','modular-racks','tutorial15','activity-camera','audit-regression','timing','walking','map-routes','production-animation','receiving','movement','operations','pallet-racks','expedition-layout','expedition-contracts','exclusive-lots','player-feedback','workforce','cloud-snapshot','docks','finance-scene','metrics','expansion-controls','visual-engine']){const out=join(dir,name+'.cjs');buildSync({absWorkingDir:root,entryPoints:[`tests/${name}.test.ts`],outfile:out,bundle:true,platform:'node',format:'cjs',logLevel:'warning'});const r=spawnSync(process.execPath,[out],{stdio:'inherit',cwd:root,timeout:60000});if(r.error)throw r.error;if(r.status!==0)throw new Error(`${name} failed`);}}finally{rmSync(dir,{recursive:true,force:true});}
