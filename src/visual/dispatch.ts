import {activity,onDuty,roles} from '../game/movement';
import {delegateFor} from '../game/delegation';
import type {GameState} from '../game/types';
import {machinePoint,type Point} from './model';
import {DOCKS} from './dock-layout';

type Kind='material'|'reserva'|'recebimento'|'venda';
export interface Notice {
 kind:Kind; key:string; sender:string; recipient:string;
 origin:Point; destination:Point; start:number; end:number;
}

// Derive paper traffic from accepted work, never from estimated inventory changes.
// Independent pairs can move in parallel. A person cannot carry two orders at once.
export function dispatchPlan(s:GameState){
 const notices:Notice[]=[];
 const m=s.movement;
 if(!m||m.hour!==s.hour)return {notices,span:0};
 const tasks=activity(m);
 const crew=s.employees.filter(e=>onDuty(s,e)&&!e.life?.pause&&!e.life?.training);
 const free=new Map<string,number>();
 const desk:Point=[8,10.45],stores:Point=[-18.7,4.6];
 function send(kind:Kind,key:string,sender:string,recipient:string,origin:Point,destination:Point){
   const start=Math.max(free.get(sender)??0,free.get(recipient)??0);
   const end=start+1;
   notices.push({kind,key,sender,recipient,origin,destination,start,end});
   free.set(sender,end);free.set(recipient,end);
 }
 const seen=new Set<string>();
 for(const t of tasks){
   if(t.job!=='material'&&t.job!=='reserva'&&t.job!=='recebimento'&&t.job!=='venda')continue;
   if(t.continuing||!crew.some(e=>e.id===t.employeeId&&roles[t.job].includes(e.role)))continue;
   const token=JSON.stringify([t.job,t.key,t.employeeId,t.stationId]);
   if(seen.has(token))continue;
   seen.add(token);
   if(t.kanban)continue;
   const handler=t.employeeId;
   if(t.job==='material'){
     const i=s.equipment.findIndex(eq=>eq.id===t.stationId);
     if(i<0)continue;
     const machine=s.equipment[i];
     const operators=crew.filter(e=>e.role==='operador'&&e.station===machine.id&&machine.operators.includes(e.id));
     const operator=operators.find(e=>e.id===handler)??operators[0];
     if(!operator)continue;
     const [x,z]=machinePoint(i,s);
     const line:Point=[x,z+1.65];
     const lead=delegateFor(s,'escalas');
     const issuer=crew.find(e=>e.id===lead?.id)??operator;
     send(t.job,t.key,issuer.id,operator.id,[-4.5,11.3],line);
     send(t.job,t.key,operator.id,handler,line,stores);
   }else if(t.job==='venda'){
     const pick=tasks.find(p=>p.job==='expedicao_balcao'&&p.key===t.key);
     if(pick&&crew.some(e=>e.id===pick.employeeId&&roles.expedicao_balcao.includes(e.role)))
       send(t.job,t.key,handler,pick.employeeId,desk,[15,6.5]);
   }else{
     const inbound=t.job==='recebimento';
     const lead=delegateFor(s,inbound?'compras':'comercial');
     const issuer=crew.find(e=>e.id===lead?.id)?.id??handler;
     send(t.job,t.key,issuer,handler,inbound?stores:desk,inbound?DOCKS[1].staging:[10,5.5]);
   }
 }
 const rounds=Math.max(0,...free.values());
 const span=Math.min(.32,rounds*.075);
 for(const n of notices){n.start*=span/rounds;n.end*=span/rounds;}
 return {notices,span};
}
