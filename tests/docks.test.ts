import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/initialState';
import { tick } from '../src/game/engine';
import type { Contract, GameState } from '../src/game/types';
import { emptyFrame, observeHour, employeePlace, type Frame, type PendingSale } from '../src/visual/model';
import { expeditionPallets } from '../src/visual/expedition-model';
import { DOCKS, FINISHED_ZONES, shipmentPosition } from '../src/visual/dock-layout';
import { projectDockHour, finishedAllocation, dock3IsOpen, encodeDockCheckpoint, decodeDockCheckpoint } from '../src/visual/dock-model';
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
function base(hour=17){const s=createInitialState();s.hour=hour;s.paused=false;s.persistenceEnabled=true;s.tutorialCompleted=true;s.finishedGoods={'sup-100':250};s.cash=100000;return s;}
function contract(patch:Partial<Contract>={}):Contract{return {id:'test-contract',kind:'avulso',clientId:'fixture',client:'Fixture',productId:'sup-100',unitsPerDelivery:40,deliveriesTotal:1,deliveriesDone:0,pricePerUnit:50,qualityRequired:30,intervalDays:3,nextDueDay:2,penalty:20,lateDays:0,status:'ativo',proposed:{unitsPerDelivery:40,intervalDays:3,qualityRequired:30},signedDay:1,signedBy:null,...patch};}
let state=base(),pending:PendingSale[]=[],soldOvernight=0;
for(let i=0;i<14;i++){
  // Price changes test exact historical quantities instead of reparsing rounded log text.
  if(i===4)state.products[0].price=53.75;
  const after=tick(state),raw=observeHour(state,after);assert.ok(raw.reconciled);
  const original=JSON.stringify(after),previous=JSON.stringify(pending);
  const result=projectDockHour(state,after,raw,pending);assert.equal(JSON.stringify(after),original,'Projection must not modify the engine');assert.equal(JSON.stringify(pending),previous,'Pending input must remain immutable');
  soldOvernight+=raw.sold;close(result.pending.reduce((sum,lot)=>sum+lot.qty,0),soldOvernight);
  assert.ok(result.frame.flows.filter(f=>f.kind==='venda').every(f=>f.stage==='aguardando'&&f.dock===3));
  assert.ok(!result.frame.flows.some(f=>f.kind==='expedicao_balcao'));
  for(const flow of result.frame.flows.filter(f=>f.kind==='venda'))assert.ok(expeditionPallets(after,result.pending).some(p=>p.lot.zone==='aguardo'&&p.point[0]===flow.to[0]&&p.point[1]===flow.to[1]));
  if(after.hour===24){const encoded=encodeDockCheckpoint(after,result.pending);assert.deepEqual(decodeDockCheckpoint(after,encoded),result.pending,'Midnight checkpoint must preserve exact lots');const mismatch={...after,hour:25};assert.equal(decodeDockCheckpoint(mismatch,encoded).length,0,'Reject a queue from a different save');}
  state=after;pending=result.pending;
}
assert.equal(state.hour%24,7);assert.ok(pending.length>0);
const morning=tick(state),morningRaw=observeHour(state,morning),out=projectDockHour(state,morning,morningRaw,pending);
assert.equal(out.pending.length,0);close(out.frame.flows.filter(f=>f.kind==='expedicao_balcao').reduce((sum,f)=>sum+f.qty,0),soldOvernight);close(out.frame.sold,morningRaw.sold);
for(const flow of out.frame.flows.filter(f=>f.kind==='venda'||f.kind==='expedicao_balcao')){assert.equal(flow.dock,3);assert.deepEqual(flow.to,DOCKS[3].street);assert.ok(flow.waypoints?.some(p=>p[0]===DOCKS[3].point[0]&&p[1]===DOCKS[3].point[1]));}
const next=tick(morning);const noDuplicate=projectDockHour(morning,next,observeHour(morning,next),out.pending);assert.equal(noDuplicate.frame.flows.filter(f=>f.kind==='expedicao_balcao').length,0,'A queued sale ships exactly once');
const day=base(8);assert.ok(dock3IsOpen(day));const dayNext=tick(day);assert.equal(projectDockHour(day,dayNext,observeHour(day,dayNext),[]).pending.length,0);
const full=base(18);full.equipment[0].nightShift=true;full.equipment[0].status='operando';full.equipment[0].operators=['op'];full.employees=[{id:'op',name:'Operador',role:'operador',station:'eq-1',skill:80,morale:80,fatigue:0,wage:8,hiredDay:1,lowMoraleDays:0}];
assert.ok(dock3IsOpen(full));const fullNext=tick(full);const continuous=projectDockHour(full,fullNext,observeHour(full,fullNext),pending);assert.equal(continuous.pending.length,0);assert.ok(continuous.frame.flows.filter(f=>f.kind==='venda').every(f=>f.stage==='saida'));
const off=structuredClone(full);off.equipment[0].status='parado';assert.equal(dock3IsOpen(off),false,'A stopped night line does not provide an active night shift');
const pausedResult=projectDockHour(off,off,emptyFrame(off.hour),pending);assert.deepEqual(pausedResult.pending,pending,'Pausing must not drain the queue');
// Receiving and contract shipping use distinct actual dock endpoints.
const shipping=base(23);shipping.contracts=[contract()];shipping.shipments=[{id:'incoming',kind:'recebimento',description:'Aço',itemId:'aco-1020',qty:73.25,departedAtHour:0,arrivesAtHour:24,contractId:null,vehicleId:null,value:100,status:'em_transito'}];
const shipped=tick(shipping),sf=projectDockHour(shipping,shipped,observeHour(shipping,shipped),[]).frame;
const receipt=sf.flows.find(f=>f.kind==='recebimento')!;assert.equal(receipt.dock,1);assert.deepEqual(receipt.from,DOCKS[1].point);close(receipt.qty,73.25);
const delivery=sf.flows.find(f=>f.kind==='entrega')!;assert.equal(delivery.dock,2);assert.equal(delivery.cargo,'contrato');assert.deepEqual(delivery.to,DOCKS[2].street);assert.ok(delivery.waypoints?.some(p=>p[0]===26&&p[1]===-6));
assert.deepEqual(shipmentPosition('recebimento',1),DOCKS[1].point);assert.deepEqual(shipmentPosition('entrega',0),DOCKS[2].point);
// Distinct product figures split actual stock rather than duplicating it.
const allocated=base();allocated.finishedGoods={'sup-100':60.125};allocated.contracts=[contract({unitsPerDelivery:40})];let split=finishedAllocation(allocated)[0];close(split.contract,40);close(split.counter,20);close(split.contract+split.counter,60);
allocated.contracts.push(contract({id:'other',unitsPerDelivery:80}));split=finishedAllocation(allocated)[0];close(split.contract,60);close(split.counter,0);
allocated.contracts=[contract({nextDueDay:10})];close(finishedAllocation(allocated)[0].counter,60);
allocated.contracts=[contract({kind:'exclusivo',nextDueDay:10})];close(finishedAllocation(allocated)[0].contract,60);
const manufacturing=structuredClone(full);manufacturing.hour=9;manufacturing.finishedGoods={};manufacturing.contracts=[contract({unitsPerDelivery:1})];const manufactured=tick(manufacturing);const m=projectDockHour(manufacturing,manufactured,observeHour(manufacturing,manufactured),[]).frame;
close(m.flows.filter(f=>f.kind==='producao').reduce((a,f)=>a+f.qty,0),m.produced);assert.ok(m.flows.some(f=>f.kind==='producao'&&f.cargo==='contrato'));assert.ok(m.flows.some(f=>f.kind==='producao'&&f.cargo==='balcao'));
// Exactly the people paid on the current shift remain visible in the scene.
const crew=structuredClone(full);crew.employees.push({...crew.employees[0],id:'sales',name:'Vendedor',role:'vendedor',station:null});assert.equal(employeePlace(crew,0).working,true);assert.equal(employeePlace(crew,1).working,false);crew.equipment[0].nightShift=false;crew.employees.forEach((_,i)=>assert.equal(employeePlace(crew,i).working,false));crew.hour=8;crew.employees.forEach((_,i)=>assert.equal(employeePlace(crew,i).working,true));
assert.equal(decodeDockCheckpoint(base(),'{bad json').length,0);
console.log(JSON.stringify({passed:true,overnightHours:14,heldUnits:soldOvernight,morningDispatchUnits:out.frame.flows.filter(f=>f.kind==='expedicao_balcao').reduce((a,f)=>a+f.qty,0),cases:['3 dock paths','18h boundary','00h checkpoint','08h flush','active 24h shift','pause','no double sale','no double shipment','mixed prices and fractions','contract allocation','exclusive contracts','staff shift visibility','engine immutability']},null,2));
