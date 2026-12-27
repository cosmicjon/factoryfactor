import type {GameState,LedgerCategory,LedgerEntry} from './types'
import {shortDate} from './calendar'

export const groups={
 salario:'Folha e vendas de balcão',armazenagem:'Armazenagem',sucata:'Sobras e descartes',taxas:'Taxas e encargos',
 energia:'Conta de luz', agua:'Conta de água',frete:'Fretes e frota',aluguel:'Aluguel',manutencao:'Manutenção',marketing:'Marketing',
 recrutamento:'Recrutamento e formação',multa:'Multas',outros:'Outras despesas operacionais'
}
export type Group=keyof typeof groups
export type Period=7|15|30
export const keys=Object.keys(groups) as Group[]
export type Cycle={start:number;period:Period;next?:Period;cost:number;sales:number;count:number}
type Receipt=Cycle & {group:Group;day:number;owner:string}
export type Closing={cycles:Record<Group,Cycle>;receipts:Receipt[]}
const day=(hour:number)=>Math.floor(hour/24)+1
export function setup(first:number):Closing{
 const cycles={} as Record<Group,Cycle>
 for(const k of keys)cycles[k]={start:first,period:k==='salario'?7:k==='armazenagem'||k==='sucata'?15:30,cost:0,sales:0,count:0}
 return {cycles,receipts:[]}
}
export function book(s:GameState){
 const b=s.closing
 if(!b)return setup(day(s.hour))
 if(b.cycles.agua)return b
 return {...b,cycles:{...b.cycles,agua:setup(day(s.hour)).cycles.agua}}
}
export const due=(c:Cycle)=>c.start+c.period
export const managed=(k:Group)=>['armazenagem','sucata','taxas'].includes(k)
export function supervisor(s:GameState){
 return s.employees.filter(e=>e.role==='supervisor').sort((a,b)=>b.skill-a.skill)[0]
}
export function changePeriod(s:GameState,k:Group,n:Period){
 if(!keys.includes(k)||![7,15,30].includes(n))return false
 const c=(s.closing=book(s)).cycles[k]
 if(c.start===day(s.hour)||!c.count){c.period=n;if(!c.count)c.start=day(s.hour);delete c.next}
 else if(n===c.period)delete c.next
 else c.next=n
 return true
}
export function accrue(s:GameState,k:Group|'venda',amount:number){
 const c=(s.closing=book(s)).cycles[k==='venda'?'salario':k]
 if(k==='venda')c.sales+=amount
 else c.cost-=amount
 c.count++
}
export function closeDue(s:GameState){
 const b=s.closing=book(s)
 const closed:Receipt[]=[]
 for(const group of keys){
   const c=b.cycles[group]
   if(day(s.hour)<due(c))continue
   const owner=managed(group)?supervisor(s)?.name??'Direção':'Direção'
   if(c.count)closed.push({...c,group,day:day(s.hour),owner})
   b.cycles[group]={start:day(s.hour),period:c.next??c.period,cost:0,sales:0,count:0}
 }
 b.receipts=[...closed,...b.receipts].slice(0,120)
 return closed
}
export function scheduleOf(s:GameState){
 const {cycles}=book(s)
 const dates=new Map<number,{date:number;names:string[];income:number;expenses:number}>()
 for(const k of keys){
   const c=cycles[k],date=due(c)
   if(!c.count&&k!=='salario'&&k!=='armazenagem')continue
   const row=dates.get(date)??{date,names:[],income:0,expenses:0}
   row.names.push(groups[k]);row.income+=c.sales;row.expenses+=c.cost
   dates.set(date,row)
 }
 return [...dates.values()].sort((a,b)=>a.date-b.date)
}
export const range=(c:Cycle)=>shortDate(c.start)+' a '+shortDate(due(c)-1)
export function cashGroups(ledger:LedgerEntry[],filter:string){
 const totals=new Map<string,{category:LedgerCategory;amount:number;day:number;items:LedgerEntry[]}>()
 for(const e of ledger){
   if(e.flow==='resultado'||(filter!=='todas'&&e.category!==filter))continue
   const id=[e.day,e.category,Math.sign(e.amount)].join('/')
   const row=totals.get(id)??{day:e.day,category:e.category,amount:0,items:[]}
   row.amount+=e.amount;row.items.push(e);totals.set(id,row)
 }
 return [...totals.values()].reverse()
}
export function outlook(s:GameState){
 const dates=scheduleOf(s)
 let balance=s.cash,lowest=balance
 for(const row of dates){
   balance+=row.income-row.expenses
   lowest=Math.min(lowest,balance)
 }
 return {next:dates[0],balance,lowest,totalCosts:dates.reduce((n,r)=>n+r.expenses,0)}
}
