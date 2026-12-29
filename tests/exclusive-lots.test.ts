import assert from 'node:assert/strict';
import {createInitialState} from '../src/game/initialState';
import {signContract} from '../src/game/engine';
import {proposalFit} from '../src/game/contracts';
import {allocateFinishedLots,contractStock,counterStock,receiveFinished,withdrawFinished,syncFinishedLots} from '../src/game/finished-goods';
import {beginMoves,manifest} from '../src/game/movement';
import {storageAreas} from '../src/game/warehouse';
import {expeditionPallets} from '../src/visual/expedition-model';
import type {Contract} from '../src/game/types';
const sku='sup-100';
function offer(id:string):Contract{
  const proposed={unitsPerDelivery:20,qualityRequired:60,intervalDays:2};
  return {id,kind:'exclusivo',clientId:id,client:id,productId:sku,...proposed,proposed,
    deliveriesTotal:1,deliveriesDone:0,pricePerUnit:90,nextDueDay:3,penalty:30,
    lateDays:0,status:'aberto',signedDay:null,signedBy:null};
}
const s=createInitialState();
s.contracts=[];s.finishedGoods={};s.finishedLots=[];s.hour=8;
for(const qty of [32,20,10]){receiveFinished(s,sku,qty,90);s.hour+=24;}
const [first,second,last]=s.finishedLots!;
const a=offer('agropecas');s.contracts.push(a);
assert(signContract(s,a.id));
assert.equal(contractStock(s,sku,a.id),20);
assert.equal(counterStock(s,sku),30);
assert.equal(manifest(s,a.id),first.id+'=20');
const b=offer('buyer2');s.contracts.push(b);
assert.equal(proposalFit(s,b).stockAvailable,20);
assert(signContract(s,b.id));
assert.equal(manifest(s,b.id),second.id+'=20');
assert.equal(counterStock(s,sku),10);
assert.deepEqual(withdrawFinished(s,sku,11,'balcao'),[]);
assert.equal(withdrawFinished(s,sku,10,'balcao')[0].id,last.id);
assert.equal(counterStock(s,sku),0);
beginMoves(s);s.movement!.staged[a.id]=manifest(s,a.id);
assert.equal(storageAreas(s).dispatch,20);
assert.equal(expeditionPallets(s).filter(p=>p.rackId).reduce((n,p)=>n+p.qty,0),32);
assert.equal(withdrawFinished(s,sku,20,'contrato',a.id)[0].id,first.id);
s.shipments.push({id:'t',kind:'entrega',status:'em_transito',contractId:a.id} as typeof s.shipments[number]);
const saved=JSON.parse(JSON.stringify(s));
syncFinishedLots(saved);
assert.equal(counterStock(saved,sku),0);
assert.equal(manifest(saved,b.id),second.id+'=20');
for(const status of ['concluido','rompido'] as const){
  saved.contracts[0].status=status;
  assert.equal(counterStock(saved,sku),12);
  assert.equal(contractStock(saved,sku,b.id),20);
}
const auto=createInitialState();
auto.contracts=[{...offer('a'),status:'ativo'},{...offer('b'),status:'ativo'}];
auto.finishedGoods={};auto.finishedLots=[];
receiveFinished(auto,sku,50,80);
assert.equal(contractStock(auto,sku,'a'),20);
assert.equal(contractStock(auto,sku,'b'),20);
assert.equal(counterStock(auto,sku),10);
assert.equal(new Set(allocateFinishedLots(auto).map(l=>l.id)).size,3);
receiveFinished(auto,sku,7,80);
assert.equal(counterStock(auto,sku),17);
assert.equal(allocateFinishedLots(auto).reduce((n,l)=>n+l.qty,0),57);
console.log('PASS per-lot exclusivity, dispatch, counter, concurrent buyers, releases and save');
const stagedBuyer=createInitialState();
stagedBuyer.finishedGoods={};stagedBuyer.finishedLots=[];stagedBuyer.contracts=[];
receiveFinished(stagedBuyer,sku,30,90);
stagedBuyer.contracts=[{...offer('z'),kind:'avulso',status:'ativo'}];
beginMoves(stagedBuyer);
const prior=manifest(stagedBuyer,'z');
stagedBuyer.movement!.staged.z=prior;
stagedBuyer.contracts.push({...offer('a'),status:'ativo',nextDueDay:2});
syncFinishedLots(stagedBuyer);
assert.equal(manifest(stagedBuyer,'z'),prior);
assert.equal(contractStock(stagedBuyer,sku,'a'),0);
assert.equal(counterStock(stagedBuyer,sku),10);
receiveFinished(stagedBuyer,sku,23,90);
assert.equal(contractStock(stagedBuyer,sku,'a'),20);
assert.equal(counterStock(stagedBuyer,sku),13);
assert.equal(manifest(stagedBuyer,'z'),prior);
