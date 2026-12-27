import {shortDate} from './calendar'
import {shiftDay} from './schedule'
import type {Employee,GameState} from './types'
import {remember,seed} from './attributes'
import {roleModel} from './content'
import {DAYS_PER_MONTH as month} from './calendar'

export interface Retention {
  streak:number
  worked?:number
  peak?:number
  raised?:number
  fatigueDays:number
  absent?:number
  previousAbsence?:number
  delay:number
  request?:string
  extraFrom?:number
  reliefUntil?:number
  lastReview?:number
  notice?:number
  reason?:string
}
const today=(s:GameState)=>Math.floor(s.hour/24)+1
const record=(e:Employee):Retention=>e.retention??={streak:0,fatigueDays:0,delay:0}
export const ceiling=(e:Employee)=>roleModel(e.role).baseWage*3
export const promotedPay=(e:Employee)=>Math.max(e.wage,Math.min(ceiling(e),Math.round(e.wage*110)/100))
export function adjustPay(s:GameState,e:Employee,amount:number) {
  if(!Number.isFinite(amount))return false
  const base=roleModel(e.role).baseWage
  const wage=Math.round(Math.max(base*.6,Math.min(Math.max(e.wage,base*3),amount))*100)/100
  if(wage===e.wage)return false
  const r=record(e)
  if(wage>e.wage){
    r.raised=today(s)
    if(r.streak<month && r.fatigueDays<3)clearConcern(r)
    remember(e,s.hour,'Recebi um aumento!')
  } else {
    e.morale=Math.max(0,e.morale-5)
    remember(e,s.hour,'Meu salário foi reduzido.')
  }
  e.wage=wage
  return true
}
function clearConcern(r:Retention){
  delete r.request
  delete r.extraFrom
  delete r.notice
  delete r.reason
  delete r.lastReview
  r.delay=0
}
export function attend(e:Employee,hour:number){
  const r=record(e)
  r.worked=shiftDay(e,hour)
  r.peak=Math.max(r.peak??0,e.fatigue,e.life?.mental??0)
}
export function climateRisk(s:GameState){
  const mean=s.employees.reduce((sum,e)=>sum+e.morale,0)/Math.max(1,s.employees.length)
  return !s.employees.length||mean>=65?0:mean<45?2:1
}
// Rolls are stable when a save is reloaded. Each consequence has its own draw.
const roll=(e:Employee,day:number,key:string)=>(Math.imul(seed(key+'|'+day+'|'+e.name+'|'+e.id),2654435761)>>>0)%100
export function review(s:GameState,e:Employee,notify:(message:string)=>void){
  const day=today(s),r=record(e),off=e.daysOff?.length??0
  const worked=r.worked===day-1
  r.streak=worked?r.streak+1:0
  r.fatigueDays=worked && (r.peak??0)>=85?r.fatigueDays+1:0
  r.peak=0
  const missed=r.absent===day-1
  if(r.absent===undefined)delete r.previousAbsence;else r.previousAbsence=r.absent
  delete r.absent
  if(!worked && !missed && r.extraFrom!==undefined && off>r.extraFrom){
    r.reliefUntil=day+month
    clearConcern(r)
  }
  const age=day-(r.raised??e.hiredDay)
  const overworked=r.streak>=month, tired=r.fatigueDays>=3
  const stale=age>=3*month && e.wage<ceiling(e) && day>=(r.reliefUntil??0)
  if(!overworked&&!tired&&!stale){clearConcern(r);return false}
  const severity=Math.min(5,Number(overworked)+Number(tired)*2+(stale?Math.floor(age/(3*month)):0))
  const reason=overworked?'sem folga':tired?'exaustão':'sem reajuste'
  if(r.reason && r.reason!==reason)clearConcern(r)
  if(r.reason!==reason || day-(r.lastReview??0)>=14 || (stale&&age%(3*month)===0)){
    r.reason=reason
    r.lastReview=day
    r.extraFrom??=off
    r.request=overworked||tired?'Preciso de uma folga.':roll(e,day,'pedido')<50?'Peço um aumento.':'Preciso de mais um dia de folga por semana.'
    if(overworked&&e.wage<ceiling(e)&&roll(e,day,'duplo')<40)r.request+=' Também quero um aumento.'
    notify(e.name+' · '+reason+' — '+r.request)
    remember(e,s.hour,r.request)
    e.morale=Math.max(0,e.morale-3*severity)
  }
  if(r.notice && day>=r.notice)return true
  const risk=(overworked?4:0)+(tired?3:0)+(stale&&age>=6*month?severity:0)
  if(!r.notice && roll(e,day,'saida')<risk){
    r.notice=day+3
    notify(e.name+' pretende sair em '+shortDate(r.notice)+' por '+reason+'. Revise a escala e o salário.')
  }
  r.delay=roll(e,day,'ritmo')<30+10*severity?Math.min(.45,.1*severity):0
  if((stale||tired)&&!e.daysOff?.includes((day-1)%7)&&roll(e,day,'falta')<severity*3){
    r.absent=day
    notify(e.name+' faltou ao trabalho · '+reason+'.')
    remember(e,s.hour,'Falta ao trabalho')
  }
  return false
}
