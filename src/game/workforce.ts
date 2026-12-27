import {adjustPay,promotedPay} from './retention'
import { scheduled,commercial,shifts,type Shift } from './schedule';
import {ensure,remember} from './attributes'
import type { GameState, Equipment, RoleId } from './types';
import { ROLE_MODELS } from './content';
export interface ManufacturingOrder { id:string; productId:string; quantity:number; produced:number; createdHour:number; status:'aberta'|'concluida'|'cancelada' }
export interface OvertimeRequest { day:number; requestedBy:string; status:'pendente'|'aprovada'|'recusada'|'expirada'; hours:number; equipmentIds:string[]; estimatedCost:number; actualCost:number }
export interface Workforce { mode:'automatico'|'ordens'; orders:ManufacturingOrder[]; overtime:OvertimeRequest[]; careers:Record<string,{level:number; lastChangeDay:number}>; history:{hour:number; employeeId:string; description:string}[] }
export const newWorkforce=():Workforce=>({mode:'automatico',orders:[],overtime:[],careers:{},history:[]});
export const workforce=(s:GameState)=>s.workforce??(s.workforce=newWorkforce());
export const openOrders=(s:GameState)=>s.workforce?.mode==='ordens' ? s.workforce.orders.filter(o=>o.status==='aberta'&&o.quantity-o.produced>0.000001) : [];
export const orderNeed=(s:GameState,id:string)=>openOrders(s).filter(o=>o.productId===id).reduce((n,o)=>n+o.quantity-o.produced,0);
export function overtimeActive(s:GameState,eq:Equipment):boolean {
 const q=s.workforce?.overtime.find(q=>q.day===Math.floor(s.hour/24)+1);
 return !!q&&q.status==='aprovada'&&s.hour%24>=18&&s.hour%24<18+q.hours&&q.equipmentIds.includes(eq.id)&&openOrders(s).length>0;
}
export function creditOrders(s:GameState,id:string,units:number) { for(const o of openOrders(s).filter(o=>o.productId===id)) {const n=Math.min(units,o.quantity-o.produced);o.produced+=n;units-=n;if(o.quantity-o.produced<0.000001)o.status='concluida';if(units<=0)break;} }
export function requestOvertime(s:GameState):boolean {
 const w=workforce(s),day=Math.floor(s.hour/24)+1;
 for(const q of w.overtime)if(q.day<day&&q.status==='pendente')q.status='expirada';
 if(s.hour%24!==17||!openOrders(s).length||w.overtime.some(q=>q.day===day))return false;
 const machines=s.equipment.filter(e=>e.status==='operando'&&!e.nightShift&&s.employees.some(p=>commercial(p)&&scheduled(p,s.hour)&&p.role==='operador'&&p.station===e.id));
 if(!machines.length)return false;
 const ids=machines.map(e=>e.id),crew=s.employees.filter(e=>commercial(e)&&scheduled(e,s.hour)&&e.role==='operador'&&e.station&&ids.includes(e.station));
 w.overtime.push({day,requestedBy:s.employees.find(e=>scheduled(e,s.hour)&&e.role==='supervisor'&&!e.life?.pause)?.name??s.employees.find(e=>scheduled(e,s.hour)&&e.role==='gestorRH'&&!e.life?.pause)?.name??'Equipe',status:'pendente',hours:2,equipmentIds:ids,estimatedCost:crew.reduce((n,e)=>n+e.wage*1.5*2,0),actualCost:0});
 s.paused=true;return true;
}
export type WorkforceAction =
 | {type:'CREATE_MANUFACTURING_ORDER'; productId:string; quantity:number}
 | {type:'CANCEL_MANUFACTURING_ORDER'; id:string}
 | {type:'SET_MANUFACTURING_MODE'; mode:'automatico'|'ordens'}
 | {type:'DECIDE_OVERTIME'; approve:boolean; hours:1|2}
 | {type:'TOGGLE_DAY_OFF'; employeeId:string; weekday:number}
 | {type:'SET_SHIFT'; employeeId:string; shift:Shift}
 | {type:'SET_BREAK'; employeeId:string; hours:1|2}
 | {type:'CHANGE_ROLE'; employeeId:string; role:RoleId}
 | {type:'PROMOTE_EMPLOYEE'; employeeId:string};
export function applyWorkforce(s:GameState,a:WorkforceAction):string {
 const w=workforce(s),day=Math.floor(s.hour/24)+1;
 if(a.type==='CREATE_MANUFACTURING_ORDER') {
  const p=s.products.find(p=>p.id===a.productId&&p.unlocked);
  if(!p||!Number.isFinite(a.quantity)||a.quantity<1||a.quantity>1000000)return 'Quantidade inválida (1 a 1.000.000) ou produto indisponível.';
  if(w.orders.filter(o=>o.status==='aberta').length>=100)return 'Limite de 100 ordens abertas.';
  p.active=true;w.mode='ordens';w.orders.push({id:`of-${s.hour}-${w.orders.length}`,productId:p.id,quantity:Math.round(a.quantity),produced:0,createdHour:s.hour,status:'aberta'});return 'Ordem aberta. A produção agora atende somente às ordens.';
 }
 if(a.type==='CANCEL_MANUFACTURING_ORDER'){const o=w.orders.find(o=>o.id===a.id);if(o?.status==='aberta')o.status='cancelada';return 'Ordem encerrada; peças já produzidas permanecem no estoque.';}
 if(a.type==='SET_MANUFACTURING_MODE'){if(a.mode!=='automatico'&&a.mode!=='ordens')return 'Modo inválido.';w.mode=a.mode;return a.mode==='automatico'?'Produção automática; ordens suspensas.':'Produção por ordens ativada.';}
 if(a.type==='DECIDE_OVERTIME'){
  const q=w.overtime.find(q=>q.day===day&&q.status==='pendente');
  if(!q||s.hour%24>=18||![1,2].includes(a.hours))return 'Solicitação indisponível ou fora do prazo.';
  q.status=a.approve?'aprovada':'recusada';q.hours=a.hours;return a.approve?`Horas extras aprovadas: 18h às ${18+a.hours}h. Retome o relógio para continuar.`:'Horas extras recusadas. Retome o relógio quando desejar.';
 }
 const e=s.employees.find(e=>e.id===a.employeeId);if(!e)return 'Funcionário não encontrado.';
 if(a.type==='TOGGLE_DAY_OFF'){
  if(!Number.isInteger(a.weekday)||a.weekday<0||a.weekday>6)return 'Dia inválido.';
  const days=e.daysOff??[];
  e.daysOff=days.includes(a.weekday)?days.filter(d=>d!==a.weekday):[...days,a.weekday];
  return 'Escala atualizada.';
 }
 if(a.type==='SET_SHIFT'){
  if(!Object.prototype.hasOwnProperty.call(shifts,a.shift))return 'Turno inválido.'
  e.shift=a.shift
  return e.name+' · '+shifts[a.shift].name
 }
 if(a.type==='SET_BREAK'){
  if(a.hours!==1&&a.hours!==2)return 'Intervalo inválido.';
  e.breakHours=a.hours;
  return 'Intervalo atualizado.';
 }
 const career=w.careers[e.id]??{level:1,lastChangeDay:-999};
 if(day-career.lastChangeDay<7)return 'Aguarde 7 dias entre mudanças de carreira.';
 if(a.type==='PROMOTE_EMPLOYEE'){
  if(career.level>=3)return 'Nível máximo atingido.';
  if(e.skill<40+career.level*15)return `Promoção exige perícia ${40+career.level*15}.`;
  remember(e,s.hour,"Recebi uma promoção!");career.level++;adjustPay(s,e,promotedPay(e));
 }else{
  const role=ROLE_MODELS.find(r=>r.roleId===a.role);if(!role||e.role===a.role)return 'Escolha outra função.';
  if(e.role==='operador'){for(const eq of s.equipment)eq.operators=eq.operators.filter(id=>id!==e.id);e.station=null;}
  const l=ensure(e);l.skills[e.role]=e.skill;l.xp=0;l.training=0;l.hours=0
  e.skill=l.skills[a.role]??Math.min(70,Math.round(e.skill*.7));e.role=a.role;adjustPay(s,e,Math.max(e.wage,role.baseWage));career.level=1;
 }
 career.lastChangeDay=day;w.careers[e.id]=career;
 const description=`${e.name}: ${ROLE_MODELS.find(r=>r.roleId===e.role)?.name}, nível ${career.level}; R$ ${e.wage.toFixed(2)}/h.`;
 w.history.push({hour:s.hour,employeeId:e.id,description});return description;
}
