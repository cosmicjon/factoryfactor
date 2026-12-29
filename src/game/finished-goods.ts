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
  /** The whole physical lot stays with this buyer, including any undelivered remainder. */
  exclusiveContractId?: string;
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
    const copy={...lot,qty};
    if(copy.exclusiveContractId&&!state.contracts.some(c=>c.id===copy.exclusiveContractId&&
      c.productId===copy.productId&&c.status==='ativo'&&c.kind==='exclusivo'))delete copy.exclusiveContractId;
    lots.push(copy); remaining[lot.productId] -= qty;
  }
  for (const [productId,qty] of Object.entries(remaining)) if(qty>0) {
    const id=`saldo-${productId}-${state.hour}`;
    const existing=lots.find(l=>l.id===id);
    if(existing)existing.qty+=qty;
    else lots.push({id,productId,qty,createdHour:state.hour,source:'saldo',quality:state.finishedQuality});
  }
  return lots.sort((a,b)=>a.createdHour-b.createdHour||a.id.localeCompare(b.id));
}
export function syncFinishedLots(state: GameState): void {
  const lots=finishedLots(state);
  if(state.contracts.some(c=>c.kind==='exclusivo'&&needsDispatch(state,c)))partition(state,lots);
  state.finishedLots=lots;
}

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

/** Only copies from finishedLots enter this function. A read never changes a save.
 * contractId identifies the next shipment, exclusiveContractId the entire lot. */
function partition(state:GameState,lots:FinishedLot[]):LotPortion[]{
  const today=Math.floor(state.hour/24)+1;
  const contracts=state.contracts.filter(c=>needsDispatch(state,c)&&
    (c.kind==='exclusivo'||c.nextDueDay<=today+2))
    .sort((a,b)=>Number(!!state.movement?.staged[b.id])-Number(!!state.movement?.staged[a.id])
      ||a.nextDueDay-b.nextDueDay||Number(a.kind==='exclusivo')-Number(b.kind==='exclusivo')
      ||a.id.localeCompare(b.id));
  const portions:LotPortion[]=[];
  const free=lots.map(l=>l.qty);
  // Honor existing ownership even when another buyer now has an earlier deadline.
  for(const c of contracts){
    let need=Math.ceil(c.unitsPerDelivery);
    const take=(i:number)=>{
      const lot=lots[i],qty=Math.min(need,free[i]);
      if(!qty)return;
      if(c.kind==='exclusivo')lot.exclusiveContractId=c.id;
      portions.push({...lot,qty,destination:'contrato',contractId:c.id});
      free[i]-=qty;
      need-=qty;
    };
    for(let i=0;i<lots.length&&need>0;i++)
      if(lots[i].exclusiveContractId===c.id&&lots[i].productId===c.productId)take(i);
    for(let i=0;i<lots.length&&need>0;i++){
      const lot=lots[i];
      if(lot.productId!==c.productId||lot.exclusiveContractId)continue;
      if(c.kind==='exclusivo'&&free[i]!==lot.qty)continue;
      take(i);
    }
  }
  lots.forEach((lot,i)=>{
    if(free[i])portions.push({...lot,qty:free[i],destination:lot.exclusiveContractId?'contrato':'balcao'});
  });
  return portions;
}
export function allocateFinishedLots(state:GameState):LotPortion[]{
  return partition(state,finishedLots(state));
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
  const chunks:{qty:number;orderId?:string;exclusiveContractId?:string}[]=[];
  for(const o of openOrders(state).filter(o=>o.productId===productId)){
    const n=Math.min(remaining,Math.ceil(o.quantity-o.produced));
    if(n>0){chunks.push({qty:n,orderId:o.id});remaining-=n;}
    if(!remaining)break;
  }
  // Keep automatic production for different buyers and the counter in separate batches.
  if(remaining&&state.contracts.some(c=>c.kind==='exclusivo'&&c.productId===productId&&needsDispatch(state,c))){
    const held=allocateFinishedLots(state);
    let regular=0;
    for(const c of state.contracts.filter(c=>c.productId===productId&&needsDispatch(state,c))
      .sort((a,b)=>a.nextDueDay-b.nextDueDay||a.id.localeCompare(b.id))){
      if(c.kind!=='exclusivo'&&c.nextDueDay>Math.floor(state.hour/24)+3)continue;
      const reserved=held.reduce((n,l)=>n+(l.contractId===c.id?l.qty:0),0);
      const n=Math.min(remaining,Math.ceil(c.unitsPerDelivery)-reserved);
      if(c.kind!=='exclusivo')regular+=n;
      else if(n>0)chunks.push({qty:n,exclusiveContractId:c.id});
      remaining-=n;
      if(!remaining)break;
    }
    remaining+=regular;
  }
  if(remaining)chunks.push({qty:remaining});
  state.lastProducedLots ??= {hour:state.hour,lots:[]};
  for(const chunk of chunks){
    const base=chunk.orderId?`L-${chunk.orderId}`:`A-${Math.floor(state.hour/24)+1}-${productId}`;
    const owner=chunk.exclusiveContractId;
    let id=owner?base+'-C-'+owner:base;
    if(!chunk.orderId&&!owner){
      let suffix=0;
      while(state.finishedLots!.some(l=>l.id===id&&l.exclusiveContractId))id=base+'-livre-'+(++suffix);
    }
    const link=owner?{exclusiveContractId:owner}:{};
    state.lastProducedLots.lots.push({...link,id,productId,qty:chunk.qty,createdHour:state.hour,source:chunk.orderId?'ordem':'automatico',orderId:chunk.orderId,quality});
    const existing=state.finishedLots!.find(l=>l.id===id);
    if(existing){existing.quality=(existing.quality*existing.qty+quality*chunk.qty)/(existing.qty+chunk.qty);existing.qty+=chunk.qty;}
    else state.finishedLots!.push({...link,id,productId,qty:chunk.qty,createdHour:state.hour,source:chunk.orderId?'ordem':'automatico',orderId:chunk.orderId,quality});
  }
  state.finishedGoods[productId]=(state.finishedGoods[productId]??0)+qty;
  if(state.contracts.some(c=>c.kind==='exclusivo'&&needsDispatch(state,c)))syncFinishedLots(state);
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
