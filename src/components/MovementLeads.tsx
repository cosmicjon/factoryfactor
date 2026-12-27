import {useGame} from '../game/context'
import {activity,jobs,roles,onDuty,type Job} from '../game/movement'
import {roleModel} from '../game/content'
export function MovementLeads(){
 const {state:s,dispatch}=useGame()
 const work=s.movement?activity(s.movement):[]
 return <>
     <p>Cada movimentação exige preparação e tempo proporcional à quantidade. O responsável tem prioridade. Se estiver indisponível, outro funcionário compatível pode assumir. O apoio consome mais tempo. Sobrecarga e filas prolongadas aumentam a fadiga.</p>
     {(Object.keys(jobs) as Job[]).map(job=>{
       const crew=s.employees.filter(e=>roles[job].includes(e.role));
       const lead=s.movementLeads?.[job];
       const last=work.find(t=>t.job===job);
       return <label className="my-3 block text-sm" key={job}>{jobs[job]}
         <select className="my-1 block w-full rounded bg-slate-800 p-2 text-slate-100" aria-label={jobs[job]} value={crew.some(e=>e.id===lead)?lead:''} onChange={e=>dispatch({type:'SET_MOVEMENT_LEAD',job,employeeId:e.target.value})}>
           <option value="">Automático · {roleModel(roles[job][0]).name}</option>
           {crew.map(e=><option key={e.id} value={e.id}>{e.name} · {roleModel(e.role).name}{!onDuty(s,e)?' · fora do turno':e.life?.training?' · treinamento':e.life?.pause?' · descanso':''}</option>)}
         </select>
         {last&&<small className="block">Última execução · {last.name}{lead&&last.employeeId!==lead?' · cobertura':''}</small>}
         <small>Apoio · {roles[job].slice(1).map(r=>roleModel(r).name).join(', ')}</small>
       </label>;
     })}
 </>
}
