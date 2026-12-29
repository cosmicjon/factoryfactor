import { scheduled } from './schedule';
import {pace,profile} from './attributes'
import {extras,point,lotOrigin} from './modular'
import {machineSlots} from './properties'
import type {GameState,RoleId,Employee} from './types';
import {isRunningNow} from './selectors';
import {allocateFinishedLots} from './finished-goods';

export const jobs={
  recebimento:'Descarregar compra',
  material:'Abastecer máquina',
  producao:'Guardar produção',
  reserva:'Separar para a doca 2',
  entrega:'Carregar contrato',
  venda:'Atender balcão',
  expedicao_balcao:'Carregar na doca 3'
};
export type Job=keyof typeof jobs;
// The first role owns the operation. Support never grants machine credentials.
export const roles:Record<Job,RoleId[]>={
  recebimento:['almoxarife','supervisor','operador'],
  material:['almoxarife','operador','supervisor'],
  producao:['operador','almoxarife','supervisor'],
  reserva:['almoxarife','operador','supervisor'],
  entrega:['almoxarife','supervisor','operador'],
  venda:['vendedor','supervisor','almoxarife','operador'],
  expedicao_balcao:['almoxarife','operador','supervisor','vendedor']
};
// One handling cycle per 120 units, including the initial pickup in setup.
export const handlingCycles=(qty:number)=>Math.max(1,Math.ceil(qty/120));
export type Task={pickupTicket?:number;stops?:number;pickAt?:string;kanban?:'refill'|'pick';job:Job;key:string;label:string;qty:number;unit?:string;manifest?:string};
type Done=Task & {electricStart?:number;stationId?:string;continuing?:boolean;employeeId:string;name:string;support:boolean;minutes:number};
type Pending=Task & {updated:number;since:number;reason:string};
export interface Movement {
  hour:number;
  done:Done[];
  transfers?:import("./kanban").Transfer[];
  operation?:Record<string,number>;
  partial?:Done[];
  progress?:Record<string,{effort:number;qty:number;manifest?:string;employeeId?:string}>;
  cycles?:{machine:string;product:string;minutes:number}[];
  waiting:Pending[];
  staged:Record<string,string>;
  orders:Record<string,number>;
}
export function onDuty(s:GameState,e:Employee){
  return scheduled(e,s.hour)||s.equipment.some(m=>m.id===e.station&&m.operators.includes(e.id)&&isRunningNow(s,m));
}
export function beginMoves(s:GameState){
  const old=s.movement;
  s.movement={hour:s.hour,done:[],partial:[],cycles:[],progress:old?.progress??{},waiting:old?.waiting??[],staged:old?.staged??{},orders:old?.orders??{}};
}
// Simulated minutes. Each entry is [setup, units per minute].
export const timing:Record<Job,readonly [number,number]>={
  recebimento:[10,30], material:[5,8], producao:[5,6], reserva:[7,8],
  entrega:[7,10], venda:[4,5], expedicao_balcao:[5,7]
};
export function baseMinutes(t:Task){
  if(t.kanban==='pick')return 1+t.qty/24;
  if(t.kanban==='refill')return 6+t.qty/12;
  const [setup,rate]=timing[t.job];
  const stops=t.stops??(t.manifest?t.manifest.split('|').length:1);
  const perStop=t.job==='recebimento'?2:1;
  return setup+t.qty/rate+Math.max(0,stops-1)*perStop;
}
export const activity=(m:Movement)=>[...m.done,...(m.partial??[])];
export const usesElectric=(job:Job)=>job==='producao'||job==='reserva';
// Waiting for a shared vehicle consumes time, but is not physical labour.
function availableAt(tasks:Done[],employee:string,operation:number){
  return tasks.reduce((end,t)=>t.employeeId===employee?Math.max(end,t.electricStart??0)+t.minutes:end,operation);
}
const id=(t:Task)=>t.job+':'+t.key;
export function waitFor(s:GameState,t:Task,reason:string){
  const list=s.movement!.waiting;
  const old=list.find(v=>id(v)===id(t));
  if(old)Object.assign(old,t,{reason,updated:s.hour});
  else list.push({...t,since:s.hour,reason,updated:s.hour});
}
// Reserve the complete chain before consuming stock. No half-debited batch on failure.
export function schedule(s:GameState,tasks:Task[],station?:string,operation:Record<string,number>={}){
  const occupied=(id:string)=>(s.movement?.operation?.[id]??0)+(operation[id]??0);
  const prior=activity(s.movement!);
  for(const [id,minutes] of Object.entries(operation)){
    const used=availableAt(prior,id,occupied(id));
    if(minutes>0 && used>60){
      if(tasks.length) waitFor(s,tasks[0],'Operador ocupado em outra tarefa');
      return false;
    }
  }
  const m=s.movement!;
  const booked:Done[]=[];
  for(const t of tasks){
    const progress=m.progress??={};
    const saved=progress[id(t)];
    const previousEffort=saved?.qty===t.qty&&saved.manifest===t.manifest?saved.effort:0;
    const bays=extras(s,'bay')
    const bay=station&&bays[(s.slotOrder?.[s.equipment.findIndex(e=>e.id===station)]??s.equipment.findIndex(e=>e.id===station))-machineSlots(s)+bays.length]
    const extra=bay?(Math.abs(point(bay)[0])-(lotOrigin-47)+Math.abs(point(bay)[1]))/12:0
    const effort=Math.max(.01,baseMinutes(t)+extra-previousEffort);
    const assignment=(employeeId:string)=>({
      employeeId,stationId:t.pickAt??station,continuing:previousEffort>0&&saved?.employeeId===employeeId
    });
    const assigned=[...activity(m),...booked];
    let liftRemaining=60;
    const lift=t.job==='recebimento'?'gas':usesElectric(t.job)?'electric':null;
    if(lift){
      const label=lift==='gas'?'Empilhadeira a gás':'Empilhadeira elétrica';
      const used=assigned.filter(d=>lift==='gas'?d.job==='recebimento':usesElectric(d.job))
        .reduce((end,d)=>Math.max(end,d.electricStart??0)+d.minutes,0);
      if(s.forklifts?.[lift]===false){waitFor(s,t,label+' indisponível');return false;}
      liftRemaining=60-used;
    }
    // A bay is shared across crews. A partially loaded truck holds its place.
    const dock=({recebimento:1,entrega:2,expedicao_balcao:3} as Partial<Record<Job,number>>)[t.job];
    if(dock){
      const used=assigned.filter(d=>d.job===t.job).reduce((sum,d)=>sum+d.minutes,0);
      const held=Object.keys(progress).some(k=>k.startsWith(t.job+':')&&k!==id(t));
      if(held||used>=60){waitFor(s,t,'Doca '+dock+' ocupada');return false;}
      liftRemaining=Math.min(liftRemaining,60-used);
    }
    const allowed:RoleId[]=t.kanban==='pick'?['operador','almoxarife','supervisor']:roles[t.job];
    const preferred=t.kanban==='pick'?s.equipment.find(q=>q.id===t.pickAt)?.operators[0]:s.movementLeads?.[t.job];
    const previous=m.done.find(d=>id(d)===id(t)&&d.pickAt===t.pickAt);
    const eligible=s.employees.filter(e=>allowed.includes(e.role));
    const options=eligible.filter(e=>onDuty(s,e)&&!e.life?.pause&&!e.life?.training).map(e=>{
      const level=s.workforce?.careers[e.id]?.level??1;
      const support=allowed[0]!==e.role;
      const used=availableAt(assigned,e.id,occupied(e.id));
      const factor=pace(e,t.job)*(1+(e.retention?.delay??0))*(support?1.25:1)*(1.15-e.skill/400+e.fatigue/200-(level-1)*.07);
      const minutes=Math.ceil(effort*factor-1e-9);
      const priority=(previous?.employeeId===e.id?-1500:0)+(e.id===preferred?-1000:0)+(station&&station===e.station&&(t.job==='producao'||t.kanban==='pick')?-30:0)+allowed.indexOf(e.role)*20+used+e.fatigue/3-e.skill/10-profile(e.name).initiative/12;
      return {e,minutes,support,priority,used,factor};
    });
    const slot=(used:number)=>lift==='electric'?{electricStart:Math.max(used,60-liftRemaining)}:{};
    const choice=options.filter(o=>o.used+o.minutes<=60&&o.minutes<=liftRemaining).sort((a,b)=>a.priority-b.priority)[0];
    if(!choice){
      // Long standalone loads retain standard minutes across shifts and worker changes.
      // Keep production and checkout atomic, including their dependent movements.
      if(tasks.length===1&&['recebimento','reserva','entrega'].includes(t.job)){
        const part=options.filter(o=>o.used<60&&liftRemaining>0&&(o.minutes>60||previousEffort>0))
          .sort((a,b)=>a.priority-b.priority)[0];
        if(part){
          const minutes=Math.min(60-part.used,liftRemaining);
          progress[id(t)]={employeeId:part.e.id,qty:t.qty,manifest:t.manifest,effort:previousEffort+minutes/part.factor};
          (m.partial??=[]).push({...t,...assignment(part.e.id),...slot(part.used),name:part.e.name,support:part.support,minutes});
          waitFor(s,t,'Em andamento');
          return false;
        }
      }
      waitFor(s,t,dock&&options.some(o=>o.used+o.minutes<=60&&o.minutes>liftRemaining)?'Doca '+dock+' ocupada':lift&&options.some(o=>o.used+o.minutes<=60)?'Empilhadeira ocupada':!eligible.length?'Sem funcionário compatível':!options.length?(eligible.some(e=>e.life?.pause)?'Pausa por exaustão':eligible.some(e=>e.life?.training&&onDuty(s,e))?'Em treinamento':'Fora do turno'):'Equipe ocupada');
      return false;
    }
    booked.push({...t,minutes:choice.minutes,support:choice.support,...assignment(choice.e.id),...slot(choice.used),name:choice.e.name});
  }
  for(const t of tasks)delete m.progress![id(t)];
  if(Object.keys(operation).length){
    m.operation??={};
    for(const id of Object.keys(operation))m.operation[id]=occupied(id);
  }
  m.done.push(...booked);
  m.waiting=m.waiting.filter(v=>!tasks.some(t=>id(v)===id(t)));
  return true;
}
export function finishMoves(s:GameState){
  const m=s.movement!;
  m.waiting=m.waiting.filter(v=>v.updated===s.hour);
  for(const key of Object.keys(m.progress??{})){
    if(!m.waiting.some(t=>id(t)===key))delete m.progress![key];
  }
  for(const e of s.employees){
    const work=activity(m).filter(t=>t.employeeId===e.id);
    // Machine attendance and all handling share a single hour per person.
    const operation=m.operation?.[e.id]??0;
    if(!work.length&&!operation)continue;
    const minutes=work.reduce((n,t)=>n+t.minutes,operation);
    const jobs=new Set(work.map(t=>t.job)).size+Number(operation>0);
    const changes=Math.max(0,jobs-2);
    const backlog=m.waiting.filter(t=>roles[t.job].includes(e.role)&&t.since<s.hour).length;
    const extra=Math.max(0,minutes-34)/10+changes*.95+Math.min(.6,backlog*.15);
    e.fatigue=Math.min(100,e.fatigue+extra*80/profile(e.name).resistance);
  }
}
export function manifest(s:GameState,contractId:string){
  return allocateFinishedLots(s).filter(l=>l.contractId===contractId).map(l=>l.id+'='+l.qty).join('|');
}
export function staged(s:GameState,contractId:string){
  const saved=s.movement?.staged[contractId];
  return !!saved&&saved===manifest(s,contractId);
}
