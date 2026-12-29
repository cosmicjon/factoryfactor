import {worker} from './crew';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/initialState';
import { tick, signContract } from '../src/game/engine';
import { evaluateNegotiatedContract, proposalFit } from '../src/game/contracts';
import { receiveFinished, withdrawFinished, finishedLots, allocateFinishedLots, productPackaging, counterStock } from '../src/game/finished-goods';
import { applyWorkforce, creditOrders } from '../src/game/workforce';
import { expeditionPallets } from '../src/visual/expedition-model';
import { floorPlan } from '../src/visual/plant-layout';
import { observeHour, type PendingSale } from '../src/visual/model';
import { projectDockHour, encodeDockCheckpoint, decodeDockCheckpoint } from '../src/visual/dock-model';
import type { Contract } from '../src/game/types';

function factory(){
 const s=createInitialState();s.hour=8;s.cash=100000;s.persistenceEnabled=true;s.tutorialCompleted=true;s.paused=false;s.autoPauseImportant=false;
 s.employees=[{id:'op',name:'Teste',role:'operador',station:'eq-1',skill:85,morale:90,fatigue:0,wage:20,hiredDay:1,lowMoraleDays:0}];
 s.equipment[0].operators=['op'];s.equipment[0].status='operando';s.stock.forEach(l=>l.qty=160);s.storageExpansion=2000;s.strategy.contractShare=1;return s;
}
function proposal(patch:Partial<Contract>={}):Contract{
 return {id:'c',kind:'avulso',clientId:'agropecas',client:'AgroPeças',productId:'sup-100',unitsPerDelivery:20,deliveriesTotal:1,deliveriesDone:0,pricePerUnit:70,qualityRequired:70,intervalDays:2,nextDueDay:3,penalty:100,lateDays:0,status:'aberto',proposed:{unitsPerDelivery:20,intervalDays:2,qualityRequired:70},signedDay:null,signedBy:null,...patch};
}

const legacy=factory();legacy.finishedGoods={'sup-100':120.75};legacy.contracts=[proposal({status:'ativo',unitsPerDelivery:40,nextDueDay:2})];
assert.equal(finishedLots(legacy).reduce((n,l)=>n+l.qty,0),120);
assert.equal(legacy.finishedGoods['sup-100'],120.75);
assert.equal(counterStock(legacy,'sup-100'),80);
assert.equal(withdrawFinished(legacy,'sup-100',10,'balcao').reduce((n,l)=>n+l.qty,0),10);
assert.equal(counterStock(legacy,'sup-100'),70);
assert.equal(allocateFinishedLots(legacy).filter(l=>l.destination==='contrato').reduce((n,l)=>n+l.qty,0),40);
assert.deepEqual(withdrawFinished(legacy,'sup-100',1.5,'balcao'),[]);
assert.equal(legacy.finishedGoods['sup-100'],110.75);

const batches=factory();batches.finishedGoods={};
applyWorkforce(batches,{type:'CREATE_MANUFACTURING_ORDER',productId:'sup-100',quantity:3});
applyWorkforce(batches,{type:'CREATE_MANUFACTURING_ORDER',productId:'sup-100',quantity:4});
receiveFinished(batches,'sup-100',7,80);creditOrders(batches,'sup-100',7);
assert.deepEqual(batches.finishedLots!.map(l=>l.qty),[3,4]);
assert.ok(batches.workforce!.orders.every(o=>o.status==='concluida'));
applyWorkforce(batches,{type:'SET_MANUFACTURING_MODE',mode:'automatico'});
receiveFinished(batches,'gab-200',9,90);receiveFinished(batches,'red-300',5,80);
const fifo=withdrawFinished(batches,'sup-100',4,'balcao');assert.deepEqual(fifo.map(l=>l.qty),[3,1]);assert.notEqual(fifo[0].id,fifo[1].id);
assert.equal(new Set(['sup-100','gab-200','red-300'].map(id=>productPackaging(id).shape)).size,3);
let pending:PendingSale[]=[{productId:'sup-100',label:'Suporte',qty:3,soldAtHour:18,lotId:'vendido-of-1'},{productId:'sup-100',label:'Suporte',qty:1,soldAtHour:18,lotId:'vendido-of-2'},{productId:'gab-200',label:'Gabinete',qty:2,soldAtHour:18,lotId:'vendido-gab'}];
const pallets=expeditionPallets(batches,pending),plan=floorPlan(batches,pending);
assert.equal(new Set(pallets.map(p=>p.id)).size,pallets.length);
assert.equal(pallets.filter(p=>p.lot.zone==='aguardo').length,3,'Separate sold orders never share a pallet');
for(const p of pallets){assert.ok(Number.isInteger(p.qty));assert.ok(p.point[1]-1>plan.north);assert.ok(p.point[1]+1<6.5);assert.ok(p.point[0]+1<24);}
assert.equal(pallets.reduce((n,p)=>n+p.qty,0),Object.values(batches.finishedGoods).reduce((n,q)=>n+q,0)+6);

// Card and signature evaluate the same negotiated terms, including rejected terms.
for(const unitsPerDelivery of [11,20,30])for(const intervalDays of [1,2,5]){
 const s=factory(),c=proposal();s.contracts=[c];const terms={unitsPerDelivery,intervalDays,qualityRequired:70};
 const evaluation=evaluateNegotiatedContract(s,c,terms);
 assert.equal(signContract(s,c.id,terms),evaluation.blockingReason===null);
 if(!evaluation.blockingReason){assert.equal(c.pricePerUnit,evaluation.price);assert.equal(c.unitsPerDelivery,unitsPerDelivery);}
}
const mixed=factory();mixed.products[1].unlocked=true;mixed.products[1].active=true;
const light=proposalFit(mixed,proposal()),heavy=proposalFit(mixed,proposal({productId:'gab-200'}));
assert.ok(Math.abs(heavy.share/light.share-1.6)<1e-8,'Product machine load must enter capacity');
assert.ok(Math.abs(heavy.availablePerDay/light.availablePerDay-1/1.6)<1e-8);
mixed.history=Array.from({length:7},(_,i)=>({day:i+1,produced:0,sold:0,revenue:0,expenses:0,cash:100000,quality:80,morale:80}));
assert.equal(proposalFit(mixed,proposal()).availablePerDay,light.availablePerDay,'A quiet week cannot erase installed staffed capacity');
const deadline=factory();deadline.hour=23;const urgent=proposal({unitsPerDelivery:1,intervalDays:1});assert.equal(proposalFit(deadline,urgent).impossible,true);
deadline.finishedGoods={'sup-100':1};deadline.equipment[0].status='parado';assert.equal(proposalFit(deadline,urgent).impossible,false,'An existing whole batch can cover a one-off');
deadline.contracts=[proposal({id:'existing',clientId:'other',status:'ativo',unitsPerDelivery:1,nextDueDay:2})];assert.equal(proposalFit(deadline,urgent).impossible,true,'The same piece cannot cover two clients');
const stocked=factory();stocked.finishedGoods={};receiveFinished(stocked,'sup-100',20,90);stocked.equipment[0].status='parado';
assert.equal(proposalFit(stocked,proposal({qualityRequired:89})).qualityOk,1,'Assessment uses the actual stocked batch quality');
stocked.contracts=[proposal({id:'exclusive',clientId:'other',status:'ativo',kind:'exclusivo'})];
assert.equal(proposalFit(stocked,proposal()).stockAvailable,0);
assert.equal(proposalFit(stocked,proposal()).impossible,true);
stocked.hour+=24;
receiveFinished(stocked,'sup-100',20,90);
assert.equal(proposalFit(stocked,proposal()).blockingReason,null);

// Actual hourly production, FIFO sales, night storage and morning dispatch reconcile.
let state=factory();state.strategy.contractShare=.65;state.hour=16;pending=[];
for(let i=0;i<48;i++){
 const before=state;state=tick(state);const raw=observeHour(before,state);assert.ok(raw.reconciled);
 const projected=projectDockHour(before,state,raw,pending);pending=projected.pending;
 for(const [id,qty] of Object.entries(state.finishedGoods))assert.equal(finishedLots(state).filter(l=>l.productId===id).reduce((n,l)=>n+l.qty,0),Math.floor(qty+1e-8));
 assert.ok(pending.every(l=>Number.isInteger(l.qty)));
 assert.deepEqual(decodeDockCheckpoint(state,encodeDockCheckpoint(state,pending)),pending);
 assert.equal(expeditionPallets(state,pending).reduce((n,p)=>n+p.qty,0),finishedLots(state).reduce((n,l)=>n+l.qty,0)+pending.reduce((n,l)=>n+l.qty,0));
}
const shipment=factory();shipment.hour=31;shipment.equipment[0].status="parado";shipment.employees.push(worker());shipment.finishedGoods={};shipment.contracts=[proposal({status:'ativo',nextDueDay:2})];receiveFinished(shipment,'sup-100',20,83);
const shipped=tick(shipment),cargo=shipped.shipments.find(s=>s.kind==='entrega')!;assert.ok(cargo);assert.equal(cargo.qty,20);assert.equal(cargo.lots!.reduce((n,l)=>n+l.qty,0),20);assert.equal(cargo.quality,83);assert.equal(shipped.finishedGoods['sup-100'],0);
console.log('PASS: negotiated signature parity, mixed-product capacity, real deadlines, stock without machinery, no double reservations; FIFO lots, three package types, separated pallets, 48 reconciled hours, saved night queues and complete contract manifests.');
