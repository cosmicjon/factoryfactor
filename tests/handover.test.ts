import assert from 'node:assert/strict';
import {createInitialState} from '../src/game/initialState';
import {receiveFinished} from '../src/game/finished-goods';
import {tick} from '../src/game/engine';
import {worker} from './crew';
import {observeHour} from '../src/visual/model';
import {projectDockHour} from '../src/visual/dock-model';
import {expeditionPallets} from '../src/visual/expedition-model';
import {withApproaches} from '../src/visual/walking';
import {sceneSchedule} from '../src/visual/receiving';
import {travel,waitingAtCounter,visibleFrom,dropPhase} from '../src/visual/pallet-timing';
import {DOCKS,alongDockPath} from '../src/visual/dock-layout';

function sample(due:number){
 const a=createInitialState();a.hour=8;a.paused=false;a.tutorialCompleted=true;
 a.employees=[worker('almoxarife'),worker('vendedor')];
 receiveFinished(a,'sup-100',90,80);
 a.contracts=[{id:'c',kind:'avulso',clientId:'agropecas',client:'AgroPeças',productId:'sup-100',unitsPerDelivery:45,deliveriesTotal:1,deliveriesDone:0,pricePerUnit:70,qualityRequired:70,intervalDays:2,nextDueDay:due,penalty:100,lateDays:0,status:'ativo',proposed:{unitsPerDelivery:45,intervalDays:2,qualityRequired:70},signedDay:1,signedBy:null}];
 const b=tick(a),snapshot=JSON.stringify(b);
 const {frame}=projectDockHour(a,b,observeHour(a,b),[]);
 const replay=withApproaches(sceneSchedule(b,frame.flows),b);
 assert.equal(JSON.stringify(b),snapshot);
 return {a,b,frame,replay};
}
const {b,replay,frame}=sample(2);
const reserve=replay.find(e=>e.flow.kind==='reserva')!;
const pallets=expeditionPallets(b).filter(p=>p.lot.contractId==='c');
assert.equal(pallets.length,2);
for(const pallet of pallets){
 assert.equal(visibleFrom(pallet,replay),reserve.delay+dropPhase*reserve.duration);
 assert.ok(visibleFrom(pallet,replay)>reserve.delay);
}
const sale=replay.find(e=>e.flow.kind==='venda')!;
assert.ok(sale.clerk&&sale.service>0&&sale.flow.employeeId);
for(const phase of [.55,.62,.73]){
 assert.ok(waitingAtCounter(sale.flow,phase));
 const [x,z]=alongDockPath(sale.flow.waypoints!,travel(sale.flow,phase));
 assert.ok(Math.hypot(x-23,z-5)<1e-6);
}
assert.deepEqual(alongDockPath(sale.flow.waypoints!,travel(sale.flow,.99)),[26.45,DOCKS[3].point[1]]);
assert.equal(frame.sold,b.today.sold);
assert.equal(frame.pendingSales.length,0);
const immediate=sample(1).replay;
const load=immediate.find(e=>e.flow.kind==='entrega')!;
const move=immediate.find(e=>e.flow.kind==='reserva')!;
assert.equal(move.flow.pickupId,load.flow.id);
assert.ok(move.delay+move.duration<=load.delay);
console.log('PASS staging, same-hour handoff, sale, physical wait and single dispatch');
