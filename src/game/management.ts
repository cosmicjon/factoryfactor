import type {GameAction} from './reducer'
import type {Equipment,GameState} from './types'
import {equipmentModel} from './content'
import {availableCash,isUnlocked} from './selectors'
import {isDelegated} from './delegation'

export const styles = ['estrategico','preventivo','reativo','centralizador','delegador','humanista','produtivista','financeiro','expansionista','conservador','inovador','comercial','oportunista','negligente'] as const
export type Style = typeof styles[number]
type Evidence = {day:number; signals:Partial<Record<Style,number>>; decisions:number; good:number; bad:number}
type Watch = {kind:'wear'|'contract'|'order';id:string;hour:number;run:number}
export type Management = {days:Evidence[]; pending:Watch[]}
const dayOf=(s:GameState)=>Math.floor(s.hour/24)
function memory(s:GameState){
 const m=s.management??={days:[],pending:[]}
 const day=dayOf(s)
 while(m.days.length && day-m.days[0].day>=90)m.days.shift()
 return m
}
function record(s:GameState,signals:Style[],outcome=0){
 const m=memory(s), day=dayOf(s)
 let row=m.days[m.days.length-1]
 if(!row||row.day!==day){
   row={day,signals:{},decisions:0,good:0,bad:0}
   m.days.push(row)
 }
 // Cap each dimension per day so repeated slider changes cannot dominate.
 let changed=false
 for(const key of signals){
   const count=row.signals[key]??0
   if(count<2){row.signals[key]=count+1;changed=true}
 }
 if(changed)row.decisions++
 if(outcome>0)row.good++
 if(outcome<0)row.bad++
}
function watch(s:GameState,kind:Watch['kind'],id:string,run=0){
 const m=memory(s)
 if(!m.pending.some(w=>w.kind===kind&&w.id===id)){
   if(m.pending.length>=128)m.pending.shift()
   m.pending.push({kind,id,hour:s.hour,run})
 }
}
function actionable(s:GameState,e:Equipment){
 const oil=s.stock.some(i=>i.itemId==='lubrificante'&&i.qty>=2)
 return e.status==='operando' && e.integrity<30 && !s.delegation?.manutencao &&
   isUnlocked(s,'manutencao') && availableCash(s)>=equipmentModel(e.modelId).maintenanceCost*(oil?1:1.35)
}

// Called on accepted actions only, after the actual change, outside the tutorial.
export function observeDecision(before:GameState,s:GameState,a:GameAction){
 if(!before.tutorialCompleted)return
 const add=(...keys:Style[])=>record(s,keys)
 switch(a.type){
  case 'INSPECT_EQUIPMENT':{
   const e=s.equipment.find(x=>x.id===a.equipmentId)
   if(e&&actionable(s,e))watch(s,'wear',e.id,e.hoursRun)
   break
  }
  case 'MAINTAIN_EQUIPMENT':{
   const e=before.equipment.find(x=>x.id===a.equipmentId)
   if(e&&e.integrity<100)add(e.status==='quebrado'?'reativo':'preventivo')
   break
  }
  case 'SET_EQUIPMENT_SPEED':{
   const e=before.equipment.find(x=>x.id===a.equipmentId)
   const next=s.equipment.find(x=>x.id===a.equipmentId)
   if(e&&next&&e.speed!==next.speed){
    if(next.speed>e.speed)add('produtivista')
    else if(e.integrity<30){
     add('preventivo')
     if(s.management)s.management.pending=s.management.pending.filter(w=>w.kind!=='wear'||w.id!==e.id)
    }
   }
   break
  }
  case 'CREATE_MANUFACTURING_ORDER':{
   const order=s.workforce?.orders.find(o=>!before.workforce?.orders.some(b=>b.id===o.id))
   if(order){watch(s,'order',order.id);add('estrategico','produtivista')}
   break
  }
  case 'DECIDE_OVERTIME':if(a.approve)add('produtivista');break
  case 'SET_KANBAN':if(JSON.stringify(before.kanban)!==JSON.stringify(s.kanban))add('estrategico');break
  case 'ORDER_STOCK':{
   const line=before.stock.find(x=>x.itemId===a.itemId)
   if(line&&line.qty>0)add('preventivo')
   else if(line&&line.reorderPoint>0&&before.totalProduced>0)add('reativo')
   break
  }
  case 'SET_AUTO_REORDER':{
   const prior=before.stock.find(x=>x.itemId===a.itemId)
   if(!!prior?.autoReorder!==a.enabled)add(a.enabled?'delegador':'centralizador')
   break
  }
  case 'SET_REORDER_POINT':{
   const prior=before.stock.find(x=>x.itemId===a.itemId)
   if(a.value>(prior?.reorderPoint??0))add('preventivo')
   break
  }
  case 'SET_DELEGATION':
   if(!!before.delegation?.[a.area]!==a.enabled){
    if(a.enabled&&isDelegated(s,a.area))add('delegador')
    if(!a.enabled&&isDelegated(before,a.area))add('centralizador')
   }
   break
  case 'SET_AREA_LEAD':if(a.employeeId&&before.areaLeads?.[a.area]!==a.employeeId)add('delegador');break
  case 'TRAIN':case 'PROMOTE_EMPLOYEE':add('humanista','estrategico');break
  case 'TOGGLE_DAY_OFF':{
   const e=s.employees.find(x=>x.id===a.employeeId)
   if(e?.daysOff?.includes(a.weekday))add('humanista')
   break
  }
  case 'SET_WAGE':{
   const prev=before.employees.find(x=>x.id===a.employeeId)
   const next=s.employees.find(x=>x.id===a.employeeId)
   if(prev&&next&&next.wage>prev.wage)add('humanista',prev.retention?.request?'reativo':'preventivo')
   break
  }
  case 'SET_CASH_RESERVE':
   if(before.autoReorderCashFloor!==s.autoReorderCashFloor){
    if(a.value>(before.autoReorderCashFloor??5000))add('financeiro','conservador')
    else add('financeiro')
   }
   break
  case 'SETTLE_LOAN':add('conservador','financeiro');break
  case 'TAKE_LOAN':case 'ACCEPT_INVESTOR':add('financeiro');break
  case 'SET_PRICE':{
   const from=before.products.find(p=>p.id===a.productId), to=s.products.find(p=>p.id===a.productId)
   if(from&&to&&from.price!==to.price)add('comercial')
   break
  }
  case 'SET_STRATEGY':if(JSON.stringify(before.strategy)!==JSON.stringify(s.strategy))add('comercial');break
  case 'ACCEPT_CONTRACT':{
   const c=s.contracts.find(x=>x.id===a.contractId&&x.status==='ativo')
   if(c){
    watch(s,'contract',c.id,c.deliveriesDone)
    add('comercial',c.kind==='avulso'?'oportunista':c.kind==='recorrente'?'conservador':'estrategico')
   }
   break
  }
  case 'START_CAMPAIGN':add('comercial');break
  case 'ENTER_MARKET':add('expansionista','comercial');break
  case 'BUY_EQUIPMENT':case 'BUY_PROPERTY':case 'RENT_PROPERTY':case 'FINANCE_PROPERTY':
  case 'EXPAND_STORAGE':case 'BUY_VEHICLE':add('expansionista');break
  case 'BUILD_LAB':case 'START_PRODUCT_PROJECT':case 'START_RESEARCH':add('inovador');break
  case 'START_INITIATIVE':add('estrategico');break
 }
}

// Resolve once. Expiry, removal and cancellation are not failures.
export function observeHour(before:GameState,s:GameState){
 if(!before.tutorialCompleted||s.hour<=before.hour||!s.management)return
 const m=memory(s)
 m.pending=m.pending.filter(w=>{
  if(s.hour-w.hour>90*24)return false
  if(w.kind==='contract'){
   const c=s.contracts.find(x=>x.id===w.id)
   if(!c)return false
   if(c.status==='rompido'||c.lateDays>0){record(s,[],-1);return false}
   if(c.deliveriesDone>w.run||c.status==='concluido'){record(s,[],1);return false}
   return c.status==='ativo'
  }
  if(w.kind==='order'){
   const o=s.workforce?.orders.find(x=>x.id===w.id)
   if(o?.status==='concluida')record(s,[],1)
   return o?.status==='aberta'
  }
  const prev=before.equipment.find(e=>e.id===w.id),e=s.equipment.find(x=>x.id===w.id)
  if(!prev||!e||!actionable(before,prev)||s.hour-w.hour>24)return false
  // Only an inspected risk followed by continued use and an actual breakdown.
  if(e.status==='quebrado'&&prev.hoursRun-w.run>=3)record(s,['negligente'],-1)
  return actionable(s,e)
 })
}

export function profile(s:GameState,period:7|30|90){
 const rows=(s.management?.days??[]).filter(d=>dayOf(s)-d.day<period&&d.day<=dayOf(s))
 const totals=styles.map(k=>rows.reduce((n,r)=>n+(r.signals[k]??0),0))
 const decisions=rows.reduce((n,r)=>n+r.decisions,0)
 const good=rows.reduce((n,r)=>n+r.good,0),bad=rows.reduce((n,r)=>n+r.bad,0)
 const peak=Math.max(1,...totals)
 const values=totals.map(n=>Math.round(100*n/Math.max(4,peak)))
 const leaders=styles.filter((_,i)=>decisions>=3&&totals[i]===peak&&peak>=2)
 return {values,leaders,good,bad,decisions}
}
