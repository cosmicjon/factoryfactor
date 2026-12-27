import assert from 'node:assert/strict'
import {createInitialState} from '../src/game/initialState'
import {activity,beginMoves,schedule,finishMoves,onDuty} from '../src/game/movement'
import {preparePeople,finishPeople} from '../src/game/people'
import type {Employee} from '../src/game/types'

const operator:Employee={id:'op',name:'Jorge Nakamura',skill:46,wage:18.18,hiredDay:1,role:'operador',station:'eq-1',morale:75,fatigue:0,lowMoraleDays:0}
const lot={key:'batch',label:'Lote',qty:5}
function simulate(help:boolean){
 const s=createInitialState()
 s.employees=[{...operator}]
 if(help)s.employees.push({...operator,id:'alm',name:'Marta Siqueira',role:'almoxarife',station:null,skill:44})
 const e=s.employees[0]
 let pauses=0,blocked=0
 for(let i=0;i<24*30;i++){
   s.hour=i+8
   preparePeople(s);beginMoves(s)
   if(onDuty(s,e)&&!e.life?.training){
     if(e.life?.pause)pauses++
     else {
       assert.ok(schedule(s,[{...lot,job:'material'},{...lot,job:'producao'}],'eq-1',{op:30}))
       if(!schedule(s,[{...lot,job:'venda'},{...lot,job:'expedicao_balcao'}]))blocked++
     }
     for(const person of s.employees){
       const handling=activity(s.movement!).filter(t=>t.employeeId===person.id).reduce((n,t)=>n+t.minutes,0)
       assert.ok(handling+(s.movement!.operation?.[person.id]??0)<=60)
     }
   }
   finishMoves(s);finishPeople(s)
 }
 return {pauses,blocked}
}
const solo=simulate(false),team=simulate(true)
assert.ok(solo.pauses>0&&solo.blocked>0)
assert.deepEqual(team,{pauses:0,blocked:0})
const state=createInitialState()
state.employees=[operator];beginMoves(state)
assert.equal(schedule(state,[{...lot,job:'material'}],'eq-1',{op:59}),false)
assert.equal(state.movement!.operation,undefined)
assert.equal(activity(state.movement!).length,0)
console.log({solo,team})
