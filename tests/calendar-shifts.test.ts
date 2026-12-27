import assert from 'node:assert/strict'
import {clockTime,eventDateText,shortDate} from '../src/game/calendar'
import {atHour,tick} from '../src/game/engine'
import {createInitialState} from '../src/game/initialState'
import {reducer} from '../src/game/reducer'
import {atLunch,dayOff,scheduled,machineHours,type Shift} from '../src/game/schedule'
import {isRunningNow} from '../src/game/selectors'
import {employeePlace} from '../src/visual/model'
import {delegateFor} from '../src/game/delegation'
import {onDuty} from '../src/game/movement'
import {worker} from './crew'
assert.equal(eventDateText('12:00 AM · 12:00 PM · 11:59 PM · PM-100'),'00:00 · 12:00 · 23:59 · PM-100')
assert.equal(clockTime(0),'00:00')
assert.equal(clockTime(12),'12:00')
assert.equal(clockTime(38,21),'14:21')
assert.equal(atHour(24*73+15),'14/mar/A1 · 15:00')
assert.equal(atHour(24*360),'01/jan/A2 · 00:00')
assert.equal(eventDateText('D1 · Entrada · D31 · 01h'),'D1 · Entrada · 01/fev/A1 · 01:00')
assert.equal(shortDate(360),'30/dez/A1')
for(const [shift,start,end] of [['comercial',8,18],['intermediario',15,25],['noturno',23,31]] as const){
 for(const hours of [1,2] as const){
  let s=createInitialState()
  s.paused=s.autoPauseImportant=false;s.tutorialCompleted=s.persistenceEnabled=true
  s.employees=[{...worker('operador'),station:s.equipment[0].id},worker('almoxarife')]
  s.equipment[0].operators=['operador'];s.equipment[0].status='operando'
  for(const {id} of s.employees){
   s=reducer(s,{type:'SET_SHIFT',employeeId:id,shift})
   s=reducer(s,{type:'SET_BREAK',employeeId:id,hours})
  }
  s=JSON.parse(JSON.stringify(s))
  const e=s.employees[0]
  assert.equal(e.shift,shift)
  assert.equal(machineHours(s,s.equipment[0],start,end),end-start-hours)
  for(let h=start-1;h<=end;h++){
   s.hour=h
   const meal=h>=start+4&&h<start+4+hours,active=h>=start&&h<end&&!meal
   assert.equal(scheduled(e,h),active)
   assert.equal(atLunch(e,h),meal)
   assert.equal(onDuty(s,e),active)
   assert.equal(isRunningNow(s,s.equipment[0]),active)
   assert.equal(!!delegateFor(s,'compras'),active)
   assert.equal(employeePlace(s,0).working,active||meal)
   if(meal)assert.equal(employeePlace(s,0).task,'Intervalo no RH')
  }
  e.daysOff=[0]
  for(let h=start;h<end;h++)assert(dayOff(e,h))
  e.daysOff=[1]
  for(let h=start;h<end;h++)assert(!dayOff(e,h))
  e.daysOff=[]
  s.hour=start-1
  for(let h=start;h<=end;h++)s=tick(s)
  assert.equal(s.closing?.cycles.salario.cost,24*(end-start-hours),shift)
  assert.equal(s.equipment[0].hoursRun,end-start-hours,shift)
 }
}
console.log('PASS calendar, 24h, three shifts, breaks, midnight, weekly leave, payroll and machines')
