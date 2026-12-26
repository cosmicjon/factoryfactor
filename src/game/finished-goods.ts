import {staged} from './movement';
import type { Contract, GameState } from './types';
import { openOrders } from './workforce';

export interface FinishedLot {
  id: string;
  productId: string;
  qty: number;
  createdHour: number;
  source: 'automatico' | 'ordem' | 'saldo' | 'mercado';
  orderId?: string;
  quality: number;
}
export interface LotPortion extends FinishedLot {
  pickupTicket?:number;
  destination: 'contrato' | 'balcao';
  contractId?: string;
}
export interface ProductPackaging {
  label: string;
  shape: 'box' | 'cabinet' | 'crate';
  unitsPerPack: number;
  packsPerPallet: number;
  color: string;
}
export function productPackaging(productId: string): ProductPackaging {
  if (productId === 'sup-100') return {label:'Caixa de suportes',shape:'box',unitsPerPack:10,packsPerPallet:4,color:'#cb9e63'};
  if (productId === 'gab-200') return {label:'Gabinete protegido',shape:'cabinet',unitsPerPack:1,packsPerPallet:4,color:'#91abb7'};
  if (productId === 'red-300') return {label:'Caixote de redutores',shape:'crate',unitsPerPack:2,packsPerPallet:4,color:'#809a86'};
  return {label:'Caixa identificada',shape:'box',unitsPerPack:5,packsPerPallet:4,color:'#baab83'};
}
export const wholeUnits = (qty: number) => Number.isFinite(qty) ? Math.max(0, Math.floor(qty + 1e-8)) : 0;

/** Old saves retain their monetary and fractional balances. Only complete units
 * enter physical lots. A read-only projection also handles imports without lots. */
export function finishedLots(state: GameState): FinishedLot[] {
  const remaining = Object.fromEntries(Object.entries(state.finishedGoods).map(([id,qty])=>[id,wholeUnits(qty)]));
  const lots: FinishedLot[] = [];
  for (const lot of state.finishedLots ?? []) {
    const qty = Math.min(remaining[lot.productId] ?? 0, wholeUnits(lot.qty));
    if (!qty) continue;
    lots.push({...lot,qty}); remaining[lot.productId] -= qty;
  }
  for (const [productId,qty] of Object.entries(remaining)) if(qty>0) {
    const id=`saldo-${productId}-${state.hour}`;
    const existing=lots.find(l=>l.id===id);
    if(existing)existing.qty+=qty;
    else lots.push({id,productId,qty,createdHour:state.hour,source:'saldo',quality:state.finishedQuality});
  }
  return lots.sort((a,b)=>a.createdHour-b.createdHour||a.id.localeCompare(b.id));
}
export function syncFinishedLots(state: GameState): void { state.finishedLots=finishedLots(state); }

export function inTransit(s:GameState,id:string){
  return s.shipments.filter(sh=>sh.kind==='entrega'&&sh.contractId===id&&sh.status==='em_transito');
}
export function needsDispatch(s:GameState,c:Contract){
  return c.status==='ativo'&&c.deliveriesDone+inTransit(s,c.id).length<c.deliveriesTotal;
}
export function contractStage(s:GameState,c:Contract){
  if(c.status==='concluido')return 'Entregue';
  if(c.status!=='ativo')return 'Rompido';
  if(!needsDispatch(s,c))return 'Em trânsito';
  const held=contractStock(s,c.productId,c.id);
  return held>=c.unitsPerDelivery&&staged(s,c.id)?'Na doca':held?'Reservado':'Em produção';
}
// v2 credited dispatches immediately. Reverse only outstanding credits once.
export function migrateDispatches(s:GameState){
  for(const sh of s.shipments){
    if(sh.kind!=='entrega'||sh.status!=='em_transito'||sh.pendingReceipt)continue;
    const c=s.contracts.find(c=>c.id===sh.contractId);
    sh.pendingReceipt=true;
    if(!c||!c.deliveriesDone)continue;
    c.deliveriesDone--;
    s.deliveryRecord.onTime=Math.max(0,s.deliveryRecord.onTime-1);
    if(c.status!=='concluido')continue;
    c.status='ativo';
    s.contractsCompleted=Math.max(0,s.contractsCompleted-1);
    const rel=s.clientRelations?.find(r=>r.clientId===c.clientId);
    if(rel)rel.contractsDone=Math.max(0,rel.contractsDone-1);
    s.reputation=Math.max(0,s.reputation-1.2);
  }
  return s;
}

/** Partition each lot once, by deadline and client, then send the remainder to
 * counter stock. Neither reservations nor sold waiting goods create inventory. */
export function allocateFinishedLots(state: GameState): LotPortion[] {
  const today=Math.floor(state.hour/24)+1;
  const lots=finishedLots(state), portions:LotPortion[]=[];
  const contracts=state.contracts.filter(c=>needsDispatch(state,c)).sort((a,b)=>a.nextDueDay-b.nextDueDay||a.id.localeCompare(b.id));
  const need=new Map(contracts.map(c=>[c.id,Math.ceil(c.unitsPerDelivery)]));
  for(const lot of lots){
    let remaining=lot.qty;
    for(const c of contracts){
      if(c.productId!==lot.productId||(c.nextDueDay-today>2&&c.kind!=='exclusivo'))continue;
      const qty=Math.min(remaining,need.get(c.id)??0);
      if(qty>0){portions.push({...lot,qty,destination:'contrato',contractId:c.id});remaining-=qty;need.set(c.id,(need.get(c.id)??0)-qty);}
    }
    if(remaining>0){
      const exclusive=contracts.find(c=>c.productId===lot.productId&&c.kind==='exclusivo');
      portions.push({...lot,qty:remaining,destination:exclusive?'contrato':'balcao'});
    }
  }
  const merged=new Map<string,LotPortion>();
  for(const p of portions){const key=`${p.id}:${p.destination}:${p.contractId??''}`;const old=merged.get(key);if(old)old.qty+=p.qty;else merged.set(key,p);}
  return [...merged.values()];
}
export function counterStock(state:GameState,productId:string):number {
  return allocateFinishedLots(state).filter(l=>l.productId===productId&&l.destination==='balcao').reduce((n,l)=>n+l.qty,0);
}
export function contractStock(state:GameState,productId:string,contractId:string):number {
  return allocateFinishedLots(state).filter(l=>l.productId===productId&&l.contractId===contractId).reduce((n,l)=>n+l.qty,0);
}

/** One automatic batch per product/day, or one batch per manufacturing order.
 * If an hour crosses orders, output is split before the orders are credited. */
export function receiveFinished(state:GameState,productId:string,qty:number,quality:number):void {
  if(!Number.isInteger(qty)||qty<=0)return;
  syncFinishedLots(state);
  let remaining=qty;
  const chunks:{qty:number;orderId?:string}[]=[];
  for(const o of openOrders(state).filter(o=>o.productId===productId)){
    const n=Math.min(remaining,Math.ceil(o.quantity-o.produced));
    if(n>0){chunks.push({qty:n,orderId:o.id});remaining-=n;}
    if(!remaining)break;
  }
  if(remaining)chunks.push({qty:remaining});
  state.lastProducedLots ??= {hour:state.hour,lots:[]};
  for(const chunk of chunks){
    const id=chunk.orderId?`L-${chunk.orderId}`:`A-${Math.floor(state.hour/24)+1}-${productId}`;
    state.lastProducedLots.lots.push({id,productId,qty:chunk.qty,createdHour:state.hour,source:chunk.orderId?'ordem':'automatico',orderId:chunk.orderId,quality});
    const existing=state.finishedLots!.find(l=>l.id===id);
    if(existing){existing.quality=(existing.quality*existing.qty+quality*chunk.qty)/(existing.qty+chunk.qty);existing.qty+=chunk.qty;}
    else state.finishedLots!.push({id,productId,qty:chunk.qty,createdHour:state.hour,source:chunk.orderId?'ordem':'automatico',orderId:chunk.orderId,quality});
  }
  state.finishedGoods[productId]=(state.finishedGoods[productId]??0)+qty;
}

/** FIFO, with reservations for other clients protected. A sale/dispatch either
 * withdraws every requested complete unit or leaves both totals and lots intact. */
export function withdrawFinished(state:GameState,productId:string,qty:number,destination:'balcao'|'contrato',contractId?:string):LotPortion[] {
  if(!Number.isInteger(qty)||qty<=0)return [];
  syncFinishedLots(state);
  const available=allocateFinishedLots(state).filter(l=>l.productId===productId&&(destination==='balcao'?l.destination==='balcao':!!contractId&&l.contractId===contractId));
  if(available.reduce((n,l)=>n+l.qty,0)<qty)return [];
  let remaining=qty;const taken:LotPortion[]=[];
  for(const lot of available){
    const n=Math.min(remaining,lot.qty);if(n<=0)continue;
    taken.push({...lot,qty:n,destination,...(contractId?{contractId}:{})});
    state.finishedLots!.find(l=>l.id===lot.id)!.qty-=n;
    remaining-=n;if(!remaining)break;
  }
  state.finishedLots=state.finishedLots!.filter(l=>l.qty>0);
  state.finishedGoods[productId]-=qty;
  return taken;
}
