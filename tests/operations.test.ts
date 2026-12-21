import {worker} from './crew';
import assert from 'node:assert/strict';
import {createInitialState} from '../src/game/initialState';
import {checkSupply,forecast,orderStock,receiveStock,tick} from '../src/game/engine';
import {contractStock,counterStock,receiveFinished,withdrawFinished,contractStage,migrateDispatches} from '../src/game/finished-goods';
import {observeHour} from '../src/visual/model';
import {projectDockHour} from '../src/visual/dock-model';
import {expeditionPallets} from '../src/visual/expedition-model';
import {inspect,machineStatus} from '../src/visual/inspection';
import type {Contract} from '../src/game/types';

function cabinet(){
  const s=createInitialState();
  s.products.forEach(p=>p.unlocked=p.active=p.id==='gab-200');
  s.employees=[{id:'op',name:'Ana',role:'operador',station:'eq-1',skill:90,morale:95,fatigue:0,wage:20,hiredDay:1,lowMoraleDays:0}];
  s.equipment[0].operators=['op'];
  s.equipment[0].status='operando';
  receiveStock(s,'polimero',35,7.8);
  assert(orderStock(s,'polimero',100));
  return s;
}
let s=cabinet();
const before=structuredClone(s);
const risk=forecast(s).risks.find(r=>r.itemId==='polimero')!;
assert.deepEqual(s,before);
assert(risk.hour>s.hour+1&&risk.hour<risk.arrival!);
checkSupply(s);
const message=s.events[0];
assert.match(message.message,/Ana.*Gabinete Técnico.*ABS.*Reposição/);
const start=s.hour;
while(s.hour<risk.hour){
  assert(!s.shortageHours);
  s=tick(s);
}
assert(s.stock.find(l=>l.itemId==="polimero")!.qty<2.4);
if(!s.shortageHours)s=tick(s); // partial production can still finish in the shortage hour
assert.equal(s.shortageHours,1);
assert.match(machineStatus(s,s.equipment[0])!,/Sem material.*ABS/);
assert.equal(s.events.filter(e=>e.message.includes('ou parar em')).length,1);
console.log({warning:message.message,lead:risk.hour-start,actualStop:s.hour,arrival:risk.arrival});
const onTime=cabinet();
onTime.shipments[0].arrivesAtHour=risk.hour;
assert(!forecast(onTime).risks.some(r=>r.itemId==='polimero'));
const night=cabinet();
night.hour=18;
assert(forecast(night).risks[0].hour>=32);
night.employees[0].skill=10;
checkSupply(night);
assert(!night.supplyAlerts?.length);
night.employees[0].skill=100;
checkSupply(night);
assert(night.supplyAlerts?.length);
night.equipment[0].nightShift=true;
assert(forecast(night).risks[0].hour<32);
const product='sup-100';
function contract(id:string):Contract{
  return {id,kind:'avulso',clientId:id,client:id,productId:product,unitsPerDelivery:10,deliveriesTotal:1,deliveriesDone:0,pricePerUnit:70,qualityRequired:70,intervalDays:2,nextDueDay:2,penalty:100,lateDays:0,status:'ativo',proposed:{unitsPerDelivery:10,intervalDays:2,qualityRequired:70},signedDay:1,signedBy:null};
}
let g=createInitialState();
g.hour=15;
g.contracts=[contract('A')];
assert.equal(contractStage(g,g.contracts[0]),'Em produção');
receiveFinished(g,product,11,90);
assert.equal(contractStock(g,product,'A'),10);
assert.equal(counterStock(g,product),1);
g.contracts.push(contract('B'));
assert.equal(contractStock(g,product,'B'),1);
assert.equal(contractStage(g,g.contracts[1]),'Reservado');
assert.equal(withdrawFinished(g,product,1,'balcao').length,0);
receiveFinished(g,product,9,90);
assert.equal(contractStage(g,g.contracts[1]),'Reservado');
g=tick(g);
assert.equal(g.movement!.done.length,0);
g.employees=[worker()];
g=tick(g);
assert.equal(contractStage(g,g.contracts[1]),'Na doca');
const pallets=expeditionPallets(g);
assert.equal(pallets.length,2);
assert(pallets.every(p=>!p.rackId&&p.point[0]>=12&&p.point[1]<0));
while(g.hour<31)g=tick(g);
assert.equal(g.shipments.length,0);
const prior=g;
g=tick(g);
assert.equal(g.contractsCompleted,0);
assert.equal(g.deliveryRecord.onTime,0);
assert.equal(contractStage(g,g.contracts[0]),'Em trânsito');
assert.equal(g.shipments.length,2);
const frame=projectDockHour(prior,g,observeHour(prior,g),[]).frame;
for(const p of pallets){
 const move=frame.flows.find(l=>l.contractId===p.lot.contractId)!;
 assert.equal(move.dock,2);
 assert.deepEqual(move.from,p.point);
 assert.equal(move.lotId,p.lot.id);
}
assert.equal(inspect(g,frame,'dock-2').frame.flows.length,2);
assert.equal(inspect(g,frame,'dock-3').frame.flows.length,0);
const old=structuredClone(g);
for(const sh of old.shipments)delete sh.pendingReceipt;
for(const c of old.contracts){c.status='concluido';c.deliveriesDone=1;}
old.contractsCompleted=2;
migrateDispatches(migrateDispatches(old));
assert.equal(old.contractsCompleted,0);
while(g.hour<g.shipments[0].arrivesAtHour)g=tick(g);
assert.equal(g.contractsCompleted,2);
assert.equal(g.shipments.length,2);
assert.equal(g.deliveryRecord.onTime,2);
assert.equal(contractStage(g,g.contracts[0]),'Entregue');
console.log('PASS operations');
