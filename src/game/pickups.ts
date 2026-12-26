import type {GameState} from './types'

export type Pickup={qty:number;cents:number;arrival?:number;ticket?:number}
export const arrivalTime=(hour:number)=>{
 const h=hour%24
 return (h<8?hour-h+8:h>18?hour-h+32:hour)*60
}
export const deadline=(arrival:number)=>Math.min(arrival+420,Math.floor(arrival/1440)*1440+1110)
export const mood=(minutes:number)=>minutes>=300?'🤬':minutes>=60?'😡':minutes>=30?'😠':minutes>=15?'😒':''
export const clockText=(minute:number)=>String(Math.floor(minute/60)%24).padStart(2,'0')+'h'+String(minute%60).padStart(2,'0')
export const loss=(s:GameState)=>Math.min(40,(s.pickupHistory?.length??0)*5)
export function queue(s:GameState){
 return Object.entries(s.counterQuotes??{}).flatMap(([key,items])=>items.map(q=>({...q,key,arrival:q.arrival??arrivalTime(s.hour)}))).sort((a,b)=>a.arrival-b.arrival||(a.ticket??0)-(b.ticket??0))
}
export function expire(s:GameState,now:number){
 const history=(s.pickupHistory??[]).filter(x=>x.at>now-1440)
 let count=0,units=0
 for(const [key,items] of Object.entries(s.counterQuotes??{})){
   const keep=items.filter(q=>{
     q.arrival??=arrivalTime(s.hour)
     q.ticket??=s.nextPickup=(s.nextPickup??0)+1
     const at=deadline(q.arrival)
     if(at>now)return true
     history.push({at,key,qty:q.qty,ticket:q.ticket})
     units+=q.qty;count++
     return false
   })
   if(keep.length===items.length)continue
   s.counterQuotes![key]=keep
   const m=s.movement
   if(!m)continue
   const qty=keep.reduce((a,q)=>a+q.qty,0)
   if(qty)m.orders[key]=qty
   else delete m.orders[key]
   m.waiting=m.waiting.filter(t=>{
     if(t.key!==key||!['venda','expedicao_balcao'].includes(t.job))return true
     if(!qty)return false
     t.qty=qty;t.since=keep[0].arrival!/60
     return true
   })
 }
 s.pickupHistory=history
 return {count,units}
}
