import assert from 'node:assert/strict'
import {createInitialState} from '../src/game/initialState'
import {reducer} from '../src/game/reducer'
import {profile,observeHour,styles} from '../src/game/management'
import {performance} from '../src/game/ceo'
import {play,protocol,startRanked} from '../src/game/ranked'
import type {GameState} from '../src/game/types'

const fresh=()=>({...createInitialState(),tutorialCompleted:true})
const reserve={type:'SET_CASH_RESERVE',value:6000} as const
const initial=fresh()
assert.equal(styles.length,14)
assert.equal(reducer(createInitialState(),reserve).management,undefined)
assert.equal(reducer(initial,{...reserve,value:-1}).management,undefined)
assert.equal(reducer(initial,{...reserve,value:5000}).management,undefined)
let s=reducer(initial,reserve)
assert.equal(initial.management,undefined)
assert.equal(profile(s,7).decisions,1)
assert.deepEqual(profile(s,7).leaders,[])
s=reducer(s,{type:'SET_AUTO_REORDER',itemId:'aco-1020',enabled:true})
s=reducer(s,{type:'SET_AUTO_REORDER',itemId:'embalagem',enabled:true})
assert.deepEqual(profile(s,7).leaders,['delegador'])
assert.deepEqual(profile(JSON.parse(JSON.stringify(s)),7),profile(s,7))
for(let i=0;i<20;i++)s=reducer(s,{...reserve,value:6500+i})
assert.equal(profile(s,7).decisions,4)
s.hour+=24*7
assert.equal(profile(s,7).decisions,0)
assert.equal(profile(s,30).decisions,4)
s.hour+=24*23
assert.equal(profile(s,30).decisions,0)
assert.equal(profile(s,90).decisions,4)
s.hour+=24*60
assert.equal(profile(s,90).decisions,0)

function breakdown(cash:number,delegated:boolean,hours:number,inspected=true){
 let old=fresh()
 old.cash=cash
 old.delegation.manutencao=delegated
 old.unlocked.push('manutencao')
 Object.assign(old.equipment[0],{status:'operando',integrity:16})
 if(inspected)old=reducer(old,{type:'INSPECT_EQUIPMENT',equipmentId:'eq-1'})
 for(let i=0;i<=hours;i++){
  const next=structuredClone(old)
  next.hour++
  next.equipment[0].hoursRun++
  if(i===hours)next.equipment[0].status='quebrado'
  observeHour(old,next)
  old=next
 }
 return profile(old,7)
}
assert.equal(breakdown(0,false,5).bad,0)
assert.equal(breakdown(50000,true,5).bad,0)
assert.equal(breakdown(50000,false,2).bad,0)
assert.equal(breakdown(50000,false,5,false).bad,0)
assert.equal(breakdown(50000,false,3).bad,1)
const closed=fresh()
closed.management={days:[],pending:[{kind:'order',id:'o',hour:8,run:0}]}
closed.workforce!.orders.push({id:'o',status:'concluida',productId:'sup-100',quantity:2,produced:2,createdHour:8})
closed.hour++
observeHour(initial,closed)
observeHour(initial,closed)
assert.equal(profile(closed,7).good,1)
const ticket={id:'test',owner:'u',protocol,seed:123}
function replay():GameState{
 const run=startRanked(ticket)
 const updated=play(run,reserve)
 assert.deepEqual(performance(updated.career),performance(run.career))
 assert.equal(profile(updated,7).decisions,1)
 return updated
}
assert.deepEqual(replay().management,replay().management)
console.log('PASS management profile, periods, omissions, replay and local score isolation')
