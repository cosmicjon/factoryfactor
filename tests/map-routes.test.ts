import assert from 'node:assert/strict';
import {createInitialState} from '../src/game/initialState';
import {emptyFrame,observeHour} from '../src/visual/model';
import {routes,layers} from '../src/visual/map-routes';
import {projectDockHour} from '../src/visual/dock-model';
import {worker} from './crew';
import {tick,orderStock} from '../src/game/engine';
const s=createInitialState();
for(const capacity of [0,300,900,3600]){
 s.storageExpansion=capacity;
 const paths=routes(s,emptyFrame(s.hour),true);
 assert.equal(new Set(paths.map(p=>p.layer)).size,layers.length);
 for(const path of paths)assert(path.points.flat().every(Number.isFinite)&&path.end>path.start);
 for(const [layer,x,z] of [[0,-26,3],[6,26,-6],[7,26,5]])
   assert(paths.some(p=>p.layer===layer&&p.points.some(q=>q[0]===x&&q[1]===z)));
}
assert.equal(routes(s,emptyFrame(s.hour),false).length,0);
s.paused=s.autoPauseImportant=false;s.tutorialCompleted=true;
s.employees=[worker('almoxarife','Ana')];
assert(orderStock(s,'polimero',45));s.shipments[0].arrivesAtHour=s.hour+1;
const b=tick(s),snapshot=JSON.stringify(b);
const f=projectDockHour(s,b,observeHour(s,b),[]).frame;
const r=routes(b,f,false);
assert(r.some(p=>p.name.includes('Ana')&&p.layer===1));
assert(!r.some(p=>p.layer===7));
assert.equal(JSON.stringify(b),snapshot);
console.log('PASS map: nine layers, three docks, four layouts, empty and actual hour, no state changes');
