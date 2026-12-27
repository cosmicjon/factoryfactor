import { plot, plots,lotOrigin } from '../game/modular';
import type { GameState } from '../game/types';
import type { Point } from './model';

// Find the actual bridge, including outer lots connected through another row.
export function approach(s: GameState | undefined, [x, z]: Point): Point[] {
  if (Math.abs(x) < 35) return [];
  const lots = s ? s.properties.flatMap((p) => plot(p.propertyId) ?? []) : plots;
  const first = lots.find((p) => Math.abs(x - p.x) <= 12 && Math.abs(z - p.z) <= 10);
  if (!first) return [];
  const queue = [[first]],
    seen = new Set([first]);
  for (const path of queue) {
    const here = path[path.length - 1];
    if (Math.abs(here.x) === lotOrigin) {
      const sign = Math.sign(here.x);
      const route: Point[] = [
        [24 * sign, 7],
        [24 * sign, Math.sign(here.z)*16],
        [55 * sign, Math.sign(here.z)*16],
        [55 * sign, here.z],
      ];
      for (const p of path.reverse()) route.push([p.x, p.z]);
      route.push([x, first.z]);
      return route;
    }
    for (const p of lots)
      if (!seen.has(p) && Math.abs(p.x - here.x) + Math.abs(p.z - here.z) <= 24) {
        seen.add(p);
        queue.push([...path, p]);
      }
  }
  return [];
}

// One perimeter for rendering and routing. Adjacent plots share the floor,
// so the old outside edge disappears as soon as the next plot is attached.
export type AnnexEdge={x:number;z:number;length:number;alongX:boolean;gate?:[number,number]}
export function annexEdges(lots:readonly (typeof plots)[number][]){
 const edges:AnnexEdge[]=[]
 for(const p of lots)for(const sign of [-1,1]){
   if(!lots.some(q=>q.x===p.x&&q.z===p.z+20*sign))
     edges.push({x:p.x,z:p.z+10*sign,length:24,alongX:true})
   if(lots.some(q=>q.z===p.z&&q.x===p.x+24*sign))continue
   const x=p.x+12*sign,center=Math.sign(p.z)*16-p.z
   edges.push({x,z:p.z,length:20,alongX:false,
     gate:Math.abs(x)===lotOrigin-12?[center-2.1,center+2.1]:undefined})
 }
 return edges
}
export function solidEdges(edge:AnnexEdge){
 const {length,gate,x,z,alongX}=edge
 const spans=gate?[[-length/2,gate[0]],[gate[1],length/2]]:[[-length/2,length/2]]
 return spans.map(([a,b])=>({
   x:x+(alongX?(a+b)/2:0),z:z+(alongX?0:(a+b)/2),
   w:alongX?b-a:.38,d:alongX?.38:b-a
 }))
}
