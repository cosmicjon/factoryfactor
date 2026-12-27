import {provider} from '../src/game/licensing'
// Long-run sandbox fixture, independent of the free operating limit.
const free=provider.read
provider.read=()=> 'Bronze'
import assert from 'node:assert/strict'
import {createInitialState} from '../src/game/initialState'
import {adjustPay,attend,review,climateRisk,ceiling} from '../src/game/retention'
import {scheduled} from '../src/game/schedule'
import {tick} from '../src/game/engine'
import {reducer} from '../src/game/reducer'
import {worker} from './crew'
import {effective} from '../src/game/attributes'
import {book} from '../src/game/closing'
const base=()=>{
 const s=createInitialState()
 s.employees=[{...worker('operador','Ana'),wage:20,station:s.equipment[0].id}]
 s.equipment[0].operators=['Ana']
 s.equipment[0].status='operando'
 s.tutorialCompleted=s.persistenceEnabled=true
 s.paused=s.autoPauseImportant=false
 s.stock.forEach(x=>x.qty=100)
 s.cash=100000
 return s
}
const log:string[]=[]
const note=(v:string)=>log.push(v)
let s=base(),e=s.employees[0]
for(let i=0;i<30;i++){
 attend(e,i*24+9)
 s.hour=(i+1)*24
 review(s,e,note)
 if(i<29)assert(!e.retention?.request)
}
assert.match(e.retention!.request!,/folga/)
e.daysOff=[2]
s.hour+=24
review(s,e,note)
assert.equal(e.retention?.streak,0)
assert(!e.retention?.request)
s.hour=89*24
review(s,e,note)
assert(!e.retention?.request)
s.hour=90*24
review(s,e,note)
assert(e.retention?.request)
assert(!adjustPay(s,e,NaN))
assert(!adjustPay(s,e,20.001))
assert(!e.retention?.raised)
s=reducer(s,{type:'PROMOTE_EMPLOYEE',employeeId:e.id})
e=s.employees[0]
assert.equal(e.wage,22)
assert.equal(e.retention?.raised,91)
assert(!e.retention?.request)
assert.equal(reducer(s,{type:'PROMOTE_EMPLOYEE',employeeId:e.id}).employees[0].wage,22)
s.hour+=7*24
adjustPay(s,e,10000)
s=reducer(s,{type:'PROMOTE_EMPLOYEE',employeeId:e.id})
assert.equal(s.employees[0].wage,ceiling(e))
assert.equal(s.workforce?.careers.Ana.level,3)
s=base()
e=s.employees[0]
e.fatigue=90
for(let d=1;d<=3;d++){
 attend(e,d*24-8)
 s.hour=d*24
 review(s,e,note)
}
assert.equal(e.retention?.reason,'exaustão')
let missing=0,slow=0,warnings=0
for(let i=0;i<300;i++){
 const w=worker('operador','Pessoa '+i)
 s.hour=180*24
 review(s,w,note)
 if(w.retention?.absent){
   missing++
   assert(!scheduled(w,s.hour+9))
   assert(scheduled(w,s.hour+33))
 }
 if(w.retention?.delay){slow++;assert(effective(w)<w.skill)}
 if(w.retention?.notice){
   warnings++
   s.hour+=72
   assert(review(s,w,note))
 }
}
for(const count of [missing,slow,warnings])assert(count>0&&count<300)
s=base()
s.hour=7
s.employees[0].retention={absent:1,streak:0,delay:0,fatigueDays:0}
let next=tick(s)
assert.equal(next.totalProduced,s.totalProduced)
assert.equal(book(next).cycles.salario.cost,0)
s=base()
s.hour=180*24-1
s.employees[0].retention={notice:181,streak:0,delay:0,fatigueDays:0,reason:'sem reajuste'}
next=tick(JSON.parse(JSON.stringify(s)))
assert.equal(next.employees.length,0)
assert.equal(next.equipment[0].operators.length,0)
assert.equal(next.equipment[0].status,'parado')
s=base()
assert.equal(climateRisk(s),0)
s.employees[0].morale=55
assert.equal(climateRisk(s),1)
s.employees[0].morale=35
assert.equal(climateRisk(s),2)
console.log('RH', {missing,slow,warnings})
import {finishPeople} from '../src/game/people'
import {beginMoves} from '../src/game/movement'
function conversations(morale:number){
 let conflicts=0,complaints=0
 const team=base()
 for(let day=0;day<90;day++){
  team.employees=[worker('vendedor','Leo'),worker('vendedor','Bia')]
  for(const p of team.employees)p.morale=morale
  for(let h=8;h<18;h++){
   team.hour=day*24+h
   beginMoves(team)
   finishPeople(team)
   if(team.people?.lines?.some(l=>l.gesture==='argue')) conflicts++
   if(team.employees.some(e=>e.life?.memory.some(m=>m.hour===team.hour&&m.text.includes('queixa'))))complaints++
  }
 }
 return {conflicts,complaints}
}
const bad=conversations(35),regular=conversations(58),good=conversations(85)
console.log({bad,regular,good})
assert(bad.conflicts>good.conflicts && regular.conflicts>good.conflicts)
assert(bad.complaints>good.complaints && regular.complaints>good.complaints)
let errors=0
for(let d=0;d<60;d++){
 const line=base()
 line.hour=d*24+8
 line.employees[0].morale=35
 const low=tick(line)
 if(low.events.some(e=>e.message.includes('Erro de operação'))){
  errors++
  line.employees[0].morale=85
  const high=tick(line)
  assert(low.finishedQuality<high.finishedQuality)
 }
}
assert(errors>0)
console.log('PASS operational errors',errors)

provider.read=free
