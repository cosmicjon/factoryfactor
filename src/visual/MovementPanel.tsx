import {PickupFlow} from './PickupFlow'
import {signals} from '../components/People'
import {useGame} from '../game/context';
import {activity,jobs,roles,onDuty,type Job} from '../game/movement';
import {roleModel} from '../game/content';

export function MovementPanel(){
 const {state:s,dispatch}=useGame();
 const m=s.movement;
 const office=s.administration?.work.filter(w=>w.hour===s.hour)??[]
 const notes=s.administration?.work.filter(w=>w.done&&w.hour<s.hour).slice(0,6)??[]
 const work=m?activity(m):[];
 return <section className="movement-panel">
   <PickupFlow/>
   <h3>Movimentação da equipe</h3>
   {m?.waiting.length?<div className="move-wait">
     {m.waiting.map(t=><p key={t.job+t.key}><b>{jobs[t.job]} · {t.label}</b><br/>{t.qty.toLocaleString('pt-BR')} {t.unit??'un.'} · {t.reason} · {s.hour-t.since} h de espera</p>)}
   </div>:<p>Sem movimentações pendentes.</p>}
   {notes.length>0&&<details><summary>Últimos informes da equipe</summary>
     {notes.map(w=><p key={w.hour+w.area}><b>Dia {w.day} · {w.name} · {w.title}</b><br/>{w.report}</p>)}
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
     <p>Cada movimentação exige preparação e tempo proporcional à quantidade. O responsável tem prioridade. Se estiver indisponível, outro funcionário compatível pode assumir. O apoio consome mais tempo. Sobrecarga e filas prolongadas aumentam a fadiga.</p>
     {(Object.keys(jobs) as Job[]).map(job=>{
       const crew=s.employees.filter(e=>roles[job].includes(e.role));
       const lead=s.movementLeads?.[job];
       return <label key={job}>{jobs[job]}
         <select aria-label={jobs[job]} value={crew.some(e=>e.id===lead)?lead:''} onChange={e=>dispatch({type:'SET_MOVEMENT_LEAD',job,employeeId:e.target.value})}>
           <option value="">Automático · {roleModel(roles[job][0]).name}</option>
           {crew.map(e=><option key={e.id} value={e.id}>{e.name} · {roleModel(e.role).name}{onDuty(s,e)?'':' · fora do turno'}</option>)}
         </select>
         <small>Apoio · {roles[job].slice(1).map(r=>roleModel(r).name).join(', ')}</small>
       </label>;
     })}
   </details>
 </section>;
}
