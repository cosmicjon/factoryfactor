import type { GameState } from './types';
import { openOrders } from './workforce';

export interface FinishedLot {
  id: string;
  productId: string;
  qty: number;
  createdHour: number;
  source: 'automatico' | 'ordem' | 'saldo';
  orderId?: string;
  quality: number;
}
export interface LotPortion extends FinishedLot {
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

/** Partition each lot once, by deadline and client, then send the remainder to
 * counter stock. Neither reservations nor sold waiting goods create inventory. */
export function allocateFinishedLots(state: GameState): LotPortion[] {
  const today=Math.floor(state.hour/24)+1;
  const lots=finishedLots(state), portions:LotPortion[]=[];
  const contracts=state.contracts.filter(c=>c.status==='ativo').sort((a,b)=>a.nextDueDay-b.nextDueDay||a.id.localeCompare(b.id));
  const need=new Map(contracts.map(c=>[c.id,Math.ceil(c.unitsPerDelivery)]));
  for(const lot of lots){
    let remaining=lot.qty;
    for(const c of contracts){
      if(c.productId!==lot.productId||c.nextDueDay-today>2)continue;
      const qty=Math.min(remaining,need.get(c.id)??0);
      if(qty>0){portions.push({...lot,qty,destination:'contrato',contractId:c.id});remaining-=qty;need.set(c.id,(need.get(c.id)??0)-qty);}
    }
    if(remaining>0){
      const exclusive=contracts.find(c=>c.productId===lot.productId&&c.kind==='exclusivo');
      portions.push({...lot,qty:remaining,destination:exclusive?'contrato':'balcao',contractId:exclusive?.id});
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
  return allocateFinishedLots(state).filter(l=>l.productId===productId&&(l.destination==='balcao'||l.contractId===contractId)).reduce((n,l)=>n+l.qty,0);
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
  const available=allocateFinishedLots(state).filter(l=>l.productId===productId&&(destination==='balcao'?l.destination==='balcao':l.destination==='balcao'||l.contractId===contractId));
  if(available.reduce((n,l)=>n+l.qty,0)<qty)return [];
  let remaining=qty;const taken:LotPortion[]=[];
  for(const lot of available){
    const n=Math.min(remaining,lot.qty);if(n<=0)continue;
    taken.push({...lot,qty:n,destination,contractId});
    state.finishedLots!.find(l=>l.id===lot.id)!.qty-=n;
    remaining-=n;if(!remaining)break;
  }
  state.finishedLots=state.finishedLots!.filter(l=>l.qty>0);
  state.finishedGoods[productId]-=qty;
  return taken;
}
