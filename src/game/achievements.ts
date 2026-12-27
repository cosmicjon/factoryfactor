import type { DailySnapshot, GameState } from './types'
import { clockTime, shortDate } from './calendar'
import { totalDebt } from './finance'

export const rules = 'factoryfactor.standard.v2'
export const catalog = [
  ['first-output','Primeira peça','Produza uma peça',1],
  ['first-sale','Primeira saída','Venda ou despache uma peça',1],
  ['contract','Compromisso cumprido','Conclua um contrato inteiro',1],
  ['expansion','Além do galpão','Mantenha duas unidades em operação',2],
  ['month','Primeiro mês','Complete 30 fechamentos consecutivos',30],
  ['volume','Escala industrial','Produza 1.000 peças no total',1000],
  ['record','Linha em ritmo','Feche um dia com 100 peças produzidas',100],
  ['week','Semana rentável','Feche sete dias seguidos com resultado positivo',7],
  ['trust','Parceiro de confiança','Alcance 80 de reputação',80],
  ['portfolio','Carteira sólida','Conclua dez contratos',10],
  ['quality','Padrão de excelência','Feche um dia com 90 de qualidade e 50 peças ou mais',90],
  ['quarter','Operação consolidada','Complete 90 fechamentos consecutivos',90],
] as const
export type AwardId=typeof catalog[number][0]
export const milestones=5
export type Award={id:AwardId;hour:number|null;value:number}
type Close=DailySnapshot & {contracts?:number;reputation?:number;debt?:number;units?:number;employees?:number}
export type Career={
  rules?:string;runId:string;origin:'standard'|'legacy'|'tutorial';trackingFrom:number
  days:Close[]; awards:Award[]; streak:number; consecutive:number; bestOutput:number; bestQuality:number; sold:number
}
export function values(s:GameState,c:Career):Record<AwardId,number>{
 return {'first-output':s.totalProduced,'first-sale':c.sold+s.today.sold,contract:s.contractsCompleted,
   expansion:s.properties.length,month:c.consecutive,volume:s.totalProduced,record:c.bestOutput,
   week:c.streak,trust:s.reputation,portfolio:s.contractsCompleted,quality:c.bestQuality,quarter:c.consecutive}
}
function unlock(s:GameState,c:Career,hour:number|null){
 const current=values(s,c)
 const fresh: string[]=[]
 for(const [id,name,,target] of catalog){
   if(current[id]<target||!Number.isFinite(current[id])||c.awards.some(a=>a.id===id))continue
   c.awards.push({id,hour,value:current[id]})
   fresh.push(name)
 }
 return fresh
}
function append(c:Career,row:Close){
 const prev=c.days[c.days.length-1]
 if(prev&&row.day<=prev.day)return
 const adjacent=prev?.day===row.day-1
 c.consecutive=adjacent?c.consecutive+1:1
 c.streak=cents(row.revenue)>cents(row.expenses)?(adjacent?c.streak+1:1):0
 c.bestOutput=Math.max(c.bestOutput,row.produced)
 if(row.produced>=50)c.bestQuality=Math.max(c.bestQuality,row.quality)
 c.sold+=row.sold
 c.days.push({...row})
}
export function initCareer(s:GameState,origin:Career['origin']='legacy'){
 if(s.career)return s.career
 const c:Career={rules,runId:globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),
   origin,trackingFrom:s.hour,days:[],awards:[],streak:0,consecutive:0,bestOutput:0,bestQuality:0,sold:0}
 for(const row of s.history){
   append(c,row)
   // Preserve achievements evidenced by retained daily records, even if the streak ended.
   if(c.streak===7&&!c.awards.some(a=>a.id==='week'))c.awards.push({id:'week',hour:null,value:7})
 }
 unlock(s,c,null)
 s.career=c
 return c
}
export function recordCareer(s:GameState,notify:(s:GameState,message:string,tone:'sucesso')=>void){
 if(!s.persistenceEnabled)return
 const c=s.career??initCareer(s,'tutorial')
 const last=s.history[s.history.length-1]
 if(last&&last.day>(c.days[c.days.length-1]?.day??0)){
   append(c,{...last,contracts:s.contractsCompleted,reputation:s.reputation,debt:totalDebt(s),
     units:s.properties.length,employees:s.employees.length})
 }
 const fresh=unlock(s,c,s.hour)
 if(fresh.length)notify(s,'Conquista · '+fresh.join(' · '),'sucesso')
}

export const cents=(n:number)=>Math.round(n*100)
export const stamp=(hour:number)=>shortDate(1+Math.floor(hour/24))+' · '+clockTime(hour)
export function report(s:GameState,playerId:string,status:'active'|'retired'|'bankrupt'){
 const c=s.career!
 let net=0,produced=0,sold=0
 const checkpoints:{days:number;netCents:number;produced:number;sold:number;cashCents:number;contracts:number|null;awards:number}[]=[]
 const daily=c.days.map(d=>{
   const revenueCents=cents(d.revenue),expensesCents=cents(d.expenses),cashCents=cents(d.cash)
   const netCents=revenueCents-expensesCents
   net+=netCents;produced+=d.produced;sold+=d.sold
   if(c.origin==='standard'&&d.day<=c.consecutive&&[30,60,90,180,360].includes(d.day))
     checkpoints.push({days:d.day,netCents:net,produced,sold,cashCents,contracts:d.contracts??null,
       awards:c.awards.filter(a=>a.hour!==null&&a.hour<=d.day*24).length})
   return {date:shortDate(d.day),closedAtHour:d.day*24,produced:d.produced,sold:d.sold,revenueCents,expensesCents,netCents,cashCents,
     debtCents:d.debt==null?null:cents(d.debt),quality:d.quality,morale:d.morale,reputation:d.reputation??null,
     contracts:d.contracts??null,units:d.units??null,employees:d.employees??null}
 })
 return {schema:'factoryfactor.results.v1',rules:c.rules??'factoryfactor.standard.v1',playerId,runId:c.runId,origin:c.origin,status,
   verification:'local-unverified',rated:false,currency:'BRL',calendar:{daysPerMonth:30,monthsPerYear:12},
   trackingFrom:c.trackingFrom,asOfHour:s.hour,asOf:stamp(s.hour),
   totals:{closedDays:daily.length,netCents:net,produced,sold},
   current:{cashCents:cents(s.cash),debtCents:cents(totalDebt(s)),totalProduced:s.totalProduced,contracts:s.contractsCompleted,
     reputation:s.reputation,units:s.properties.length,employees:s.employees.length,
     openDay:{produced:s.today.produced,sold:s.today.sold,revenueCents:cents(s.today.revenue),expensesCents:cents(s.today.expenses)}},
   awards:c.awards.map(a=>({...a,date:a.hour===null?null:stamp(a.hour)})),checkpoints,daily}
}
export type Report=ReturnType<typeof report>
