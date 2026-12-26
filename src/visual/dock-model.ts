import {approach} from './annex'
import {floorObstacles,walkPath} from './walking'
import {roles,onDuty,type Job} from '../game/movement';
import type { GameState } from '../game/types';
import { dayOf, isDayShift, isRunningNow } from '../game/selectors';
import { allocateFinishedLots } from '../game/finished-goods';
import type { Flow, Frame, PendingSale, Point } from './model';
import { expeditionBays, expeditionPallets, palletForLot } from './expedition-model';
import { floorPlan } from './plant-layout';
import { DOCKS, FINISHED_ZONES, dockExitPath, palletApproach, palletTransferPath } from './dock-layout';

/** Uses the existing machine night shift; it does not create a logistics shift. */
export function dock3IsOpen(state:GameState):boolean {
  return state.employees.some(e=>roles.expedicao_balcao.includes(e.role)&&onDuty(state,e));
}
export interface FinishedAllocation {productId:string;contract:number;counter:number}
/** Same near-term reservation window and exclusivity as the original counter sales.
 * Allocation only partitions existing goods: no duplicated stock or new game rules. */
export function finishedAllocation(state:GameState):FinishedAllocation[]{
  const result=new Map<string,FinishedAllocation>();
  for(const lot of allocateFinishedLots(state)){
    const value=result.get(lot.productId)??{productId:lot.productId,contract:0,counter:0};
    if(lot.destination==='contrato')value.contract+=lot.qty;else value.counter+=lot.qty;
    result.set(lot.productId,value);
  }
  return [...result.values()];
}
export interface DockProjection {pending:PendingSale[];frame:Frame}
export function projectDockHour(before:GameState,after:GameState,raw:Frame,pending:readonly PendingSale[]):DockProjection {
  if(after.hour<=before.hour)return {pending:pending.map(p=>({...p})),frame:raw};
  const open=dock3IsOpen(after)||!!after.movement?.done.some(d=>d.job==='expedicao_balcao'),queue=pending.map(p=>({...p}));
  const flows:Flow[]=[];
  const beforePositions=expeditionPallets(before,pending);
  const beforeCrossAisle=floorPlan(before).productionNorth-.5,afterCrossAisle=floorPlan(after).productionNorth-.5;
  const waitingPoint=(lot:PendingSale)=>palletForLot(beforePositions,'aguardo',lot.productId,lot.lotId)?.point??DOCKS[3].staging;
  // Only transportation happens here. These quantities were sold and credited before.
  if(open){
    for(const lot of queue)flows.push({id:`${after.hour}:dock3:${lot.productId}:${lot.lotId??lot.soldAtHour}`,kind:'expedicao_balcao',lotId:lot.lotId,label:lot.label,itemId:lot.productId,qty:lot.qty,unit:'un.',from:waitingPoint(lot),to:DOCKS[3].street,waypoints:dockExitPath(3,waitingPoint(lot),beforeCrossAisle),color:'#d39754',cargo:'balcao',dock:3,stage:'saida'});
    queue.length=0;
  }
  // Resolve destinations against the final queue of this hour. Adding another
  // sale must not leave earlier movements pointing at a former floor address.
  if(!open)for(const flow of raw.flows.filter(f=>f.kind==='venda')){
    const held=queue.find(p=>p.productId===flow.itemId&&p.lotId===flow.lotId);
    if(held)held.qty+=flow.qty;else queue.push({productId:flow.itemId,label:flow.label,qty:flow.qty,soldAtHour:after.hour,...(flow.lotId?{lotId:flow.lotId}:{}),...(flow.source?{source:flow.source}:{}),...(flow.orderId?{orderId:flow.orderId}:{}),...(flow.createdHour!==undefined?{createdHour:flow.createdHour}:{})});
  }
  const afterPositions=expeditionPallets(after,queue);
  // A lot sold in its production hour still passes through a physical shelf.
  const occupied=new Set(afterPositions.map(p=>p.point.join(',')+':'+p.level));
  const free=expeditionBays(after).filter(b=>b.rackId).flatMap(b=>Array.from({length:b.levels},(_,level)=>({...b,level})))
    .filter(b=>!occupied.has(b.point.join(',')+':'+b.level));
  // Resolve splits by actual lot and owner. A contract may reserve an older
  // counter lot without producing anything in this hour.
  const old=allocateFinishedLots(before);
  const additions=allocateFinishedLots(after).filter(l=>l.contractId).map(l=>{
    const held=old.find(o=>o.id===l.id&&o.contractId===l.contractId)?.qty??0;
    return {...l,qty:Math.max(0,l.qty-held)};
  });
  for(const flow of raw.flows){
    if(flow.kind==='producao'){
      let remaining=flow.qty;
      for(const lot of additions.filter(l=>l.id===flow.lotId&&l.qty>0)){
        const qty=Math.min(remaining,lot.qty);
        if(!qty)break;
        const to=palletForLot(afterPositions,'contrato',flow.itemId,lot.id,lot.contractId)?.point??DOCKS[2].staging;
        flows.push({...flow,id:flow.id+':'+lot.contractId,contractId:lot.contractId,qty,to,waypoints:[flow.from,[flow.from[0],7],...palletApproach(to,afterCrossAisle)],cargo:'contrato',color:'#548ddd'});
        lot.qty-=qty;remaining-=qty;
      }
      if(remaining>0){
        const slot=palletForLot(afterPositions,'balcao',flow.itemId,flow.lotId)
          ??palletForLot(beforePositions,'balcao',flow.itemId,flow.lotId)??free.shift();
        const to=slot?.point??FINISHED_ZONES.balcao;
        flows.push({...flow,qty:remaining,toLevel:slot?.level,to,waypoints:[flow.from,[flow.from[0],7],...palletApproach(to,afterCrossAisle)],cargo:'balcao',color:'#cbab75'});
      }
    }else if(flow.kind==='venda'){
      const from=palletForLot(beforePositions,'balcao',flow.itemId,flow.lotId)?.point
        ??flows.find(l=>l.kind==='producao'&&l.lotId===flow.lotId&&l.cargo==='balcao')?.to??flow.from;
      if(open){
        const path=dockExitPath(3,from,beforeCrossAisle);
        path.splice(-3,3,DOCKS[3].staging,DOCKS[3].point,DOCKS[3].street);
        flows.push({...flow,from,stage:'saida',to:DOCKS[3].street,waypoints:path});
      }
      else{
        const to=palletForLot(afterPositions,'aguardo',flow.itemId,flow.lotId)?.point??DOCKS[3].staging;
        flows.push({...flow,from,stage:'aguardando',to,waypoints:palletTransferPath(from,to,beforeCrossAisle,afterCrossAisle)});
      }
    }else if(flow.kind==='entrega'){
      const from=palletForLot(beforePositions,'contrato',flow.itemId,flow.lotId,flow.contractId)?.point??DOCKS[2].staging;
      flows.push({...flow,from,waypoints:dockExitPath(2,from,beforeCrossAisle)});
    }else flows.push({...flow});
  }
  // Only a completed staging job can move reserved lots away from the racks.
  for(const task of after.movement?.done??[]){
    if(task.job!=='reserva')continue;
    const loaded=after.shipments.find(sh=>sh.departedAtHour===after.hour&&sh.contractId===task.key);
    const lots=loaded?.lots??allocateFinishedLots(after).filter(l=>l.contractId===task.key);
    for(const l of lots){
      const from=palletForLot(beforePositions,'contrato',l.productId,l.id,task.key)?.point
        ??palletForLot(beforePositions,'balcao',l.productId,l.id)?.point;
      const to=palletForLot(afterPositions,'contrato',l.productId,l.id,task.key)?.point??DOCKS[2].staging;
      if(from)flows.push({id:after.hour+':reserve:'+l.id+':'+task.key,kind:'reserva',label:'Reserva · '+task.label,itemId:l.productId,lotId:l.id,contractId:task.key,qty:l.qty,unit:'un.',from,to,waypoints:palletTransferPath(from,to,beforeCrossAisle,afterCrossAisle),color:'#548ddd',cargo:'contrato',dock:2});
      if(loaded){
        const exit=flows.find(f=>f.kind==='entrega'&&f.contractId===task.key&&f.lotId===l.id);
        if(exit){
          const transfer=flows.find(f=>f.kind==='reserva'&&f.contractId===task.key&&f.lotId===l.id);
          if(transfer)transfer.pickupId=exit.id;
          exit.from=to;exit.waypoints=dockExitPath(2,to,beforeCrossAisle);}
      }
    }
  }
  for(const flow of flows){
    const match=(point:number[])=>(p:typeof beforePositions[number])=>p.point[0]===point[0]&&p.point[1]===point[1]&&p.lot.id===flow.lotId;
    if(flow.kind==='producao')flow.toLevel??=afterPositions.find(match(flow.to))?.level;
    if(flow.kind==='reserva'||flow.kind==='venda')flow.fromLevel=beforePositions.find(match(flow.from))?.level??
      flows.find(f=>f.kind==='producao'&&f.lotId===flow.lotId&&f.to===flow.from)?.toLevel;
  }
  // Keep the shelf occupied during the gap between storage and pickup.
  for(const flow of flows)if(flow.kind==='producao'&&flow.cargo==='balcao'&&flow.toLevel!==undefined){
    const sold=flows.find(f=>f.kind==='venda'&&f.itemId===flow.itemId&&f.lotId===flow.lotId&&
      f.from[0]===flow.to[0]&&f.from[1]===flow.to[1]);
    if(sold&&!palletForLot(afterPositions,'balcao',flow.itemId,flow.lotId))flow.pickupId=sold.id;
  }
  const order:Job[]=['recebimento','reserva','entrega','material','producao','venda','expedicao_balcao'];
  // Preserve the engine's arrival order, including multi-pallet shipments.
  const booked=(f:Flow)=>after.movement?.done.findIndex(t=>
    (!f.pickupTicket||f.pickupTicket===t.pickupTicket)&&t.job===(f.kind==='venda'?'expedicao_balcao':f.kind)&&t.key===(f.taskKey??f.contractId??f.itemId))??-1;
  flows.sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind)||
    (['recebimento','entrega','venda'].includes(a.kind)?booked(a)-booked(b):0));
  const obstacles=flows.some(f=>f.kanban)?floorObstacles(after):[]
  for(const flow of flows){
    if(flow.kanban){
      const refill=flow.taskKey?.startsWith('kanban-')
      const start:Point=refill?[flow.from[0],flow.from[1]+1.28]:flow.from
      const end:Point=refill?flow.to:[flow.to[0],flow.to[1]+1.65]
      flow.waypoints=walkPath(start,end,obstacles)
    }
    if(flow.kind!=='recebimento'&&(Math.abs(flow.from[0])>=35||Math.abs(flow.to[0])>=35)){
      const start=approach(before,flow.from),end=approach(after,flow.to)
      const a:Point[]=start.length?[flow.from,...start.reverse()]:[flow.from,[flow.from[0],7]]
      const b:Point[]=end.length?[...end,flow.to]:flow.dock&&flow.stage==='saida'?[DOCKS[flow.dock].staging,DOCKS[flow.dock].point,flow.to]:[[flow.to[0],7],flow.to]
      flow.waypoints=[...a,...b]
    }
    const job=flow.kind==='venda'?'expedicao_balcao':flow.kind;
    const task=after.movement?.done.find(t=>(!flow.pickupTicket||flow.pickupTicket===t.pickupTicket)&&(!flow.kanban||t.employeeId===flow.employeeId)&&t.job===job&&t.key===(flow.taskKey??flow.contractId??flow.itemId));
    const legacy=flow.kind==='expedicao_balcao'?after.employees.find(e=>roles.expedicao_balcao.includes(e.role)&&onDuty(after,e)):undefined;
    flow.employeeId=task?.employeeId??legacy?.id;
    flow.worker=task?.name??legacy?.name;
  }
  return {pending:queue,frame:{...raw,flows,pendingSales:queue,dispatchOpen:open}};
}
export function engineSaveFingerprint(state:GameState):string {
  return JSON.stringify([state.hour,state.totalProduced,state.cash,state.ledger[state.ledger.length-1]?.id??null,state.finishedGoods,state.employees.map(e=>e.id)]);
}
export function encodeDockCheckpoint(state:GameState,pending:readonly PendingSale[]):string {
  return JSON.stringify({version:1,fingerprint:engineSaveFingerprint(state),pending});
}
export function decodeDockCheckpoint(state:GameState,raw:string|null):PendingSale[]{
  if(!state.persistenceEnabled||!raw)return [];
  try{
    const d=JSON.parse(raw);
    if(d.version!==1||d.fingerprint!==engineSaveFingerprint(state)||!Array.isArray(d.pending))return [];
    if(!d.pending.every((p:PendingSale)=>typeof p.productId==='string'&&typeof p.label==='string'&&Number.isFinite(p.qty)&&p.qty>0&&Number.isFinite(p.soldAtHour)&&p.soldAtHour<=state.hour&&state.products.some(product=>product.id===p.productId)))return [];
    return d.pending.map((p:PendingSale)=>({...p}));
  }catch{return [];}
}
