import { materialSlots } from '../game/warehouse';
import { point } from '../game/modular';
import type { GameState } from '../game/types';
import { RACK_LEVELS } from '../game/storage-expansion';
import { floorPlan, warehousePoint } from './plant-layout';
export function materialBins(s: GameState) {
  const slots=materialSlots(s);
  const mixed=slots.some(b=>b.mixedIndex!==undefined)?floorPlan(s).mixedRacks:[];
  return slots.map((b,i)=>({
    ...b,
    point:b.mixedIndex!==undefined ? mixed[Math.floor(b.mixedIndex/RACK_LEVELS)].point
      : b.cell ? point(b.cell) : warehousePoint(i),
  }));
}
// Distribute the observed receipt across the slots that gained material this hour.
export function materialRoutes(before: GameState, after: GameState) {
  const old = materialBins(before),
    next = materialBins(after);
  const quantity = (b: (typeof old)[number], id: string) =>
    b?.contents.find((l) => l.itemId === id)?.qty ?? 0;
  const incoming = next.map((b, i) =>
    b.contents.map((l) => ({ ...l, qty: Math.max(0, l.qty - quantity(old[i], l.itemId)) })),
  );
  const picks = new Map<string, number>();
  return {
    source(id: string) {
      const changed = old.filter((b, i) => quantity(b, id) > quantity(next[i], id) + 1e-8);
      const choices = changed.length ? changed : old.filter((b) => quantity(b, id) > 0);
      const cursor = picks.get(id) ?? before.hour;
      picks.set(id, cursor + 1);
      return (choices[cursor % choices.length] ?? next.find((b) => quantity(b, id)) ?? old[0]).point;
    },
    receive(id: string, qty: number) {
      const routes: { to: [number, number]; qty: number; toLevel?:number }[] = [];
      incoming.forEach((lines, i) => {
        const line = lines.find((l) => l.itemId === id);
        if (!line || line.qty <= 1e-8 || qty <= 1e-8) return;
        const n = Math.min(qty, line.qty);
        const {point:to,mixedIndex}=next[i];
        routes.push(mixedIndex===undefined?{to,qty:n}:{to,qty:n,toLevel:mixedIndex%RACK_LEVELS});
        line.qty -= n;
        qty -= n;
      });
      if (qty > 1e-8 && routes.length) routes[routes.length - 1].qty += qty;
      else if (qty > 1e-8)
        routes.push({ to: (next.find((b) => quantity(b, id)) ?? next[0]).point, qty });
      return routes;
    },
  };
}

// Represent mixed shelves by filling each cell in slices. Rounding up once
// per SKU can hide the last material and overfill almost empty shelves.
export function shelfSlices(lines:{itemId:string;qty:number;volume:number}[],capacity:number,cells:number){
  const total=lines.reduce((n,l)=>n+l.qty*l.volume,0);
  const size=Math.max(total,capacity)/cells;
  const slices:{itemId:string;cell:number;bottom:number;height:number;offset:number;qty:number}[]=[];
  if(size<=0)return slices;
  let cursor=0;
  for(const line of lines){
    const start=cursor;
    cursor+=line.qty*line.volume/size;
    for(let i=Math.floor(start);i<Math.min(cells,cursor);i++){
      const lo=Math.max(i,start),hi=Math.min(i+1,cursor);
      if(hi-lo<1e-9)continue;
      slices.push({itemId:line.itemId,cell:i,bottom:lo-i,height:hi-lo,
        offset:(lo-start)*size/line.volume,qty:(hi-lo)*size/line.volume});
    }
  }
  return slices;
}
