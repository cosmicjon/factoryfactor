import {useGame} from '../game/context';
import {activity,jobs,roles,onDuty,type Job} from '../game/movement';
import {roleModel} from '../game/content';

export function MovementPanel(){
 const {state:s,dispatch}=useGame();
 const m=s.movement;
 const work=m?activity(m):[];
 return <section className="movement-panel">
   <h3>Movimentação da equipe</h3>
   {m?.waiting.length?<div className="move-wait">
     {m.waiting.map(t=><p key={t.job+t.key}><b>{jobs[t.job]} · {t.label}</b><br/>{t.qty.toLocaleString('pt-BR')} {t.unit??'un.'} · {t.reason} · {s.hour-t.since} h de espera</p>)}
   </div>:<p>Sem tarefas pendentes.</p>}
   <details open={!!work.length}><summary>Última hora · {work.length} {work.length===1?'atividade':'atividades'}</summary>
     {work.map((t,i)=><p key={i}><b>{t.name}{t.support?' · apoio':''}</b> · {jobs[t.job]} · {t.label} · {t.qty.toLocaleString('pt-BR')} {t.unit??'un.'} · {t.minutes} min{m?.partial?.includes(t)?' · em andamento':''}</p>)}
     {s.employees.map(e=>{
       const used=work.filter(t=>t.employeeId===e.id).reduce((n,t)=>n+t.minutes,0);
       return used?<p key={e.id}>{e.name} · {used}/60 min · fadiga {Math.round(e.fatigue)}%</p>:null;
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
