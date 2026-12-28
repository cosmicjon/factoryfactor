import {annexEdges,solidEdges} from './annex'
import type {GameState} from '../game/types'
import {machinePoint,stockPoint,type Point} from './model'
import {officeWalls,workshop,laboratoryPoint,floorPlan} from './plant-layout'
import {lotOrigin,plot} from '../game/modular'
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export type Rect=[number,number,number,number];
import {inventory,point} from '../game/modular'
const structural=new WeakSet<Rect>()
function solid(r:Rect){structural.add(r);return r}
export function floorObstacles(s:GameState):Rect[]{
 const plan=floorPlan(s);
 const rect=(p:Point,w:number,h:number):Rect=>[p[0]-w,p[1]-h,p[0]+w,p[1]+h];
 const boundaries:Rect[]=[[-27,plan.north-.5,27,plan.north+.65],[-27,18.15,27,19.15]]
 for(const side of [-1,1]){
   const gates=side<0?[3]:[-6,5]
   for(const unit of s.properties){
     const p=plot(unit.propertyId)
     if(p?.x===lotOrigin*side)gates.push(Math.sign(p.z)*16)
   }
   let from=plan.north
   for(const z of gates.sort((a,b)=>a-b)){
     const gap=Math.abs(z)===16?.98:2.24
     boundaries.push([side*27-.55,from,side*27+.55,z-gap])
     from=z+gap
   }
   boundaries.push([side*27-.55,from,side*27+.55,18.8])
 }
 return [
   ...boundaries.map(solid),
   ...officeWalls.map(w=>solid(rect([w.x,w.z],w.w/2+.31,w.d/2+.31))),
   ...inventory(s).filter(c=>c.k==='gate').flatMap(c=>[-2.4,2.4].map(offset=>{
     const [x,z]=point(c)
     return solid(rect(c.r%2?[x,z+offset]:[x+offset,z],.38,.38))
   })),
   ...annexEdges(s.properties.flatMap(u=>plot(u.propertyId)??[])).flatMap(solidEdges)
     .map(r=>rect([r.x,r.z],r.w/2+.3,r.d/2+.3)).map(solid),
   ...inventory(s).filter(c=>c.k==='locker'||c.k==='shelf'||c.k==='warehouse').map(c=>rect(point(c),c.r%2?.9:1.85,c.r%2?1.85:.9)),
   ...inventory(s).filter(c=>c.k==='wall').map(c=>rect(point(c),c.r%2?.4:3.05,c.r%2?3.05:.4)).map(solid),
   ...s.equipment.map((_,i)=>rect(machinePoint(i,s),1.8,1.22)),
   ...Array.from({length:plan.rackCount},(_,i)=>rect(stockPoint(i),1.9,.93)),
   ...plan.mixedRacks.map(r=>rect(r.point,1.55,1.12)),
   ...plan.palletRacks.map(r=>rect(r.point,1.14,2.52)),
   rect(workshop(s),1.29,.79),
   ...Array.from({length:s.laboratories},(_,i)=>rect(laboratoryPoint(s,i),1.4,.9)),
   ...[-20,-3,11].map(x=>rect([x,10],1.4,.92)),
   ...[-12.1,2.1,16.1].map(x=>rect([x,9],.74,.75)),
   rect([-17,14],2.2,.63),rect([-12.2,11.3],.62,1.95),rect([-7,9.5],.72,.7)
 ];
}

// Visibility graph over the corners of racks, workstations and desks.
// Only rebuild a path at a change of task, never inside the frame loop.
export function walkPath(a:Point,b:Point,blocks:Rect[]):Point[]{
 const inside=([x,z]:Point,[l,t,r,d]:Rect)=>x>l&&x<r&&z>t&&z<d;
 // Equipment endpoints may be inside their pickup zone. Walls are never pickup zones.
 if(blocks.some(w=>structural.has(w)&&(inside(a,w)||inside(b,w))))return [a,a]
 const walls=blocks.filter(w=>structural.has(w)||(!inside(a,w)&&!inside(b,w)));
 function clear(p:Point,q:Point){
   return !walls.some(w=>{
     let low=0,high=1;
     for(let i=0;i<2;i++){
       const delta=q[i]-p[i];
       if(Math.abs(delta)<1e-8){if(p[i]<=w[i]||p[i]>=w[i+2])return false;continue;}
       const u=(w[i]-p[i])/delta,v=(w[i+2]-p[i])/delta;
       low=Math.max(low,Math.min(u,v));high=Math.min(high,Math.max(u,v));
     }
     return low+1e-7<high;
   });
 }
 if(clear(a,b))return [a,b];
 const nodes:Point[]=[a,b];
 for(const [l,t,r,d] of walls)nodes.push([l,t],[l,d],[r,t],[r,d]);
 const cost=nodes.map(()=>Infinity),parent=nodes.map(()=>-1),closed=new Set<number>();
 cost[0]=0;
 while(true){
   let best=Infinity,k=-1;
   for(let i=0;i<nodes.length;i++){
     if(closed.has(i)||cost[i]>=best)continue;
     const score=cost[i]+distance(nodes[i],b);
     if(score<best){best=score;k=i;}
   }
   if(k<0)return [a,a];
   if(k===1){
     const points=[b];
     while(parent[k]>=0){k=parent[k];points.unshift(nodes[k]);}
     return points;
   }
   closed.add(k);
   for(let j=1;j<nodes.length;j++){
     if(closed.has(j))continue;
     const next=cost[k]+distance(nodes[k],nodes[j]);
     if(next<cost[j]&&clear(nodes[k],nodes[j])){cost[j]=next;parent[j]=k;}
   }
 }
}

// Preserve transfers and dock stops. Discard redundant bends and obsolete
// intermediate nodes inside new furniture. Never skip a blocked connection.
export function routePlanner(blocks:Rect[],margin:number){
 const walls=blocks.map(w=>{
   const [l,t,r,b]=w
   const expanded:Rect=[l-margin,t-margin,r+margin,b+margin]
   return structural.has(w)?solid(expanded):expanded
 })
 const cache=new Map<string,Point[]>()
 return (path:Point[])=>{
   if(path.length<2)return path
   const out=[path[0]]
   for(let i=1;i<path.length;i++){
     const a=out[out.length-1],b=path[i]
     if(distance(a,b)<1e-6)continue
     if(i<path.length-1&&walls.some(([l,t,r,d])=>b[0]>l&&b[0]<r&&b[1]>t&&b[1]<d))continue
     const key=a.join()+':'+b.join()
     let leg=cache.get(key)
     if(!leg){
       leg=walkPath(a,b,walls)
       cache.set(key,leg)
     }
     if(leg[leg.length-1]!==b&&distance(leg[leg.length-1],b)>1e-6)break
     out.push(...leg.slice(1))
   }
   return out.length===1?[out[0],out[0]]:out
 }
}

// Reserve swept cells for the duration of the visual job. A crossing or
// head-on approach queues behind the first carrier, even between waypoints.
export function trafficCells(path:Point[],radius=.7){
 const cells=new Set<string>()
 for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],steps=Math.max(1,Math.ceil(distance(a,b)*2))
   for(let j=0;j<=steps;j++){
     const x=a[0]+(b[0]-a[0])*j/steps,z=a[1]+(b[1]-a[1])*j/steps
     for(let u=Math.floor(x-radius);u<=x+radius;u++)
       for(let v=Math.floor(z-radius);v<=z+radius;v++)cells.add('aisle:'+u+':'+v)
   }
 }
 return cells
}
