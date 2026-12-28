import {inventory,home} from '../src/game/modular';
import assert from 'node:assert/strict';
import {createInitialState} from '../src/game/initialState';
import {reducer} from '../src/game/reducer';
import {tick,orderStock} from '../src/game/engine';
import {availableCash,storageUsed,storageCapacity} from '../src/game/selectors';
import {beginMoves,schedule} from '../src/game/movement';
import {receiveFinished} from '../src/game/finished-goods';
import {observeHour} from '../src/visual/model';
import {worker} from './crew';

function factory(){
  const s=createInitialState();
  s.tutorialCompleted=s.persistenceEnabled=true;
  s.paused=s.autoPauseImportant=false;
  s.employees=[worker()];
  return s;
}

let s=factory();
assert(!orderStock(s,'nao-existe',5));
assert(orderStock(s,'aco-1020',901));
s=reducer(s,{type:'FIRE',employeeId:'almoxarife'});
s.employees.push(worker('operador'));
while(s.hour<33)s=tick(s);
assert.equal(s.shipments[0].status,'em_transito');
assert(storageUsed(s)<storageCapacity(s));
assert(s.movement?.waiting.some(t=>t.reason.includes('espaço')));
s=reducer(s,{type:'BUILD_PLAN',cells:[...inventory(s),{lot:home,i:0,k:'warehouse',r:0}]});
s=reducer(s,{type:'SET_FORKLIFT',kind:'gas',enabled:false});
s=tick(s);
assert.equal(s.shipments[0].status,'em_transito');
s=reducer(s,{type:'SET_FORKLIFT',kind:'gas',enabled:true});
s=tick(s);
for(let i=0;i<4&&s.shipments[0].status==='em_transito';i++)s=tick(s);
assert.equal(s.shipments[0].status,'concluido');
assert(storageUsed(s)<=storageCapacity(s));
assert.equal(tick(s).movement?.done.filter(t=>t.job==='recebimento').length,0);

s=factory();
s=reducer(s,{type:'SET_FORKLIFT',kind:'electric',enabled:false});
beginMoves(s);
const batch={key:'sup-100',label:'Suporte',qty:10};
assert(!schedule(s,[{...batch,job:'material'},{...batch,job:'producao'}]));
assert.equal(s.movement!.done.length,0);
s=reducer(s,{type:'SET_FORKLIFT',kind:'electric',enabled:true});
assert(schedule(s,[{...batch,job:'material'},{...batch,job:'producao'}]));

s=factory();
s.hour=23;
s.contracts=[{id:'c',kind:'avulso',clientId:'agropecas',client:'AgroPeças',productId:'sup-100',unitsPerDelivery:20,deliveriesTotal:1,deliveriesDone:0,pricePerUnit:70,qualityRequired:70,intervalDays:2,nextDueDay:1,penalty:100,lateDays:0,status:'ativo',proposed:{unitsPerDelivery:20,intervalDays:2,qualityRequired:70},signedDay:1,signedBy:null}];
s=tick(s);
receiveFinished(s,'sup-100',20,90);
while(s.hour<78)s=tick(s);
assert.equal(s.contractsCompleted,1);
assert.equal(s.deliveryRecord.late,1);
assert.equal(s.deliveryRecord.onTime,0);

s=factory();
receiveFinished(s,'sup-100',100,80);
const outsourced=tick(s);
s.vehicles=[{id:'v',name:'Caminhão',capacity:100,condition:80,costPerDay:0,status:'em_rota'}];
assert.equal(tick(s).cash,outsourced.cash);
s.vehicles[0].status='disponivel';
assert.equal(tick(s).cash,outsourced.cash);
assert(outsourced.closing!.cycles.frete.cost>tick(s).closing!.cycles.frete.cost);
s.paused=true;
assert.equal(reducer(s,{type:'TICK'}).hour,s.hour);
s.cash=-21000;
assert(reducer(s,{type:'TOGGLE_PAUSE'}).paused);
assert(reducer(s,{type:'SKIP_TO_MORNING'}).paused);
assert.equal(reducer(s,{type:'RESET_GAME'}).cash,32000);
console.log('PASS audit regression: warehouse, lifts, escrow, receipts, freight, deadlines, clock and bankruptcy');
