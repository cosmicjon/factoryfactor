import {useGame} from '../game/context';
import {jobs,roles,onDuty,type Job} from '../game/movement';
import {roleModel} from '../game/content';

export function MovementPanel(){
 const {state:s,dispatch}=useGame();
 const m=s.movement;
 return <section className="movement-panel">
   <h3>Movimentação da equipe</h3>
   {m?.waiting.length?<div className="move-wait">
     {m.waiting.map(t=><p key={t.job+t.key}><b>{jobs[t.job]} · {t.label}</b><br/>{t.qty.toLocaleString('pt-BR')} · {t.reason} · {s.hour-t.since} h de espera</p>)}
   </div>:<p>Sem tarefas pendentes.</p>}
   <details open={!!m?.done.length}><summary>Última hora · {m?.done.length??0} tarefas</summary>
     {m?.done.map((t,i)=><p key={i}><b>{t.name}{t.support?' · apoio':''}</b> · {jobs[t.job]} · {t.label} · {t.minutes} min</p>)}
     {s.employees.map(e=>{
       const used=m?.done.filter(t=>t.employeeId===e.id).reduce((n,t)=>n+t.minutes,0);
       return used?<p key={e.id}>{e.name} · {used}/60 min · fadiga {Math.round(e.fatigue)}%</p>:null;
     })}
   </details>
   <details><summary>Designar responsáveis</summary>
     <p>O responsável tem prioridade. Se estiver indisponível, outro funcionário compatível pode assumir. O apoio consome mais tempo. Sobrecarga e filas prolongadas aumentam a fadiga.</p>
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
