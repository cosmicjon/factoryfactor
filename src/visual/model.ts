import {materialRoutes} from './warehouse-layout'
import {storageAreas} from '../game/warehouse'
import {access} from '../game/kanban'
import type { FinishedLot } from '../game/finished-goods';
import type { GameState, ViewId, RoleId } from '../game/types';
import {losses} from "../game/licensing"
import { workshop,equipmentPoint, warehousePoint, laboratoryPoint } from './plant-layout';
import { equipmentReport, isDayShift, isRunningNow, techEffects, finishedTotal } from '../game/selectors';
import { itemModel } from '../game/content';
import { DOCKS, FINISHED_ZONES, dockExitPath, type CargoStyle } from './dock-layout';

export type Point = [number, number];
export const SECTORS: {id: ViewId; name: string; subtitle: string; color: string; center: Point; size: Point}[] = [
  {id:'estoque',name:'Estoque',subtitle:'Recebimento e insumos',color:'#e8aa42',center:[-17,-2],size:[12,17]},
  {id:'producao',name:'Produção',subtitle:'Chão de fábrica',color:'#00a79d',center:[0,-2],size:[19,17]},
  {id:'logistica',name:'Logística',subtitle:'Expedição e frota',color:'#5e97e9',center:[17,-2],size:[12,17]},
  {id:'rh',name:'Equipe',subtitle:'Recepção e descanso',color:'#b791ed',center:[-17,12],size:[12,8]},
  {id:'financas',name:'Finanças',subtitle:'Administração',color:'#69b49e',center:[-3,12],size:[12,8]},
  {id:'vendas',name:'Vendas',subtitle:'Mesa comercial',color:'#ee9064',center:[11,12],size:[12,8]},
  {id:'pd',name:'Engenharia',subtitle:'Pesquisa e projetos',color:'#86a9dd',center:[0,-15],size:[20,6]},
];
export const ROLE_COLORS: Record<RoleId,string> = {gestorRH:'#b290dc',operador:'#f0b83e',almoxarife:'#49bca6',manutencao:'#f08063',supervisor:'#7994dd',vendedor:'#e59bc0',pesquisador:'#e5eef5'};
export const machinePoint = (index: number, state: GameState): Point => equipmentPoint(state, index);
export const stockPoint = warehousePoint;
export type Flow = {plannedRoute?:Point[];pickupTicket?:number;kanban?:boolean;pickupId?:string;fromLevel?:number;toLevel?:number;employeeId?:string;worker?:string;taskKey?:string;contractId?:string;id: string; kind:'reserva'|'material'|'producao'|'venda'|'recebimento'|'entrega'|'expedicao_balcao'; label:string; itemId:string; qty:number; unit:string; from:Point; to:Point; color:string; cargo?:CargoStyle; dock?:1|2|3; stage?:'aguardando'|'saida'; waypoints?:Point[]; lotId?:string; source?:FinishedLot['source']; orderId?:string; createdHour?:number};
export interface PendingSale {productId:string;label:string;qty:number;soldAtHour:number;lotId?:string;source?:FinishedLot['source'];orderId?:string;createdHour?:number}
export interface Frame { focus?:{id:string;point:Point}; pendingSales:PendingSale[]; dispatchOpen:boolean; hour:number; produced:number; sold:number; flows:Flow[]; runningIds:string[]; reconciled:boolean }
export const emptyFrame = (hour:number):Frame => ({hour,pendingSales:[],dispatchOpen:isDayShift(hour),produced:0,sold:0,flows:[],runningIds:[],reconciled:true});
const positive=(x:number)=>Math.max(0,x);
/** Read-only reconciliation of the engine's completed hour. No simulated output,
 * RNG calls, dispatches or edits to the engine. Sales are recovered from their
 * monetary ledger and the actual price; inventory conservation gives product output.
 * If reconciliation fails, display the real total but omit unverified cargo. */
export function observeHour(before:GameState, after:GameState):Frame {
  const f=emptyFrame(after.hour);
  f.dispatchOpen=staffedShift(after)||after.equipment.some(eq=>isRunningNow(after,eq));
  if(after.hour!==before.hour+1) return f;
  f.produced=positive(after.totalProduced-before.totalProduced);
  f.runningIds=after.workingEquipment??after.equipment.filter(eq=>eq.hoursRun>(before.equipment.find(e=>e.id===eq.id)?.hoursRun??eq.hoursRun)).map(eq=>eq.id);
  const knownLedger=new Set(before.ledger.map(l=>l.id));
  const ledger=after.ledger.filter(l=>!knownLedger.has(l.id));
  const knownShipments=new Map(before.shipments.map(s=>[s.id,s]));
  const outbound=after.shipments.filter(s=>s.kind==='entrega'&&!knownShipments.has(s.id));
  const routes=materialRoutes(before,after)
  const transfers=after.movement?.hour===after.hour?after.movement.transfers??[]:[]
  transfers.forEach((t,i)=>{
    const central=routes.source(t.item)
    const shelf=t.shelf<0?central:access(after,t.shelf)
    const eq=after.equipment.findIndex(e=>e.id===t.station)
    f.flows.push({kanban:true,id:after.hour+':kb:'+i,kind:'material',taskKey:t.key,employeeId:t.worker,
      itemId:t.item,qty:t.qty,unit:itemModel(t.item).unit,label:(t.refill?'Reposição · ':'Retirada · ')+itemModel(t.item).name,
      from:t.refill?central:shelf,to:t.refill?shelf:machinePoint(Math.max(0,eq),after),color:'#15998b'})
  })
  const productOutput:{product:GameState['products'][number]; qty:number; sold:number}[]=[];
  for(const p of before.products) {
    const price=p.price*(1-before.strategy.discount);
    const revenue=ledger.filter(l=>l.category==='venda'&&l.description.startsWith(`${p.sku} — mercado local (`)).reduce((a,l)=>a+l.amount,0);
    // Use recorded units so price changes cannot fabricate partial movements.
    const sold=after.lastCounterLots?.hour===after.hour
      ?after.lastCounterLots.lots.reduce((n,l)=>n+(l.productId===p.id?l.qty:0),0)
      :price>0?revenue/price:0;
    const dispatched=outbound.filter(s=>s.itemId===p.id).reduce((a,s)=>a+s.qty,0);
    const purchased=after.shipments.filter(s=>s.kind==='recebimento'&&s.itemId==='bem:'+p.id&&s.status==='concluido'&&knownShipments.get(s.id)?.status==='em_transito').reduce((n,s)=>n+s.qty,0);
    const qty=-purchased+(after.finishedGoods[p.id]??0)-(before.finishedGoods[p.id]??0)+sold+dispatched;
    productOutput.push({product:p,qty:positive(qty),sold});
    f.sold+=sold;
  }
  const sum=productOutput.reduce((a,p)=>a+p.qty,0);
  f.reconciled=Math.abs(sum-f.produced)<1e-5;
  if(f.reconciled) {

    for(const {product:p,qty,sold} of productOutput) {
      if(qty>1e-6) {
        const lots=after.lastProducedLots?.hour===after.hour?after.lastProducedLots.lots.filter(l=>l.productId===p.id):[];
        const portions=Math.abs(lots.reduce((n,l)=>n+l.qty,0)-qty)<1e-5?lots:[{id:undefined,qty,source:undefined,orderId:undefined,createdHour:undefined}];
        portions.forEach((lot,i)=>f.flows.push({id:`${after.hour}:p:${p.id}:${i}`,kind:'producao',label:p.name,itemId:p.id,qty:lot.qty,lotId:lot.id,source:lot.source,orderId:lot.orderId,createdHour:lot.createdHour,unit:'un.',from:machinePoint(Math.max(0,after.equipment.findIndex(e=>after.machineProducts?.[e.id]?.includes(p.id))),after),to:[17,3],color:'#00a79d'}));
        if(!transfers.some(t=>!t.refill&&t.key===p.id))for(const b of p.bom){
          const id=b.itemId;
          const i=after.equipment.findIndex(e=>after.machineProducts?.[e.id]?.includes(p.id));
          f.flows.push({id:`${after.hour}:m:${p.id}:${id}`,taskKey:p.id,kind:'material',label:itemModel(id).name,itemId:id,
            qty:qty*b.qty*(after.productionMaterialFactor ?? (1-techEffects(before).materialSaving)*(1+losses(after).scrap)),unit:itemModel(id).unit,
            from:routes.source(id),to:machinePoint(Math.max(0,i),after),color:'#e8aa42'});
        }
      }
      if(sold>1e-6) {
        const lots=after.lastCounterLots?.hour===after.hour?after.lastCounterLots.lots.filter(l=>l.productId===p.id):[];
        const portions=Math.abs(lots.reduce((n,l)=>n+l.qty,0)-sold)<1e-5?lots:[{id:undefined,qty:sold,source:undefined,orderId:undefined,createdHour:undefined}];
        portions.forEach((lot,i)=>f.flows.push({id:`${after.hour}:s:${p.id}:${i}`,kind:'venda',pickupTicket:'pickupTicket' in lot?lot.pickupTicket:undefined,label:p.name,itemId:p.id,qty:lot.qty,lotId:lot.id,source:lot.source,orderId:lot.orderId,createdHour:lot.createdHour,unit:'un.',from:FINISHED_ZONES.balcao,to:DOCKS[3].street,color:'#d39754',cargo:'balcao',dock:3,waypoints:dockExitPath(3,FINISHED_ZONES.balcao)}));
      }
    }
  }
  for(const s of after.shipments) {
    if(s.kind==='recebimento'&&s.status==='concluido'&&knownShipments.get(s.id)?.status==='em_transito') {
      if(s.itemId.startsWith('bem:')){
        const id=s.itemId.slice(4);
        f.flows.push({id:`${after.hour}:r:${s.id}`,kind:'recebimento',taskKey:s.id,label:after.products.find(p=>p.id===id)?.name??id,itemId:id,qty:s.qty,unit:'un.',from:DOCKS[1].point,to:[17,3],color:'#00a79d',dock:1,lotId:'MP-'+s.id,waypoints:[DOCKS[1].point,DOCKS[1].staging,[17,3]]});
        continue;
      }
      routes.receive(s.itemId,s.qty).forEach(({to,qty,toLevel},i)=>f.flows.push({id:`${after.hour}:r:${s.id}`+(i?':'+i:''),kind:'recebimento',taskKey:s.id,label:itemModel(s.itemId).name,itemId:s.itemId,qty,unit:itemModel(s.itemId).unit,from:DOCKS[1].point,to,toLevel,color:'#e8aa42',cargo:'insumo',dock:1,
        waypoints:toLevel===undefined?[DOCKS[1].point,DOCKS[1].staging,to]:
          [DOCKS[1].point,DOCKS[1].staging,[-10,7],[-10,to[1]+1.95],[to[0],to[1]+1.95],to]}));
    }
  }
  for(const s of outbound){
    const portions=s.lots?.length?s.lots:[{id:undefined,qty:s.qty}];
    portions.forEach((lot,i)=>f.flows.push({id:`${after.hour}:e:${s.id}:${i}`,kind:'entrega',contractId:s.contractId??undefined,label:s.description,itemId:s.itemId,qty:lot.qty,lotId:lot.id,unit:'un.',from:FINISHED_ZONES.contrato,to:DOCKS[2].street,color:'#548ddd',cargo:'contrato',dock:2,waypoints:dockExitPath(2,FINISHED_ZONES.contrato)}));
  }
  return f;
}
import { dayOff, atLunch,inShift,absent,staffedShift } from '../game/schedule';
export function employeePlace(state:GameState,index:number):{point:Point; working:boolean; sector:ViewId; task:string} {
 const e=state.employees[index];
 const eq=state.equipment.find(q=>q.id===e.station);
 if(dayOff(e,state.hour)) return {point:[-21,14],working:false,sector:'rh',task:absent(e,state.hour)?'Falta':'Folga'};
 const working=inShift(e,state.hour)||Boolean(eq&&isRunningNow(state,eq));
 const roleIndex=state.employees.slice(0,index).filter(p=>p.role===e.role).length;
 const offset=(roleIndex%4)*1.2;
 const bench=workshop(state)
 const lab=laboratoryPoint(state,roleIndex%Math.max(1,state.laboratories));
 if(!working) return {point:[-21+(index%7)*1.3,14+Math.floor(index/7)*1.1],working:false,sector:'rh',task:'Fora do turno'};
 if(e.life?.pause || atLunch(e,state.hour)){const seat=state.employees.slice(0,index).filter(p=>!dayOff(p,state.hour)&&(p.life?.pause||atLunch(p,state.hour))).length;return {point:[-18.5+(seat%4),13.25-Math.floor(seat/4)],working:true,sector:'rh',task:atLunch(e,state.hour)?'Intervalo no RH':'Descanso no RH'};}
 if(e.life?.training)return {point:[-17+offset,12],sector:'rh',task:'Em treinamento',working};
 if(e.role==='operador'&&eq) {const p=machinePoint(state.equipment.indexOf(eq),state);const slot=Math.max(0,eq.operators.indexOf(e.id));return {point:[p[0]+(slot-(eq.operators.length-1)/2)*.85,p[1]+1.65],working:true,sector:'producao',task:isRunningNow(state,eq)?'Na máquina':'Máquina parada'};}
 const inService=state.equipment.filter(q=>q.status==='manutencao');
 if(e.role==='manutencao'&&inService.length){const machine=inService[roleIndex%inService.length];const point=machinePoint(state.equipment.indexOf(machine),state);return {point:[point[0]+2.1,point[1]+.6],working:true,sector:'producao',task:'Revisão em curso'};}
 const targets:Record<RoleId,{point:Point;sector:ViewId;task:string}>={
 operador:{point:[-7+offset,6],sector:'producao',task:'Aguardando alocação'},
 almoxarife:{point:[-20+offset,3.8],sector:'estoque',task:'Almoxarifado'},
 manutencao:{point:[bench[0]+offset,bench[1]+1.4],sector:'producao',task:state.equipment.some(q=>q.status==='manutencao')?'Revisão em curso':'Apoio de manutenção'},
 gestorRH:{point:[-16.8+offset,11.4],sector:'rh',task:'Atendimento no RH'},
 supervisor:{point:[-4.5+offset,11.3],sector:'financas',task:'Administração e supervisão'},
 vendedor:{point:[10+offset,11.4],sector:'vendas',task:'Mesa comercial'},
 pesquisador:{point:[lab[0],lab[1]+1.4],sector:'pd',task:state.research?'Pesquisa em curso':'Aguardando projeto'},
 };
 const desk=state.administration?.work.find(w=>w.employee===e.id&&w.hour===state.hour)
 if(desk?.area==='sustentabilidade')return {point:[-6+offset,5],sector:'producao',task:'Inspeção ambiental',working}
 return {...targets[e.role],...(desk?{task:desk.title}:{}),working};
}
export function sectorSummary(s:GameState,id:ViewId) {
 switch(id){
 case 'estoque':{const {materialFree,positions:p}=storageAreas(s);return `Insumos · ${amount(Math.max(0,materialFree))} pts livres · Pallets ${p.occupied}/${p.slots}${p.floor?' · '+p.floor+' no piso':''}`}
  case 'producao':return `${s.equipment.filter(e=>isRunningNow(s,e)&&!equipmentReport(s,e).blocker).length} / ${s.equipment.length} ligadas`;
 case 'rh':return `${s.employees.length} ${s.employees.length===1?'pessoa':'pessoas'}`;
 case 'logistica':return `${s.shipments.filter(s=>s.status==='em_transito').length} cargas em trânsito`;
 case 'vendas':return `${pieces(finishedTotal(s))} un. prontas`;
 case 'pd':return `${s.laboratories} laboratórios`;
 case 'financas':return `${s.receivables.length} recebíveis`;
 default:return '';
 }
}
export function productionStatus(s:GameState,frame:Frame):string {
 if(s.paused)return 'Relógio pausado';
 if(!s.equipment.some(e=>isRunningNow(s,e)))return staffedShift(s)?'Linha parada':'Fora do turno';
 if(s.equipment.every(e=>equipmentReport(s,e).blocker))return 'Sem operador disponível';
 if(s.blockedInputs?.length&&!s.workingEquipment?.length)return 'Sem material · '+s.blockedInputs[0];
 if(frame.produced<=1e-6)return 'Ligada · sem saída nesta hora';
 return 'Produzindo';
}
export const amount=(x:number)=>x.toLocaleString('pt-BR',{maximumFractionDigits:2});

/** Complete pieces; legacy fractional balances remain in the saved economy. */
export const pieces=(x:number)=>Math.floor(Math.max(0,x)+1e-8).toLocaleString("pt-BR");
