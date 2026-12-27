import {shortDate} from '../game/calendar'
import {origin} from './queue-markers'
import {MovementLeads} from '../components/MovementLeads'
import {PickupFlow} from './PickupFlow'
import {signals} from '../components/People'
import {useGame} from '../game/context';
import {activity,jobs} from '../game/movement';


export function MovementPanel({focus}:{focus?:string}={}){
 const dock=focus?.startsWith('dock-')?Number(focus.slice(5)):0;
 const {state:s}=useGame();
 const m=s.movement;
 const waiting=m?.waiting.filter(t=>!dock||origin[t.job]===dock)??[];
 const office=s.administration?.work.filter(w=>w.hour===s.hour)??[]
 const notes=s.administration?.work.filter(w=>w.done&&w.hour<s.hour).slice(0,6)??[]
 const work=m?activity(m):[];
 return <section className="movement-panel">
   {(!dock||dock===3)&&<PickupFlow/>}
   {dock===1&&<h3>Doca 1 · Recebimento</h3>}
   {dock===2&&<h3>Doca 2 · Contratos</h3>}
   <h3>Movimentação da equipe</h3>
   {s.postCovers?.map(c=><p key={c.owner}>{s.employees.find(e=>e.id===c.cover)?.name} cobre o posto de {s.employees.find(e=>e.id===c.owner)?.name} nesta hora.</p>)}
   {waiting.length?<div className="move-wait">
     {waiting.map(t=><p key={t.job+t.key}><b>{jobs[t.job]} · {t.label}</b><br/>{t.qty.toLocaleString('pt-BR')} {t.unit??'un.'} · {t.reason} · {s.hour-t.since} h de espera</p>)}
   </div>:<p>Sem movimentações pendentes.</p>}
   {notes.length>0&&<details><summary>Últimos informes da equipe</summary>
     {notes.map(w=><p key={w.hour+w.area}><b>{shortDate(w.day)} · {w.name} · {w.title}</b><br/>{w.report}</p>)}
   </details>}
   <details open={!!work.length||!!office.length}><summary>Última hora · {work.length+office.length} {work.length+office.length===1?'atividade':'atividades'}</summary>
     {office.map(w=><p key={w.area}><b>{w.name} · {w.title}</b> · {w.report}</p>)}
     {work.map((t,i)=><p key={i}><b>{t.name}{t.support?' · apoio':''}</b> · {jobs[t.job]} · {t.label} · {t.qty.toLocaleString('pt-BR')} {t.unit??'un.'} · {t.minutes} min{m?.partial?.includes(t)?' · em andamento':''}</p>)}
     {s.employees.map(e=>{
       const used=(office.some(w=>w.employee===e.id)?60:0)+(m?.operation?.[e.id]??0)+work.filter(t=>t.employeeId===e.id).reduce((n,t)=>n+t.minutes,0);
       return used?<p key={e.id}>{e.name} · {used}/60 min · {signals(e)}</p>:null;
     })}
   </details>
   {!!m?.cycles?.length&&<details><summary>Tempo de máquina · última hora</summary>
     {m.cycles.map((c,i)=><p key={i}><b>{c.machine}</b> · {c.product} · {c.minutes.toLocaleString('pt-BR',{maximumFractionDigits:2})} min</p>)}
   </details>}
   <details><summary>Designar responsáveis</summary>
     <MovementLeads/>
   </details>
 </section>;
}
