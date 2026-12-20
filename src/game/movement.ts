import type {GameState,RoleId,Employee} from './types';
import {isDayShift,isRunningNow} from './selectors';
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
export type Task={job:Job;key:string;label:string;qty:number};
type Done=Task & {employeeId:string;name:string;support:boolean;minutes:number};
type Pending=Task & {updated:number;since:number;reason:string};
export interface Movement {
  hour:number;
  done:Done[];
  waiting:Pending[];
  staged:Record<string,string>;
  orders:Record<string,number>;
}
export function onDuty(s:GameState,e:Employee){
  return isDayShift(s.hour)||s.equipment.some(m=>m.id===e.station&&m.operators.includes(e.id)&&isRunningNow(s,m));
}
export function beginMoves(s:GameState){
  const old=s.movement;
  s.movement={hour:s.hour,done:[],waiting:old?.waiting??[],staged:old?.staged??{},orders:old?.orders??{}};
}
const cost:Record<Job,number>={recebimento:10,material:5,producao:5,reserva:7,entrega:7,venda:4,expedicao_balcao:5};
const id=(t:Task)=>t.job+':'+t.key;
export function waitFor(s:GameState,t:Task,reason:string){
  const list=s.movement!.waiting;
  const old=list.find(v=>id(v)===id(t));
  if(old)Object.assign(old,t,{reason,updated:s.hour});
  else list.push({...t,since:s.hour,reason,updated:s.hour});
}
// Reserve the complete chain before consuming stock. No half-debited batch on failure.
export function schedule(s:GameState,tasks:Task[],station?:string){
  const m=s.movement!;
  const booked:Done[]=[];
  for(const t of tasks){
    const allowed=roles[t.job];
    const preferred=s.movementLeads?.[t.job];
    const previous=m.done.find(d=>id(d)===id(t));
    const eligible=s.employees.filter(e=>allowed.includes(e.role));
    const options=eligible.filter(e=>onDuty(s,e)).map(e=>{
      const level=s.workforce?.careers[e.id]?.level??1;
      const support=allowed[0]!==e.role;
      const used=[...m.done,...booked].filter(v=>v.employeeId===e.id).reduce((n,v)=>n+v.minutes,0);
      const effort=cost[t.job]+Math.min(18,Math.floor(t.qty/(t.job==='recebimento'?60:12)));
      const minutes=Math.ceil(effort*(support?1.25:1)*(1.15-e.skill/400+e.fatigue/200-(level-1)*.07));
      const priority=(previous?.employeeId===e.id?-1500:0)+(e.id===preferred?-1000:0)+(station&&station===e.station?-100:0)+allowed.indexOf(e.role)*20+used+e.fatigue/3-e.skill/10;
      return {e,minutes,support,priority,used};
    });
    const choice=options.filter(o=>o.used+o.minutes<=60).sort((a,b)=>a.priority-b.priority)[0];
    if(!choice){
      waitFor(s,t,!eligible.length?'Sem funcionário compatível':!options.length?'Fora do turno':'Equipe ocupada');
      return false;
    }
    booked.push({...t,minutes:choice.minutes,support:choice.support,employeeId:choice.e.id,name:choice.e.name});
  }
  m.done.push(...booked);
  m.waiting=m.waiting.filter(v=>!tasks.some(t=>id(v)===id(t)));
  return true;
}
export function finishMoves(s:GameState){
  const m=s.movement!;
  m.waiting=m.waiting.filter(v=>v.updated===s.hour);
  for(const e of s.employees){
    const work=m.done.filter(t=>t.employeeId===e.id);
    if(!work.length)continue;
    const minutes=work.reduce((n,t)=>n+t.minutes,0);
    const backlog=m.waiting.filter(t=>roles[t.job].includes(e.role)&&t.since<s.hour).length;
    const extra=Math.max(0,minutes-30)/20+Math.min(1,backlog*.25);
    e.fatigue=Math.min(100,e.fatigue+extra);
  }
}
export function manifest(s:GameState,contractId:string){
  return allocateFinishedLots(s).filter(l=>l.contractId===contractId).map(l=>l.id+'='+l.qty).join('|');
}
export function staged(s:GameState,contractId:string){
  const saved=s.movement?.staged[contractId];
  return !!saved&&saved===manifest(s,contractId);
}
