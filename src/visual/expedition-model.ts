import {staged} from '../game/movement';
import { floorPlan, RACK_STREET_X } from './plant-layout';
import { RACK_LEVELS } from '../game/storage-expansion';
import type { GameState } from '../game/types';
import { allocateFinishedLots, productPackaging, wholeUnits, type FinishedLot } from '../game/finished-goods';
import type { PendingSale } from './model';

export type ExpeditionZone='contrato'|'balcao'|'aguardo';
export const EXPEDITION_ZONES = {
  contrato:{label:'Reservado · contratos',color:'#548ddd',x:13},
  balcao:{label:'Estoque Balcão',color:'#bd864b',x:17},
  aguardo:{label:'Vendido · aguardo',color:'#be8cce',x:21},
};
export interface ExpeditionLot extends FinishedLot {zone:ExpeditionZone;contractId?:string;client?:string;pallets:number;packs:number}
export interface PalletPosition {id:string;lot:ExpeditionLot;qty:number;pallets:number;point:[number,number];level:number;rackId?:string;overflowLots?:ExpeditionLot[]}
export function expeditionLots(state:GameState,pending:readonly PendingSale[]=[]):ExpeditionLot[]{
  const lots:ExpeditionLot[]=allocateFinishedLots(state).map(l=>({...l,zone:l.destination,client:state.contracts.find(c=>c.id===l.contractId)?.client,pallets:0,packs:0}));
  for(const [i,p] of pending.entries())if(wholeUnits(p.qty))lots.push({id:p.lotId??`aguardo-${p.productId}-${p.soldAtHour}-${i}`,productId:p.productId,qty:wholeUnits(p.qty),createdHour:p.createdHour??p.soldAtHour,source:p.source??'saldo',orderId:p.orderId,quality:0,zone:'aguardo',pallets:0,packs:0});
  return lots.map(l=>{
    const pack=productPackaging(l.productId);
    return {...l,packs:Math.ceil(l.qty/pack.unitsPerPack),pallets:Math.ceil(l.qty/(pack.unitsPerPack*pack.packsPerPallet))};
  });
}
export interface PalletBay {point:[number,number];levels:number;rackId?:string}
/** Four central streets contain the fixed racks and floor waiting bays. Only
 * purchased rack bays expose upper levels; stock alone cannot create shelving. */
export function expeditionBays(state:GameState):PalletBay[]{
  const plan=floorPlan(state),bays:PalletBay[]=[];
  const right=plan.logisticsAreas[0],[x,z]=right.center,[width,depth]=right.size;
  for(let zz=z+depth/2-1.5;zz>=z-depth/2+1.05;zz-=2.4)
    for(let xx=x-width/2+1.2;xx<=x+width/2-1.05;xx+=2.4)bays.push({point:[xx,zz],levels:1});
  // The modular editor owns the addresses, including inherited and annex racks.
  for(const rack of plan.palletRacks)for(const point of rack.bays)
    bays.push({point,levels:RACK_LEVELS,rackId:rack.id});
  for(let row=0;;row++){
    const front=plan.productionNorth-3.4-row*6;if(front<plan.north+2.45)break;
    for(const zz of [front,front-2.4])if(zz>=plan.north+2.45){
      for(const xx of RACK_STREET_X){
        if(!plan.palletRacks.some(r=>Math.abs(r.point[0]-xx)<1.9&&Math.abs(r.point[1]-zz)<3.4))
          bays.push({point:[xx,zz],levels:1});
      }
    }
  }
  return bays;
}
export function expeditionAddresses(state:GameState):[number,number][]{return expeditionBays(state).map(b=>b.point);}
/** Each destination receives distinct bays. Excessive fragmentation uses an
 * explicit summary with an exact manifest, without drawing more structures. */
export function expeditionPallets(state:GameState,pending:readonly PendingSale[]=[]):PalletPosition[]{
  const lots=expeditionLots(state,pending),positions:PalletPosition[]=[];
  const bays=expeditionBays(state),claimed=new Set<string>();
  if(!bays.length)return positions;
  // Spread the first layer across racks and lots before stacking.
  const racks=floorPlan(state).palletRacks
  const byPlant=new Map<number,typeof racks>()
  for(const rack of racks){
    const x=rack.point[0],plant=Math.abs(x)<27?0:Math.sign(x)*(1+Math.floor((Math.abs(x)-35)/24))
    const list=byPlant.get(plant)??[]
    list.push(rack);byPlant.set(plant,list)
  }
  const rank=new Map<string,number>()
  for(let side=0;side<2;side++)for(let i=0;i<racks.length;i++)for(const list of byPlant.values()){
    const addr=list[i]?.bays[side]
    if(addr)rank.set(addr.join(','),rank.size)
  }
  const groups=(['contrato','aguardo','reservado','balcao'] as const).map(area=>{
    const zone=area==='reservado'?'contrato':area;
    const selected=lots.filter(l=>l.zone===zone&&(zone!=='contrato'||
      (area==='contrato')===Boolean(l.contractId&&staged(state,l.contractId))));
    const target=area==='aguardo'?[23,5]:area==='contrato'?[23,-6]:[1,-5];
    const ordered=bays.filter(b=>area==='contrato'?(!b.rackId&&b.point[0]>=12&&b.point[1]<0):
      area==='aguardo'?(!b.rackId&&b.point[0]>=12&&b.point[1]>=0):true).sort((a,b)=>
      (area==='balcao'||area==='reservado'?Number(Boolean(b.rackId))-Number(Boolean(a.rackId)):0)||
      (a.rackId&&b.rackId?(rank.get(a.point.join(','))??0)-(rank.get(b.point.join(','))??0):0)||
      Math.hypot(a.point[0]-target[0],a.point[1]-target[1])-Math.hypot(b.point[0]-target[0],b.point[1]-target[1]));
    return {zone,lots:selected,need:selected.reduce((n,l)=>n+l.pallets,0),capacity:0,bays:[] as PalletBay[],ordered};
  }).filter(group=>group.lots.length);
  const assign=(group:typeof groups[number])=>{
    while(group.ordered.length){
      const bay=group.ordered.shift()!,key=bay.point.join(',');if(claimed.has(key))continue;
      claimed.add(key);group.bays.push(bay);group.capacity+=bay.rackId?1:bay.levels;return true;
    }
    return false;
  };
  // Every destination keeps a bay even in overloaded legacy saves.
  groups.forEach(assign);
  while(claimed.size<bays.length){
    const next=groups.filter(g=>g.capacity<g.need).sort((a,b)=>a.capacity/a.need-b.capacity/b.need)[0];
    if(!next)break;
    if(!assign(next))next.need=next.capacity;
  }
  for(const group of groups){
    const {zone,lots:selected}=group;
    const addresses=Array.from({length:RACK_LEVELS},(_,level)=>group.bays.filter(b=>level<b.levels).map(({point,rackId})=>({point,level,...(rackId?{rackId}:{})}))).flat().sort((a,b)=>Number(!!b.rackId)-Number(!!a.rackId));
    let cursor=0;
    for(let i=0;i<selected.length;i++){
      const lot=selected[i];
      const pack=productPackaging(lot.productId),capacity=pack.unitsPerPack*pack.packsPerPallet;
      let qty=lot.qty;
      while(qty>0){
        const address=addresses[cursor++];
        if(cursor===addresses.length&&(qty>capacity||i<selected.length-1)){
          const overflowLots=[{...lot,qty,packs:Math.ceil(qty/pack.unitsPerPack),pallets:Math.ceil(qty/capacity)},...selected.slice(i+1)];
          positions.push({id:`${zone}:rack-summary`,lot,qty:overflowLots.reduce((n,l)=>n+l.qty,0),pallets:overflowLots.reduce((n,l)=>n+l.pallets,0),...address,overflowLots});
          i=selected.length;break;
        }
        const units=Math.min(qty,capacity);
        positions.push({id:`${zone}:${lot.contractId??''}:${lot.id}:${cursor}`,lot,qty:units,pallets:1,...address});
        qty-=units;
      }
    }
  }
  return positions;
}

/** Includes the exact manifest of a condensed rack when locating a movement. */
export function palletForLot(positions:readonly PalletPosition[],zone:ExpeditionZone,productId:string,lotId?:string,contractId?:string):PalletPosition|undefined{
  return positions.find(p=>p.lot.zone===zone&&(p.overflowLots??[p.lot]).some(l=>l.productId===productId&&(!lotId||l.id===lotId)&&(!contractId||l.contractId===contractId)));
}
export const lotName=(lot:Pick<FinishedLot,'id'|'source'|'orderId'|'createdHour'>)=>lot.source==='mercado'?'Compra · '+lot.id:lot.source==='ordem'?`Lote ${lot.orderId}`:lot.source==='automatico'?`Automático · dia ${Math.floor(lot.createdHour/24)+1}`:'Saldo anterior';
