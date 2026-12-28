import type { GameState } from './types';
import { inventory, capacityOf, home, plot, type Cell } from './modular';
import { itemModel } from './content';
import { propertyModel } from './properties';
import {MIXED_SLOTS,palletRackCount,RACK_LEVELS,RACK_BAYS,RACK_CAPACITY} from './storage-expansion'
import { finishedLots, allocateFinishedLots, productPackaging, receiveFinished } from './finished-goods';
import { staged } from './movement';

export function fixedSpace(s: GameState) {
  return s.properties.reduce(
    (sum, p) => sum + Math.max(0, propertyModel(p.propertyId).capacity - 300),
    0,
  );
}
export const fixedCount = (s: GameState) => Math.ceil(fixedSpace(s) / 150);
const bonus = (s: GameState) => (s.employees.some((e) => e.role === 'almoxarife') ? 1.15 : 1);
const component = (id: string) => itemModel(id).category === 'componente' || id === 'lubrificante';
// Old saves can retain stale picking balances. Never display more than stock.
export function physicalKanban(s:GameState,n=inventory(s).filter(c=>c.k==='shelf').length){
  const left=new Map(s.stock.map(l=>[l.itemId,l.qty]));
  return Array.from({length:n},(_,i)=>{
    const bin:Record<string,number>={};
    for(const [id,qty] of Object.entries(s.kanban?.bins[i]??{})){
      const available=left.get(id)??0;
      const taken=Math.max(0,Math.min(available,qty));
      if(taken>0){bin[id]=taken;left.set(id,available-taken)}
    }
    return bin;
  });
}
function materials(s: GameState, n: number) {
  const bins=physicalKanban(s,n);
  return s.stock.map(({ itemId, qty }) => {
    const picked = Math.min(
      qty,
      bins.reduce((v, b) => v + (b[itemId] ?? 0), 0),
    );
    return { itemId, qty: qty - picked, picked, volume: itemModel(itemId).volume };
  });
}
export function palletDemand(id:string,qty:number){
  const p=productPackaging(id)
  return Math.ceil(qty/(p.unitsPerPack*p.packsPerPallet))
}
function finishedLoad(s:GameState){
  let dispatch=0,units=0,pallets=0
  for(const l of allocateFinishedLots(s)){
    if(l.contractId&&staged(s,l.contractId)){dispatch+=l.qty;continue}
    units+=l.qty
    pallets+=palletDemand(l.productId,l.qty)
  }
  return {dispatch,units,pallets}
}
// Project the actual order/day and destination splits before assigning staff or consuming inputs.
export function outputRoom(s:GameState,id:string,limit:number){
  const {slots,reserved,pallets,materialCount}=storageAreas(s).positions
  const fitsBatch=(qty:number)=>{
    const test={...s,finishedGoods:{...s.finishedGoods},lastProducedLots:{hour:s.hour,lots:[]}}
    receiveFinished(test,id,qty,s.finishedQuality)
    return finishedLoad(test).pallets<=Math.max(pallets,slots-reserved-materialCount)
  }
  let hi=Math.max(0,Math.floor(limit))
  if(!hi||fitsBatch(hi))return hi
  while(--hi>0)if(fitsBatch(hi))return hi
  return 0
}
// Billing remains based on stored merchandise, independent of pallet fragmentation.
export function billableStorage(s:GameState){
  const a=storageAreas(s)
  return a.warehouse.used+a.locker.used+a.kanban.used+a.positions.units*.8
}
export function storageAreas(s: GameState, extra?: string, qty = 0, includePending = true) {
  const cells = inventory(s);
  const count = (k: Cell['k']) => cells.filter((c) => c.k === k).length;
  const cabinets = count('locker') * capacityOf('locker');
  const slots=MIXED_SLOTS+palletRackCount(s)*RACK_LEVELS*RACK_BAYS;
  const slotWeight=RACK_CAPACITY*bonus(s)/(RACK_LEVELS*RACK_BAYS);
  let raw = 0,
    parts = 0,
    picking = 0;
  for (const line of materials(s, count('shelf'))) {
    picking += line.picked * line.volume;
    if (component(line.itemId)) parts += line.qty * line.volume;
    else raw += line.qty * line.volume;
  }
  const central = raw + Math.max(0, parts - cabinets);
  const stored = Math.min(parts, cabinets);
  let incoming = 0;
  const pendingGoods:{id:string,qty:number}[]=[];
  function reserve(symbol: string, amount: number) {
    if (symbol.startsWith('bem:')) {
      pendingGoods.push({id:symbol.slice(4),qty:amount});
      return;
    }
    const id = symbol.replace(/^item:/, '');
    const size = itemModel(id).volume * amount;
    if (component(id)) parts += size;
    else raw += size;
  }
  if (includePending) {
    for (const sh of s.shipments)
      if (sh.kind === 'recebimento' && sh.status === 'em_transito') reserve(sh.itemId, sh.qty);
  }
  if (extra) reserve(extra, qty);
  const {dispatch,units,pallets}=finishedLoad(s);
  if(pendingGoods.length){
    const preview={...s,finishedGoods:{...s.finishedGoods},finishedLots:finishedLots(s)}
    for(const [i,g] of pendingGoods.entries()){
      preview.finishedGoods[g.id]=(preview.finishedGoods[g.id]??0)+g.qty
      preview.finishedLots.push({id:'MP-preview-'+i,productId:g.id,qty:g.qty,createdHour:s.hour,source:'mercado',quality:s.finishedQuality})
    }
    incoming=Math.max(0,finishedLoad(preview).pallets-pallets)
  }
  // Materials fill dedicated racks first. Even a partial pallet owns its whole address.
  const dedicated=(fixedSpace(s)+count('warehouse')*150)*bonus(s);
  const projected=raw+Math.max(0,parts-cabinets);
  const addresses=(volume:number)=>Math.min(MIXED_SLOTS,Math.max(0,Math.ceil((volume-dedicated-1e-8)/slotWeight)));
  const materialCount=addresses(central), allocated=addresses(projected);
  const occupied=Math.min(slots,pallets+materialCount);
  const reserved=incoming+allocated-materialCount;
  const mixedProducts=Math.min(MIXED_SLOTS-materialCount,Math.max(0,pallets-(slots-MIXED_SLOTS)));
  const mixedFree=Math.max(0,MIXED_SLOTS-allocated-Math.max(0,pallets+incoming-(slots-MIXED_SLOTS)));
  const positions={slots,occupied,pallets,units,reserved,materialCount,
    free:Math.max(0,slots-occupied-reserved),floor:Math.max(0,pallets+materialCount-slots)};
  const mixed={slots:MIXED_SLOTS,products:mixedProducts,materials:materialCount,free:mixedFree,
    reserved:MIXED_SLOTS-mixedFree-mixedProducts-materialCount,slotWeight};
  function zone(name: string, used: number, capacity: number, reserved = 0) {
    const free = capacity - used - reserved;
    return { name, used, capacity, reserved, free, load: (used + reserved) / Math.max(1, capacity) };
  }
  const warehouse = zone(
    'Almoxarifado',
    central,
    dedicated+allocated*slotWeight,
    raw + Math.max(0, parts - cabinets) - central,
  );
  const production = zone('Produtos acabados',(occupied-materialCount)*slotWeight,(slots-allocated)*slotWeight,incoming*slotWeight);
  production.load=(pallets+incoming)/Math.max(1,slots-allocated);
  const locker = zone('Armários', stored, cabinets, Math.min(parts, cabinets) - stored);
  const kanban = zone('Kanban', picking, count('shelf') * capacityOf('shelf'));
  const zones = [warehouse, production, locker, kanban];
  return {
    warehouse,
    production,
    locker,
    kanban,
    zones,
    dispatch,positions,mixed,materialFree:warehouse.free+mixedFree*slotWeight,
    reserved: zones.reduce((n,z)=>n+z.reserved,0),
    free: zones.reduce((n,z)=>n+Math.max(0,z.free),0),
    capacity: zones.reduce((v, z) => v + z.capacity, 0),
    used: zones.reduce((v, z) => v + z.used, 0),
  };
}
export function storageProblem(s: GameState, next: GameState) {
  const prev = storageAreas(s);
  const after=storageAreas(next);
  const shortage=(a:typeof after)=>Math.max(0,a.positions.pallets+a.positions.materialCount+a.positions.reserved-a.positions.slots);
  if(shortage(after)>shortage(prev))return 'Produtos acabados';
  return after.zones.find((z, i) => z.free < Math.min(0, prev.zones[i].free) - 1e-8)?.name;
}
export function fits(s: GameState, id: string, qty: number, pending = true) {
  const before=storageAreas(s,undefined,0,pending);
  const next=storageAreas(s,id,qty,pending);
  const deficit=({positions:p}:typeof next)=>Math.max(0,p.pallets+p.materialCount+p.reserved-p.slots);
  if(deficit(next)>deficit(before))return false;
  const key = id.startsWith('bem:') ? 'production' : 'warehouse';
  const after = next[key];
  return after.free >= -1e-8 || after.free >= before[key].free - 1e-8;
}
type Slot = {
  tools: GameState['tools'];
  mixedIndex?: number;
  cell?: Cell;
  capacity: number;
  used: number;
  contents: { itemId: string; qty: number }[];
};
export function materialSlots(s: GameState) {
  const cells = inventory(s);
  const fixed = fixedSpace(s);
  const slot = (capacity: number, cell?: Cell): Slot => ({
    capacity,
    cell,
    used: 0,
    contents: [],
    tools: [],
  });
  const racks = Array.from({ length: fixedCount(s) }, (_, i) =>
    slot(Math.min(150, fixed - i * 150) * bonus(s)),
  );
  for (const c of cells) if (c.k === 'warehouse') racks.push(slot(150 * bonus(s), c));
  const lockers = cells.filter((c) => c.k === 'locker').map((c) => slot(60, c));
  // Loose tools use dedicated drawers, separate from the material shelves.
  if (lockers.length)
    s.tools.filter((t) => !t.installedOn).forEach((t, i) => lockers[i % lockers.length].tools.push(t));
  // Use all installed storage, including annexes, before allowing overflow.
  const lines = materials(s, cells.filter((c) => c.k === 'shelf').length);
  const size = (line: (typeof lines)[number]) => line.qty * line.volume;
  const raw = lines.reduce((v, l) => v + size(l), 0);
  const inLockers = Math.min(
    lockers.length * 60,
    lines.filter((l) => component(l.itemId)).reduce((v, l) => v + size(l), 0),
  );
  const ratio = Math.min(
    1,
    (raw - inLockers) /
      Math.max(
        1,
        racks.reduce((v, b) => v + b.capacity, 0),
      ),
  );
  const weight=RACK_CAPACITY*bonus(s)/(RACK_LEVELS*RACK_BAYS);
  const excess=raw-inLockers-racks.reduce((sum,b)=>sum+b.capacity,0);
  const mixed=Array.from({length:Math.min(MIXED_SLOTS,Math.max(0,Math.ceil((excess-1e-8)/weight)))},
    (_,mixedIndex)=>({...slot(weight),mixedIndex}));
  for (const [i, line] of lines.entries()) {
    let left = line.qty;
    function fill(b: Slot, overflow = false) {
      if (left <= 1e-8) return;
      const target = b.capacity * (b.cell?.k === 'locker' ? 1 : ratio);
      const qty = overflow ? left : Math.min(left, (target - b.used) / line.volume);
      if (qty <= 1e-8) return;
      const previous = b.contents.find((l) => l.itemId === line.itemId);
      if (previous) previous.qty += qty;
      else b.contents.push({ itemId: line.itemId, qty });
      b.used += qty * line.volume;
      left -= qty;
    }
    if (component(line.itemId)) for (const b of lockers) fill(b);
    if (racks[i]) fill(racks[i]);
    for (const b of racks) fill(b);
    for(const b of mixed)fill(b);
    const last=mixed[mixed.length-1]??racks[racks.length-1];
    if(last)fill(last,true);
  }
  return [...racks, ...lockers, ...mixed];
}

// The keeper increases effective rack space, never drawer or Kanban capacity.
export function plantStorage(s:GameState, lot:string, cells=inventory(s)) {
  const base=plot(lot)?0:propertyModel(lot).capacity-(lot===home?300:0);
  let racks=base+(lot===home?MIXED_SLOTS*RACK_CAPACITY/(RACK_BAYS*RACK_LEVELS)+(s.storageExpansion??0):0), other=0;
  for(const c of cells) if(c.lot===lot) {
    if(c.k==='rack'||c.k==='warehouse') racks+=capacityOf(c.k);
    else other+=capacityOf(c.k);
  }
  return racks*bonus(s)+other;
}
export const points=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:2});
