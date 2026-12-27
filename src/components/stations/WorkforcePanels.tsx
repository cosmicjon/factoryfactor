import {shortDate} from '../../game/calendar'
import {promotedPay} from '../../game/retention'
import { RolePicker } from '../ui/RolePicker';
import { ItemIcon } from '../ui/ItemIcon';
import { useState } from 'react';
import { useGame } from '../../game/context';
import { ROLE_MODELS } from '../../game/content';
import { formatMoney, dayOf } from '../../game/selectors';
import type { Employee, RoleId } from '../../game/types';
const box='mb-4 rounded-lg border border-slate-600 bg-slate-900 p-4 text-slate-100';
const button='rounded border border-slate-500 px-3 py-2 text-sm disabled:opacity-40';
export function OvertimePanel({onlyPending=false}:{onlyPending?:boolean}) {
 const {state,dispatch}=useGame();const [hours,setHours]=useState<1|2>(2);
 const q=state.workforce?.overtime.find(q=>q.day===dayOf(state.hour));
 if(!q||onlyPending&&q.status!=='pendente')return null;
 return <section className={box} aria-label="Solicitação de horas extras"><strong>{q.requestedBy} · Horas extras — {shortDate(q.day)}</strong><p className="my-2 text-sm">Ordens de fabricação pendentes. Jornada extra do turno comercial a partir das 18h, até 2h, adicional de 50% para operadores convocados. Máquinas em turno noturno mantêm sua regra própria.</p><p className="text-sm">Situação: {q.status} · Custo de folha estimado: {formatMoney(q.estimatedCost*(q.status==='pendente'?hours:q.hours)/2)} · Realizado: {formatMoney(q.actualCost)}</p>{q.status==='pendente'&&<div className="mt-3 flex flex-wrap gap-2"><select aria-label="Duração das horas extras" className="bg-slate-800 p-2" value={hours} onChange={e=>setHours(Number(e.target.value) as 1|2)}><option value={1}>1 hora · até 19h</option><option value={2}>2 horas · até 20h</option></select><button className={button} onClick={()=>dispatch({type:'DECIDE_OVERTIME',approve:true,hours})}>Aprovar</button><button className={button} onClick={()=>dispatch({type:'DECIDE_OVERTIME',approve:false,hours})}>Recusar</button></div>}<p className="mt-2 text-xs">O relógio fica pausado para a decisão. Retome pelo botão de reprodução. A autorização termina no horário escolhido ou quando as ordens terminarem. A estimativa não inclui energia e insumos.</p></section>;
}
export function ManufacturingOrdersPanel(){
 const {state,dispatch}=useGame();const products=state.products.filter(p=>p.unlocked);const [product,setProduct]=useState(products[0]?.id??'');const [qty,setQty]=useState('100');
 const orders=state.workforce?.orders??[],mode=state.workforce?.mode??'automatico';
 return <section className={box}><h3 className="font-semibold">Ordens de fabricação</h3><p className="my-2 text-sm">Automático repõe o balcão e atende contratos, formando um lote por produto e dia. Por ordens fabrica somente a quantidade solicitada, em um lote identificado por ordem. A expedição separa os pallets por produto e destino. Abrir uma ordem ativa esse modo.</p><label>Modo <select className="bg-slate-800 p-2" value={mode} onChange={e=>dispatch({type:'SET_MANUFACTURING_MODE',mode:e.target.value as 'automatico'|'ordens'})}><option value="automatico">Automático</option><option value="ordens">Por ordens</option></select></label><form className="my-3 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();dispatch({type:'CREATE_MANUFACTURING_ORDER',productId:product,quantity:Number(qty)});}}><select aria-label="Produto da ordem" className="max-w-full bg-slate-800 p-2" value={product} onChange={e=>setProduct(e.target.value)}>{products.map(p=><option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}</select><input aria-label="Quantidade da ordem" className="w-32 bg-slate-800 p-2" type="number" min="1" max="1000000" step="1" required value={qty} onChange={e=>setQty(e.target.value)}/><button className={button} disabled={!product}>Abrir ordem</button></form>{orders.length===0?<p className="text-sm">Nenhuma ordem aberta.</p>:<div className="max-h-64 overflow-auto">{[...orders].reverse().map(o=><div className="border-t border-slate-700 py-2 text-sm" key={o.id}><strong>{state.products.find(p=>p.id===o.productId)?.sku} · {o.id}</strong><p>{Math.floor(o.produced).toLocaleString('pt-BR')} / {o.quantity} un. · {o.status}{mode==='automatico'&&o.status==='aberta'?' (suspensa no modo automático)':''}</p><progress className="w-full" value={o.produced} max={o.quantity}/>{o.status==='aberta'&&<button className={button} onClick={()=>dispatch({type:'CANCEL_MANUFACTURING_ORDER',id:o.id})}>Cancelar saldo pendente</button>}</div>)}</div>}<p className="mt-2 text-xs">Às 17h, Supervisor/RH pode solicitar horas extras para ordens abertas e máquinas ligadas com operadores. Os horários seguem a escala de cada operador.</p></section>;
}
export function CareerControls({employee:e}:{employee:Employee}){
 const {state,dispatch}=useGame()
 const [role,setRole]=useState<RoleId>(e.role)
 const [confirm,setConfirm]=useState<'promotion'|'role'|null>(null)
 const career=state.workforce?.careers[e.id]
 const level=career?.level??1
 const cooldown=career?Math.max(0,7-(dayOf(state.hour)-career.lastChangeDay)):0
 const required=40+level*15
 const nextRole=ROLE_MODELS.find(r=>r.roleId===role)!
 const pay=promotedPay(e)
 const canPromote=level<3&&!cooldown&&e.skill>=required
 const canMove=role!==e.role&&!cooldown
 const promoting=confirm==='promotion'
 return <div className="mt-3 border-t border-slate-700 pt-3">
   <p className="text-xs">Carreira · nível {level}/3 · {cooldown?`Nova mudança em ${shortDate(dayOf(state.hour)+cooldown)}`:level>=3?'Nível máximo':canPromote?'Promoção disponível':'Perícia insuficiente'}</p>
   <div className="mt-2 flex flex-wrap gap-2">
     {level<3 && <button type="button" className={button} disabled={!canPromote} onClick={()=>setConfirm('promotion')}>
       Promover · {pay===e.wage?'teto salarial':formatMoney(pay)+'/h'}
     </button>}
     <details className="min-w-0 basis-full">
       <summary className="cursor-pointer rounded border border-slate-600 p-2 text-sm">
         Nova função · <ItemIcon id={role} size={32} />{nextRole.name}
       </summary>
       <div className="mt-2">
         <RolePicker label={`Nova função de ${e.name}`} value={role} onSelect={value=>{setRole(value);setConfirm(null)}} />
       </div>
     </details>
     <button type="button" className={button} disabled={!canMove} onClick={()=>setConfirm('role')}>Mudar função</button>
   </div>
   {confirm && <div className="my-2 rounded bg-slate-800 p-2 text-sm">
     <p>{e.name} · {promoting?'Nível '+(level+1):nextRole.name+' · nível 1'} · {formatMoney(promoting?pay:Math.max(e.wage,nextRole.baseWage))}/h</p>
     {!promoting && e.station && <p>A máquina ficará sem este operador.</p>}
     <div className="mt-2 flex gap-2">
       <button type="button" className={button} disabled={promoting?!canPromote:!canMove} onClick={()=>{
         if(promoting) dispatch({type:'PROMOTE_EMPLOYEE',employeeId:e.id})
         else dispatch({type:'CHANGE_ROLE',employeeId:e.id,role})
         setConfirm(null)
       }}>Confirmar</button>
       <button type="button" className={button} onClick={()=>setConfirm(null)}>Cancelar</button>
     </div>
   </div>}
   <p className="mt-2 text-xs">{level<3 && `Promoção exige perícia ${required} e aumenta o salário em até 10%. `}Intervalo de 7 dias entre mudanças. Trocar de função reinicia o nível e preserva o salário ou aplica a referência do novo cargo, se for maior.</p>
 </div>
}
