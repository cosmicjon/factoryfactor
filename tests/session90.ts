import assert from 'node:assert/strict';
import {createSession,DEFAULT_SETTINGS} from '../src/visual/session-model';
import {reducer,type GameAction} from '../src/game/reducer';
import {incomingQty} from '../src/game/engine';
import {makeRng} from '../src/game/rng';
import {proposalFit} from '../src/game/contracts';
Math.random=makeRng(20261220);
let s=createSession('new',DEFAULT_SETTINGS);
const actions:Record<string,number>={};
function play(a:GameAction){
  s=reducer(s,a);
  actions[a.type]=(actions[a.type]??0)+1;
}
const rows=[];
play({type:'SET_AUTO_PAUSE',enabled:false});
if(s.paused)play({type:'TOGGLE_PAUSE'});
for(let i=0;i<2160;i++){
  if(!s.employees.some(e=>e.role==='operador')){
    play({type:'SEARCH_CANDIDATES',channel:'recepcao'});
    const op=s.candidates.filter(c=>c.role==='operador'&&c.requiresReputation<=s.reputation).sort((a,b)=>b.skill-a.skill)[0];
    if(op)play({type:'HIRE',candidateId:op.id});
  }
  const eq=s.equipment[0],equipmentId=eq.id;
  const operator=s.employees.find(e=>e.role==='operador');
  if(operator&&!eq.operators.includes(operator.id))play({type:'ASSIGN_OPERATOR',employeeId:operator.id,equipmentId});
  if(eq.status==='parado'&&operator)play({type:'START_EQUIPMENT',equipmentId});
  if(eq.status==='quebrado'||(eq.integrity<67&&s.hour%24===18))play({type:'MAINTAIN_EQUIPMENT',equipmentId});
  if(i%6===0){
    for(const [itemId,min,qty] of [['aco-1020',300,220],['embalagem',170,160],['epi',2,4]] as const){
      if((s.stock.find(l=>l.itemId===itemId)?.qty??0)+incomingQty(s,itemId)<min)play({type:'ORDER_STOCK',itemId,qty});
    }
  }
  if(i%24===0&&!s.contracts.some(c=>c.status==='ativo')){
    play({type:'REFRESH_CONTRACTS'});
    const offer=s.contracts.filter(c=>c.status==='aberto'&&c.productId==='sup-100'&&!proposalFit(s,c).impossible).sort((a,b)=>a.unitsPerDelivery-b.unitsPerDelivery)[0];
    if(offer)play({type:'ACCEPT_CONTRACT',contractId:offer.id});
  }
  if(s.paused)play({type:'TOGGLE_PAUSE'});
  play({type:'TICK'});
  assert(s.cash>=-20000);
  if((i+1)%24===0)rows.push({days:(i+1)/24,cash:+s.cash.toFixed(2),produced:s.totalProduced,received:s.deliveryRecord.onTime,completed:s.contractsCompleted,shortageHours:s.shortageHours??0});
}
console.log(JSON.stringify({actions,rows},null,2));
assert.equal(s.hour,2168);
assert(s.totalProduced>0);
