import assert from 'node:assert/strict';
import {createInitialState} from '../src/game/initialState';
import {receiveFinished} from '../src/game/finished-goods';
import {beginMoves,manifest} from '../src/game/movement';
import {starter,home} from '../src/game/modular';
import {floorPlan} from '../src/visual/plant-layout';
import {expeditionBays,expeditionPallets} from '../src/visual/expedition-model';
import {inspect} from '../src/visual/inspection';
import {emptyFrame,observeHour} from '../src/visual/model';
import {projectDockHour} from '../src/visual/dock-model';
import {tick} from '../src/game/engine';
import {worker} from './crew';

const s=createInitialState();
const racks=()=>expeditionBays(s).filter(b=>b.rackId);
assert.equal(racks().length,4);
receiveFinished(s,'sup-100',25,80);
const first=expeditionPallets(s)[0];
assert.ok(first.rackId);
assert.match(inspect(s,emptyFrame(s.hour),first.rackId).detail,/25 un/);
s.modules=starter.map(c=>c.i===4?{...c,i:5}:c);
s.modules.push({lot:home,i:0,k:'rack',r:0});
assert.equal(racks().length,6);
assert.deepEqual(racks().map(b=>b.point),floorPlan(s).palletRacks.flatMap(r=>r.bays));
receiveFinished(s,'sup-100',695,80);
const full=expeditionPallets(s);
assert.equal(full.length,18);
assert.ok(full.every(p=>p.rackId));
assert.equal(new Set(full.map(p=>p.point.join(',')+':'+p.level)).size,18);
s.contracts=[{id:'c',kind:'avulso',clientId:'agropecas',client:'AgroPeças',productId:'sup-100',unitsPerDelivery:20,deliveriesTotal:1,deliveriesDone:0,pricePerUnit:70,qualityRequired:70,intervalDays:2,nextDueDay:3,penalty:100,lateDays:0,status:'ativo',proposed:{unitsPerDelivery:20,intervalDays:2,qualityRequired:70},signedDay:1,signedBy:null}];
beginMoves(s);
const contract=()=>expeditionPallets(s).find(p=>p.lot.contractId==='c')!;
assert.ok(contract().rackId);
s.movement!.staged.c=manifest(s,'c');
assert.ok(!contract().rackId&&contract().point[0]>12&&contract().point[1]<0);
const queued=expeditionPallets(s,[{productId:'sup-100',qty:5,soldAtHour:7,label:'Venda'}]).find(p=>p.lot.zone==='aguardo')!;
assert.ok(!queued.rackId&&queued.point[0]>12&&queued.point[1]>=0);
let a=createInitialState();
a.employees=[{...worker('operador','op'),station:'eq-1'}];
a.equipment[0].operators=['op'];a.equipment[0].status='operando';a.paused=false;
let batches=0;
for(let i=0;i<8;i++){
 const b=tick(a),frame=projectDockHour(a,b,observeHour(a,b),[]).frame;
 for(const f of frame.flows.filter(f=>f.kind==='producao')){
   assert.ok(expeditionBays(b).some(x=>x.rackId&&x.point.join()===f.to.join()));
   assert.ok(f.employeeId&&f.toLevel!==undefined);batches++;
 }
 a=b;
}
assert.ok(batches>0);
console.log('PASS modular racks',batches,'production trips');
// The customer takes the entire batch before the clock advances again.
const before=createInitialState(),after=structuredClone(before);
after.hour++;
const raw=emptyFrame(after.hour);
raw.flows=[
 {id:'made',kind:'producao',lotId:'L1',itemId:'sup-100',label:'Suporte',qty:5,unit:'un.',from:[-6,3],to:[17,3],color:'#fff'},
 {id:'sold',kind:'venda',lotId:'L1',itemId:'sup-100',label:'Suporte',qty:5,unit:'un.',from:[17,3],to:[31,5],color:'#fff'},
];
const result=projectDockHour(before,after,raw,[]).frame;
const made=result.flows.find(f=>f.id==='made')!,sold=result.flows.find(f=>f.id==='sold')!;
assert.equal(made.pickupId,sold.id);
assert.deepEqual(made.to,sold.from);
assert.ok(expeditionBays(after).some(b=>b.rackId&&b.point.join()===made.to.join()));
assert.deepEqual(after.finishedGoods,{});
