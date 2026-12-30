import {losses} from '../src/game/licensing'
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/initialState';
import { reducer } from '../src/game/reducer';
import { tick } from '../src/game/engine';
import { observeHour, employeePlace, machinePoint } from '../src/visual/model';
import { ITEM_MODELS, EQUIPMENT_MODELS } from '../src/game/content';
import { TUTORIAL_STEPS } from '../src/game/tutorial';
import { isRunningNow, techEffects } from '../src/game/selectors';
import type { GameState, Employee } from '../src/game/types';

let seed=731;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const near=(a:number,b:number,message:string)=>assert.ok(Math.abs(a-b)<1e-6,`${message}: ${a} vs ${b}`);
function employee(id:string,role:Employee['role'],station:string|null=null):Employee{return {id,name:`Teste ${id}`,role,station,skill:84,morale:85,fatigue:0,wage:8,hiredDay:1,lowMoraleDays:0};}
function check(a:GameState,b:GameState){const before=JSON.stringify(a),after=JSON.stringify(b);const frame=observeHour(a,b);assert.equal(JSON.stringify(a),before,'Observer mutated previous engine state');assert.equal(JSON.stringify(b),after,'Observer mutated current engine state');assert.ok(frame.reconciled,`Unreconciled hour ${b.hour}`);near(frame.flows.filter(f=>f.kind==='producao').reduce((s,f)=>s+f.qty,0),b.totalProduced-a.totalProduced,'Production conservation');assert.ok(frame.flows.every(f=>f.qty>0&&Number.isFinite(f.qty)),'Invalid lot quantity');return frame;}
let initial=createInitialState();let idle=tick(initial);assert.equal(check(initial,idle).flows.filter(f=>f.kind==='material').length,0,'Natural spoilage must not animate as production');assert.equal(idle.totalProduced,0);assert.equal(initial.employees.length,0);
// Actual onboarding actions, without a LOAD_STATE or skipped unlocks.
let game=initial;
game=reducer(game,{type:'INTRO_ACK'});game=reducer(game,{type:'TUTORIAL_ACK'});game=reducer(game,{type:'INSPECT_EQUIPMENT',equipmentId:'eq-1'});game=reducer(game,{type:'ORDER_STOCK',itemId:'aco-1020',qty:240});game=reducer(game,{type:'SEARCH_CANDIDATES',channel:'recepcao'});
let hire=game.candidates.find(c=>c.role==='operador');if(!hire){game=reducer(game,{type:'SEARCH_CANDIDATES',channel:'campanha'});hire=game.candidates.find(c=>c.role==='operador');}
assert.ok(hire,'Recruitment must provide an operator');game=reducer(game,{type:'HIRE',candidateId:hire.id});
let hours=0,flows=0,receipts=0,dispatches=0;
function observeUntil(target:number){
 for(let i=0;i<240&&game.tutorialStep<target-1;i++){
   const next=reducer(game,{type:'TICK'});
   if(next.hour!==game.hour){
     const f=check(game,next);
     hours++;flows+=f.flows.length;
     receipts+=f.flows.filter(x=>x.kind==='recebimento').length;
     dispatches+=f.flows.filter(x=>x.kind==='entrega').length;
   }
   game=next;
 }
 assert.equal(game.tutorialStep,target-1);
}
observeUntil(6);
game=reducer(game,{type:'ASSIGN_OPERATOR',employeeId:game.employees[0].id,equipmentId:'eq-1'});
game=reducer(game,{type:'START_EQUIPMENT',equipmentId:'eq-1'});
assert.equal(game.paused,false);
observeUntil(9);
game=reducer(game,{type:'SET_PRICE',productId:'sup-100',price:44});
game=reducer(game,{type:'SET_AUTO_REORDER',itemId:'aco-1020',enabled:true,qty:300});
game=reducer(game,{type:'SET_AUTO_REORDER',itemId:'embalagem',enabled:true,qty:240});
game=reducer(game,{type:'REFRESH_CONTRACTS'});
const contract=game.contracts.find(c=>c.status==='aberto');
assert.ok(contract,'Contract offers must exist');
game=reducer(game,{type:'ACCEPT_CONTRACT',contractId:contract.id});
observeUntil(15);
game=reducer(game,{type:'GUIDE_REVIEW'});
game=reducer(game,{type:'TUTORIAL_ACK'});
assert.equal(game.tutorialCompleted,true);
assert.equal(game.persistenceEnabled,true);
for(let i=0;i<720;i++){
 for(const eq of game.equipment){if(eq.integrity<48&&eq.status!=='manutencao')game=reducer(game,{type:'MAINTAIN_EQUIPMENT',equipmentId:eq.id});}
 const next=tick(game),frame=check(game,next);hours++;flows+=frame.flows.length;receipts+=frame.flows.filter(f=>f.kind==='recebimento').length;dispatches+=frame.flows.filter(f=>f.kind==='entrega').length;game=next;
}
assert.ok(game.totalProduced>0&&receipts>0&&dispatches>0,'Integration must include production, deliveries and receipts');
// Rich fixtures exercise edge conditions without claiming a played progression.
function rich():GameState{const s=createInitialState();s.cash=2e6;s.storageExpansion=50000;s.tutorialCompleted=true;s.unlocked=TUTORIAL_STEPS.flatMap(t=>t.unlocks);s.completedTech=['aproveitamento','cep'];s.stock=ITEM_MODELS.map(m=>({itemId:m.itemId,qty:1000,avgCost:m.unitCost,reorderPoint:0,autoReorder:false,autoReorderQty:0}));s.products.forEach(p=>{p.active=true;p.unlocked=true;});s.equipment=EQUIPMENT_MODELS.map((m,i)=>({...s.equipment[0],id:`test-eq-${i}`,modelId:m.modelId,operators:Array.from({length:m.operatorsRequired},(_,j)=>`op-${i}-${j}`),nightShift:true,status:'operando' as const}));s.employees=s.equipment.flatMap(e=>e.operators.map(id=>employee(id,'operador',e.id)));for(const role of ['almoxarife','manutencao','supervisor','vendedor','pesquisador']as const)s.employees.push(employee(role,role));return s;}
let richState=rich();for(let i=0;i<96;i++){const next=tick(richState);const f=check(richState,next);const expected=new Map<string,number>();for(const output of f.flows.filter(f=>f.kind==='producao')){const p=richState.products.find(p=>p.id===output.itemId)!;for(const bom of p.bom)expected.set(bom.itemId,(expected.get(bom.itemId)??0)+bom.qty*output.qty*(1-techEffects(richState).materialSaving)*(1+losses(next).scrap));}for(const [id,qty]of expected)near(qty,f.flows.filter(f=>f.kind==='material'&&f.itemId===id).reduce((n,l)=>n+l.qty,0),'BOM conservation');richState=next;}
const shortage=rich();shortage.stock.forEach(s=>s.qty=0);assert.equal(check(shortage,tick(shortage)).produced,0,'No input means no production');
const broken=rich();broken.equipment.forEach(e=>e.status='quebrado');assert.equal(check(broken,tick(broken)).produced,0,'Broken machines produce nothing');
const night=rich();night.hour=23;night.equipment.forEach(e=>e.nightShift=false);night.employees.forEach((e,i)=>assert.equal(employeePlace(night,i).working,false,'Day staff must rest at night'));assert.equal(check(night,tick(night)).runningIds.length,0);
night.equipment[0].nightShift=true;assert.equal(employeePlace(night,0).working,true);assert.equal(employeePlace(night,night.employees.length-1).working,false);
// Precision and input state remain unchanged across rendering observations.
const high=rich();high.hour=23;high.finishedGoods['sup-100']=13.5346578;const after=tick(high);check(high,after);assert.equal(observeHour(high,high).flows.length,0,'Manual state updates must not invent completed hours');
console.log(JSON.stringify({passed:true,playedHours:hours,tutorialCompleted:game.tutorialCompleted,flowBatches:flows,receivedShipments:receipts,contractDispatches:dispatches,producedUnits:game.totalProduced,fixtureHours:96,cases:['onboarding','immutable observer','daily reset','receipts','shipments','multi product','material saving','stock shortage','broken equipment','day and night shifts','fractional quantities']},null,2));
