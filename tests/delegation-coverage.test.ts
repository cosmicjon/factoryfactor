import assert from 'node:assert/strict'
import {worker} from './crew'
import {DELEGATION_AREAS,delegateFor} from '../src/game/delegation'
import {reducer} from '../src/game/reducer'
import {tick} from '../src/game/engine'
import {MARKETS} from '../src/game/content'
import {ensure} from '../src/game/attributes'
import {createInitialState} from '../src/game/initialState'
import {beginMoves,roles,schedule,waitFor,type Job} from '../src/game/movement'
import {bottleneck} from '../src/visual/queue-markers'
import {administer} from '../src/game/administration'
const base=()=>{
 const s=createInitialState()
 s.cash=500000;s.tutorialCompleted=true;s.paused=s.autoPauseImportant=false;s.hour=8
 return s
}
for(const area of DELEGATION_AREAS){
 let s=reducer(base(),{type:'SET_DELEGATION',area:area.id,enabled:true})
 assert.equal(s.delegation[area.id],true)
 assert.equal(delegateFor(s,area.id),null)
 s.employees=[worker(area.role,'A'),worker(area.role,'B'),worker('operador','C')]
 s.employees[0].skill=15
 s=reducer(s,{type:'SET_AREA_LEAD',area:area.id,employeeId:'A'})
 s=reducer(s,{type:'SET_AREA_LEAD',area:area.id,employeeId:'C'})
 assert.equal(delegateFor(s,area.id)?.id,'A')
 s.employees[0].daysOff=[0]
 assert.equal(delegateFor(s,area.id)?.id,'B')
 s.employees[0].daysOff=[]
 ensure(s.employees[0]).training=2
 assert.equal(delegateFor(s,area.id)?.id,'B')
 ensure(s.employees[0]).training=0
 assert.equal(delegateFor(s,area.id)?.id,'A')
 s=reducer(s,{type:'CHANGE_ROLE',employeeId:'A',role:'operador'})
 assert.equal(s.areaLeads?.[area.id],undefined)
 assert.equal(delegateFor(s,area.id)?.id,'B')
 s=reducer(s,{type:'FIRE',employeeId:'B'})
 assert.equal(delegateFor(s,area.id),null)
 assert.equal(s.delegation[area.id],true)
 s=reducer(s,{type:'SET_DELEGATION',area:area.id,enabled:false})
 assert(!s.delegation[area.id])
}
for(const job of Object.keys(roles) as Job[]){
 let s=base()
 s.employees=[worker(roles[job][0],'A'),worker(roles[job][1],'B'),worker('pesquisador','C')]
 s=reducer(s,{type:'SET_MOVEMENT_LEAD',job,employeeId:'A'})
 s=reducer(s,{type:'SET_MOVEMENT_LEAD',job,employeeId:'C'})
 assert.equal(s.movementLeads?.[job],'A')
 s.employees[0].daysOff=[0]
 beginMoves(s)
 assert(schedule(s,[{job,key:'one',qty:1,label:'Carga'}]))
 assert.equal(s.movement?.done[0].employeeId,'B')
 s=reducer(s,{type:'FIRE',employeeId:'A'})
 assert(!s.movementLeads?.[job])
}
let s=reducer(base(),{type:'SET_DELEGATION',area:'rh',enabled:true})
s=reducer(s,{type:'SEARCH_CANDIDATES',role:'gestorRH',channel:'recepcao'})
s=reducer(s,{type:'HIRE',candidateId:s.candidates[0].id})
assert.equal(delegateFor(s,'rh')?.id,s.employees[0].id)
s=base()
s.employees=[worker('operador','A'),worker('operador','B'),worker('supervisor','S')]
s.delegation.escalas=true
s.employees[0].station=s.equipment[0].id
s.equipment[0].operators=['A'];s.equipment[0].status='operando'
s.employees[0].daysOff=[0]
s=tick(s)
assert.deepEqual(s.equipment[0].operators,['B'])
const lostCover=reducer(s,{type:'FIRE',employeeId:'B'})
assert.deepEqual(lostCover.equipment[0].operators,['A'])
assert.equal(lostCover.employees[0].station,lostCover.equipment[0].id)
assert.equal(lostCover.postCovers?.length,0)
s.employees[0].daysOff=[]
s=tick(s)
assert.deepEqual(s.equipment[0].operators,['A'])
assert.equal(s.employees[1].station,null)
s=base();s.hour=23;s.employees=[worker('almoxarife','A')];s.delegation.compras=true
s=tick(s)
assert.equal(s.dailyDecisions?.compras,undefined)
s.hour=31;s=tick(s)
assert.equal(s.dailyDecisions?.compras?.hour,32)
assert.equal(tick(s).dailyDecisions?.compras?.hour,32)
s=base()
s.employees=[{...worker('pesquisador','A'),skill:50},{...worker('pesquisador','B'),skill:50}]
s.laboratories=1;s.research={kind:'produto',techId:'demo',daysDone:0}
s.delegation.pesquisa=true
const run=()=>{beginMoves(s);administer(s,()=>{},()=>{})}
run()
assert(!s.administration?.work[0].done)
s=reducer(s,{type:'FIRE',employeeId:'A'})
s.hour++;run()
assert(s.administration?.work[0].done)
assert.equal(s.administration?.work[0].employee,'B')
const points=s.researchPoints
s.hour++;run();assert.equal(s.researchPoints,points)
s=base();s.employees=[worker('supervisor'),worker('vendedor')]
s.activeMarkets=[{marketId:MARKETS[0].marketId,enteredDay:1,unitsSold:0}]
s.delegation.financeiro=s.delegation.exterior=true
run();assert.equal(s.administration?.work.filter(t=>t.done).length,2)
for(const [area,job] of ['material','recebimento','reserva','venda'].entries()){
 waitFor(s,{job:job as Job,key:job,label:job,qty:1},'Equipe ocupada')
 assert.equal(bottleneck(s,area as 0|1|2|3)?.short,'Equipe ocupada')
}
console.log('PASS',DELEGATION_AREAS.length,'areas, 7 physical jobs, hiring, temporary cover, role changes, dismissal, handover, daily cycle and 4 queue markers')
import {inbox} from '../src/game/inbox'
import {createSession,DEFAULT_SETTINGS} from '../src/visual/session-model'
s=createSession('new',DEFAULT_SETTINGS)
s.delegation.marketing=s.delegation.exterior=true
assert.equal(inbox(s).filter(i=>i.focus==='vendedor').length,1)
s.employees=[worker('vendedor','A')]
assert(!inbox(s).some(i=>i.focus==='vendedor'))
s=base();s.hour=23;s.employees=[worker('almoxarife','A'),worker('almoxarife','B')]
s.areaLeads={compras:'A'};s.movementLeads={recebimento:'A'};s.delegation.compras=true
s.employees[0].retention={notice:2,reason:'sem folga',streak:31,worked:1,delay:0,fatigueDays:0}
s=tick(s)
assert(!s.employees.some(e=>e.id==='A'))
assert(!s.movementLeads?.recebimento&&!s.areaLeads?.compras)
assert.equal(delegateFor(s,'compras'),null);s.hour+=8
assert.equal(delegateFor(s,'compras')?.id,'B')
