import {useEffect,useState} from 'react'
import {useGame} from '../game/context'
import {clockText,deadline,loss,mood,queue} from '../game/pickups'
import {spaces} from './yard'

export function PickupFlow(){
 const {state:s,clock}=useGame()
 const [,refresh]=useState(0)
 useEffect(()=>{
   if(s.paused)return
   const id=setInterval(()=>refresh(clock.minute(s.hour)),100)
   return ()=>clearInterval(id)
 },[clock,s.hour,s.paused])
 const now=s.hour*60+clock.minute(s.hour)
 const rows=queue(s)
 const count=rows.filter(r=>r.arrival<=now).length
 const history=s.pickupHistory??[]
 return <section className="pickup-flow">
  <h3>Doca 3 · Coletas de balcão</h3>
  <p>Pedido → Espera → Carga → Saída</p>
  <p><b>{Math.min(count,spaces)}/{spaces} vagas</b> · {Math.max(0,count-spaces)} fora do pátio · {rows.length-count} {rows.length-count===1?'agendado':'agendados'}</p>
  {rows.map(r=><div className="pickup-order" key={r.ticket??r.key}>
   <b>#{r.ticket} · {s.products.find(p=>p.id===r.key)?.sku??r.key} · {r.qty} un.</b>
   <span>{now<r.arrival?'Agendado':mood(now-r.arrival)+' '+(now-r.arrival)+' min'}</span>
   <small>Chegada {clockText(r.arrival)} · Cancela às {clockText(deadline(r.arrival))}</small>
  </div>)}
  <p>Últimas 24h · <b>{history.length} {history.length===1?'cancelamento':'cancelamentos'}</b> · {loss(s)?'Demanda −'+loss(s)+'%':'Demanda normal'}</p>
  {history.length>0&&<p>Último cancelamento às {clockText(history[history.length-1].at)} · Pedido #{history[history.length-1].ticket}</p>}
  <details><summary>Espera e penalidades</summary>
   <p>😒 15 min · 😠 30 min · 😡 1h · 🤬 5h</p>
   <p>O pedido vence após 7h de espera ou às 18h30, o que ocorrer primeiro. Após o fechamento, a espera começa às 8h.</p>
   <p>Cada cancelamento reduz a demanda de balcão em 5% por 24h, até 40%. As peças ficam no estoque.</p>
  </details>
 </section>
}
