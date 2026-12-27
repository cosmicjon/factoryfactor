import type {GameState} from '../game/types'
import type {Flow} from './model'
import {queue} from '../game/pickups'
import {DOCKS} from './dock-layout'

export type Bay=1|2|3
export const bays=[1,2,3] as const
export const spaces=6
export function stall(i:number){
 const slot=i%spaces
 return {x:29+5.45*Math.floor(slot/2),shift:slot%2?3.8:-3.8}
}
type Entry={flow:Flow,delay:number,duration:number,partial:boolean}
export type Visit={arrival?:number;ticket?:number;parked?:boolean;bay:Bay,key:string,qty:number,start:number,stop:number,end:number,held:boolean,resume:boolean}
export function visits(s:GameState,replay:Entry[]){
 const rows:Visit[]=[]
 const m=s.movement
 for(const {flow:f,delay,duration,partial} of replay){
   const bay=f.kind==='recebimento'?1:f.kind==='entrega'?2:f.kind==='expedicao_balcao'||(f.kind==='venda'&&f.stage==='saida')?3:0
   if(!bay)continue
   const key=f.pickupTicket?String(f.pickupTicket):f.taskKey??f.contractId??f.itemId
   const last=rows.filter(v=>v.bay===bay).slice(-1)[0]
   const stop=delay+duration*(bay===1 ? .88 : bay===2 ? .83 : .95)
   const end=delay+duration
   if(last?.key===key){
     last.qty+=f.qty;last.stop=stop;last.end=end
     continue
   }
   const resume=[...m?.done??[],...m?.partial??[]].some(t=>t.key===key&&t.continuing)
   const start=last?Math.max(last.end,delay-.07):0
   rows.push({bay,key,ticket:f.pickupTicket,arrival:f.pickupTicket?s.collected?.find(q=>q.ticket===f.pickupTicket)?.arrival:undefined,qty:f.qty,start,stop,end,held:partial,resume})
 }
 const waiting=[...m?.waiting??[]].sort((a,b)=>{
   const held=(t:typeof a)=>Number(!!m?.progress?.[t.job+':'+t.key])
   return held(b)-held(a)||a.since-b.since
 })
 for(const t of waiting){
   const bay=t.job==='recebimento'?1:t.job==='entrega'?2:0
   if(!bay||rows.some(r=>r.bay===bay&&r.key===t.key&&r.held))continue
   const held=!!m?.progress?.[t.job+':'+t.key]
   const resume=held&&!m?.partial?.some(p=>p.job===t.job&&p.key===t.key)
   const prev=rows.filter(v=>v.bay===bay).slice(-1)[0]
   rows.push({bay,key:t.key,qty:t.qty,start:held?prev?.end??0:Infinity,stop:Infinity,end:Infinity,held,resume})
 }
 for(const q of queue(s)){
   if(q.arrival>s.hour*60)continue
   rows.push({bay:3,key:String(q.ticket),ticket:q.ticket,arrival:q.arrival,qty:q.qty,start:Infinity,stop:Infinity,end:Infinity,held:false,resume:false})
 }
 for(const row of rows)row.parked=row.arrival!==undefined&&row.arrival<s.hour*60
 return rows
}
const smooth=(x:number)=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u)}
export function pose(v:Visit,p:number,index:number,line:Visit[]){
 const side=v.bay===1?-1:1,z=DOCKS[v.bay].point[1]

 const direct=line[0].start===0&&!line[0].parked
 const slot=index-Number(direct)
 const spot=stall(Math.max(0,slot))
 const released=line[index-spaces]
 const enter=slot<spaces?0:Math.min(released.start+.07,released.end)
 if(p<v.start){
   const t=smooth((p-enter)/Math.max(.001,Math.min(.07,v.start-enter)))
   const a=v.parked&&slot<spaces?1:.74+.26*t
   return {visible:p>=enter,x:side*spot.x,z:z+spot.shift*a,yaw:side*Math.PI/2,stage:'Espera'}
 }
 const depart=!v.held&&p>=v.stop
 const u=v.resume?1:smooth((p-v.start)/Math.min(.09,(v.stop-v.start)*.36))
 const out=depart?smooth((p-v.stop)/(v.end-v.stop)):0
 const parked=slot>=0
 const shift=parked?spot.shift:0
 const x=parked?spot.x-(spot.x-28.2)*smooth((u-.38)/.62):46.85-18.65*u
 return {visible:v.held||p<v.end,x:side*(x+18.65*out),z:z+shift*(1-smooth(u/.48)),
   yaw:side*(Math.PI/2+Math.sign(shift)*.65*Math.sin(2*Math.PI*u)),
   stage:depart?'Saída':u<1?'Manobra':v.held&&(!Number.isFinite(v.stop)&&v.resume||p>=v.end)?'Pausa':v.bay===1?'Descarga':v.bay===2?'Carga':'Coleta'}
}

// Gate animation uses the same normalized replay time as the vehicles.
export function gateOpening(v:Visit,p:number){
 const arrival=Number.isFinite(v.start)&&!v.resume&&!v.parked?
   Math.min((p-v.start+.05)/.04,(v.start+.1-p)/.04):0
 const exit=v.held?0:Math.min((p-v.stop+.07)/.04,(v.end+.05-p)/.04)
 return Math.min(1,Math.max(0,arrival,exit))
}

// The gate manoeuvre ends before the through lane. Project both ends of
// each hourly segment into the same queue so interpolation preserves gaps.
export function roadQueue<T extends {id:string,start:number,end:number}>(rows:T[],direction:number){
 const sorted=[...rows].sort((a,b)=>direction*(b.start-a.start||b.end-a.end)||a.id.localeCompare(b.id))
 for(let i=1;i<sorted.length;i++){
   const front=sorted[i-1],back=sorted[i]
   for(const k of ['start','end'] as const)
     back[k]=direction*Math.min(direction*back[k],direction*front[k]-4.9)
 }
 return sorted
}
