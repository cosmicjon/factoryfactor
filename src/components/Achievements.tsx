import {useState} from 'react'
import {Award, Check, Flag, Trophy} from 'lucide-react'
import {catalog, milestones, stamp, values, type Report} from '../game/achievements'
import {formatMoney} from '../game/selectors'
import {useGame} from '../game/context'
import {archive,results} from '../visual/results'
import './achievements.css'

export function EndResults(){
 const {state}=useGame()
 if(!state.career)return null
 return <section className="ff-career"><b>Resultado final · {state.career.awards.length} de {catalog.length} conquistas</b>
</section>
}

function History({r}:{r:Report}){
 const [count,show]=useState(7)
 return <>
   <div className="ff-result-grid">
    <span>Fechamentos<strong>{r.daily.length}</strong></span>
    <span>Resultado acumulado<strong>{formatMoney(r.totals.netCents/100)}</strong></span>
    <span>Produção<strong>{r.totals.produced.toLocaleString('pt-BR')} un.</strong></span>
    <span>Conquistas<strong>{r.awards.length} / {catalog.length}</strong></span>
   </div>
   {r.origin!=='standard'&&<p>Histórico parcial. Apenas os dias disponíveis no salvamento foram recuperados.</p>}
   <small>Os totais incluem só dias fechados.</small>

   <small>Registro local sem validação competitiva.</small>
   {!r.daily.length?<p>O primeiro fechamento sai à meia-noite.</p>:<>
    <div className="ff-day"><b>Data</b><b>Peças</b><b>Resultado</b></div>
    {r.daily.slice(-count).reverse().map(d=><div key={d.date} className="ff-day"><span>{d.date}</span><span>{d.produced}</span><strong style={{color:d.netCents<0?'#ffae98':'#74e4c2'}}>{formatMoney(d.netCents/100)}</strong></div>)}
    {count<r.daily.length&&<button className="ff-more" onClick={()=>show(count+14)}>Ver dias anteriores</button>}
   </>}
 </>
}
function ResultsTab(){
 const {state}=useGame()
 const [runs]=useState(archive)
 const [index,select]=useState(-1)
 const past=runs[index]
 const r=past??results(state)
 return <>
  <label>Partida
   <select value={index} onChange={e=>select(+e.target.value)}>
    <option value={-1}>Atual · {stamp(state.hour)}</option>
    {runs.map((v,i)=><option value={i} key={v.runId}>#{i+1} · {v.asOf} · {v.status==='bankrupt'?'Falência':'Encerrada'}</option>)}
   </select>
  </label>
  <History key={r.runId} r={r}/>
  {past&&past.awards.map(a=><div className="ff-past" key={a.id}>{catalog.find(d=>d[0]===a.id)?.[1]}<small>{a.date??'Data indisponível'}</small></div>)}
 </>
}
export function Achievements(){
 const {state}=useGame()
 const [tab,select]=useState(0)
 const c=state.career
 if(!c)return null
 const current=values(state,c)
 const groups=[catalog.slice(0,milestones),catalog.slice(milestones)]
 const portion=c.awards.length/catalog.length
 return <details className="ff-career">
  <summary><Trophy size={22}/><span>Marcos e conquistas<small>Histórico da empresa</small></span>
   <b>{c.awards.length}/{catalog.length}</b></summary>
  <div className="ff-track"><i style={{width:portion*100+'%'}}/></div>
  <div className="ff-tabs">
   {['Marcos','Conquistas','Resultados'].map((title,i)=><button key={title} aria-pressed={i===tab} onClick={()=>select(i)}>{title}</button>)}
  </div>
  {tab===2?<ResultsTab/>:groups[tab].map(([id,title,description,target])=>{
    const award=c.awards.find(a=>a.id===id)
    const Icon=award?Check:tab?Award:Flag
    return <div className="ff-badge" key={id} data-earned={!!award}>
     <Icon size={20}/>
     <div><strong>{title}</strong><small>{description}</small>
      {award?<em>{award.hour===null?'Reconhecida no salvamento':stamp(award.hour)}</em>:
      <div className="ff-progress"><progress max={target} value={Math.min(target,current[id])}/>{Math.floor(current[id]).toLocaleString('pt-BR')} / {target.toLocaleString('pt-BR')}</div>}
     </div>
    </div>
  })}
 </details>
}
