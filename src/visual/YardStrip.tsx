import {bottleneck} from './queue-markers'
import {book,outlook} from '../game/closing'
import {loss} from '../game/pickups'
import {useEffect,useState} from 'react'
import type {GameState} from '../game/types'
import {formatMoney} from '../game/selectors'
import {bays} from './yard'
import './yard.css'

export function YardStrip({state,inspect,finance}:{state:GameState,inspect:(key:string)=>void,finance:()=>void}){
 const [status,setStatus]=useState('Livre|Livre|Livre')
 useEffect(()=>{
   const update=(e:Event)=>setStatus((e as CustomEvent<string>).detail)
   window.addEventListener('ff:yard',update)
   return ()=>window.removeEventListener('ff:yard',update)
 },[])
 const stages=status.split('|')
 const balance=outlook(state)
 const sales=book(state).cycles.salario.sales
 return <div className="yard-strip">
  {bays.map(n=>{const delay=bottleneck(state,n);return <button title={delay?.reason} key={n} onClick={()=>inspect('dock-'+n)} className="yard-bay">
    <span>D{n}{n===3&&!!state.pickupHistory?.length?' −'+loss(state)+'%':''} · {['Entrada','Contratos','Balcão'][n-1]}</span>
    <strong data-free={!delay&&stages[n-1]==='Livre'}>{stages[n-1]==='Livre'&&delay?'Espera':stages[n-1]}</strong>
    {delay&&<small className="block text-amber-200">{delay.short}</small>}
  </button>})}
  <button className="yard-cash" onClick={finance} aria-label="Compromissos acumulados. Abrir finanças">
   <span><span>Balcão a receber</span><b data-income={true}>{formatMoney(sales)}</b></span>
   <span><span>Despesas a pagar</span><b>{formatMoney(balance.totalCosts)}</b></span>
  </button>
 </div>
}
