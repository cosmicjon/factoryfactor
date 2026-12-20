import type { GameState } from '../game/types';
import { dayOf, isDayShift, isRunningNow } from '../game/selectors';
import { allocateFinishedLots } from '../game/finished-goods';
import type { Flow, Frame, PendingSale } from './model';
import { expeditionPallets, palletForLot } from './expedition-model';
import { floorPlan } from './plant-layout';
import { DOCKS, FINISHED_ZONES, dockExitPath, palletApproach, palletTransferPath } from './dock-layout';

/** Uses the existing machine night shift; it does not create a logistics shift. */
export function dock3IsOpen(state:GameState):boolean {
  return isDayShift(state.hour)||state.equipment.some(eq=>isRunningNow(state,eq));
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
  const open=dock3IsOpen(after),queue=pending.map(p=>({...p}));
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
        const to=palletForLot(afterPositions,'balcao',flow.itemId,flow.lotId)?.point??FINISHED_ZONES.balcao;
        flows.push({...flow,qty:remaining,to,waypoints:[flow.from,[flow.from[0],7],...palletApproach(to,afterCrossAisle)],cargo:'balcao',color:'#cbab75'});
      }
    }else if(flow.kind==='venda'){
      const from=palletForLot(beforePositions,'balcao',flow.itemId,flow.lotId)?.point??flow.from;
      if(open)flows.push({...flow,from,stage:'saida',to:DOCKS[3].street,waypoints:dockExitPath(3,from,beforeCrossAisle)});
      else{
        const to=palletForLot(afterPositions,'aguardo',flow.itemId,flow.lotId)?.point??DOCKS[3].staging;
        flows.push({...flow,from,stage:'aguardando',to,waypoints:palletTransferPath(from,to,beforeCrossAisle,afterCrossAisle)});
      }
    }else if(flow.kind==='entrega'){
      const from=palletForLot(beforePositions,'contrato',flow.itemId,flow.lotId,flow.contractId)?.point??DOCKS[2].staging;
      flows.push({...flow,from,waypoints:dockExitPath(2,from,beforeCrossAisle)});
    }else flows.push(flow);
  }
  for(const l of additions.filter(l=>l.qty>0)){
    const from=palletForLot(beforePositions,'balcao',l.productId,l.id)?.point;
    const to=palletForLot(afterPositions,'contrato',l.productId,l.id,l.contractId)?.point;
    if(from&&to)flows.push({id:after.hour+':reserve:'+l.id+':'+l.contractId,kind:'reserva',label:'Reserva · Doca 2',itemId:l.productId,lotId:l.id,contractId:l.contractId,qty:l.qty,unit:'un.',from,to,waypoints:palletTransferPath(from,to,beforeCrossAisle,afterCrossAisle),color:'#548ddd',cargo:'contrato',dock:2});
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
