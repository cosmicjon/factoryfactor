import type {GameState} from '../game/types';
import {employeePlace,machinePoint,stockPoint,type Flow,type Point} from './model';
import {floorPlan} from './plant-layout';
import {alongDockPath} from './dock-layout';
import {receivingPath,sampleReceiving,tripCount,type sceneSchedule} from './receiving';
import {ease,supplyRoute,clamp01} from './production-animation';

import {dispatchPlan,type Notice} from './dispatch';
type Replay=ReturnType<typeof sceneSchedule>&{notices?:Notice[]};
export type Pose={paper?:Notice['kind'];point:Point;height:number;heading:number;mode:'walk'|'idle'|'cart'|'lift'|'drive'|'work'};
const pose=(point:Point,heading=0,mode:Pose['mode']='idle',height=0):Pose=>({point,height,heading,mode});
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const direction=(a:Point,b:Point)=>Math.atan2(b[0]-a[0],b[1]-a[1]);
export const lengthOf=(p:Point[])=>p.slice(1).reduce((sum,b,i)=>sum+distance(p[i],b),0);
export const tripPhase=(phase:number,n:number)=>phase<=.12||phase>=.93?phase:.12+((phase-.12)*n)%.81;

export function loadRoute(f:Flow,line:boolean):Point[]{
 const [x,z]=f.from;
 if(line)return [[x+2.1,z+1.14],[x+2.1,7],...(f.waypoints?.slice(2)??[f.to])];
 return f.waypoints??[f.from,[x,7],[f.to[0],7],f.to];
}

// The driver follows the same centreline a fixed distance behind the load.
// Offsetting a tangent instead would swing the worker sideways on every turn.
export function follower(route:Point[],lag:number,exit:boolean){
 const length=lengthOf(route);
 const first=route.find(p=>distance(route[0],p)>.001)??route[0];
 const yaw=direction(route[0],first);
 const track:Point[]=[[route[0][0]-lag*Math.sin(yaw),route[0][1]-lag*Math.cos(yaw)],...route];
 return (q:number)=>{
   const fraction=clamp01(q)*length/(length+lag);
   const point=alongDockPath(track,fraction);
   if(exit)point[0]=Math.min(25,point[0]);
   return pose(point,direction(alongDockPath(track,Math.max(0,fraction-.005)),alongDockPath(track,Math.min(1,fraction+.005))),'lift');
 };
}

type Rect=[number,number,number,number];
export function floorObstacles(s:GameState):Rect[]{
 const plan=floorPlan(s);
 const rect=(p:Point,w:number,h:number):Rect=>[p[0]-w,p[1]-h,p[0]+w,p[1]+h];
 return [
   ...s.equipment.map((_,i)=>rect(machinePoint(i,s),1.8,1.22)),
   ...Array.from({length:plan.rackCount},(_,i)=>rect(stockPoint(i),1.9,.93)),
   ...plan.palletRacks.map(r=>rect(r.point,1.14,2.52)),
   ...[-17,-3,11].map(x=>rect([x,12],4.4,1.1))
 ];
}

// Visibility graph over the corners of racks, workstations and desks.
// Only rebuild a path at a change of task, never inside the frame loop.
export function walkPath(a:Point,b:Point,blocks:Rect[]):Point[]{
 const inside=([x,z]:Point,[l,t,r,d]:Rect)=>x>l&&x<r&&z>t&&z<d;
 const walls=blocks.filter(w=>!inside(a,w)&&!inside(b,w));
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
   if(k<0)return [a,[a[0],7],[b[0],7],b];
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

type Action={carry?:Notice['kind'];start:number;end:number;at:(phase:number)=>Pose};
export type Leg={start:number;end:number;points:Point[]};
export function itinerary(s:GameState,replay:Replay,index:number,origin:Point,blocks:Rect[],since=0){
 const employee=s.employees[index],home=employeePlace(s,index).point;
 const actions:Action[]=[];
 const legs:Leg[]=[];
 for(const n of replay.notices??[]){
   if(n.start<since||employee.id!==n.sender&&employee.id!==n.recipient)continue;
   const sender=employee.id===n.sender;
   const solo=n.sender===n.recipient;
   const [x,z]=n.destination;
   const dt=n.end-n.start;
   const meet:Point=[x+(solo?0:sender?-.53:.53),z];
   if(sender)actions.push({start:n.start+.28*dt,end:n.start+.4*dt,
     at:()=>({...pose(n.origin,0,'work'),paper:n.kind})});
   actions.push({carry:sender?n.kind:undefined,start:n.start+.78*dt,end:n.end,at:u=>({
     ...pose(meet,solo?0:sender?Math.PI/2:-Math.PI/2,'work'),
     paper:solo||sender===(u<.5)?n.kind:undefined
   })});
 }
 for(const {flow:f,partial,delay,duration,fabrication,clerk,service} of replay){
   if(clerk===employee.id&&service>0&&!replay.notices?.some(n=>n.kind==='venda'&&n.key===(f.taskKey??f.itemId))){
     actions.push({start:delay-service*.53,end:delay-service*.2,at:()=>pose([8,10.6],0,'work')});
   }
   if(fabrication>0&&employee.station&&s.equipment.some((eq,i)=>eq.id===employee.station&&eq.operators.includes(employee.id)&&distance(machinePoint(i,s),f.from)<.01)){
     actions.push({start:delay-fabrication*.78,end:delay,at:()=>pose(home,Math.PI,'work')});
   }
   if(f.employeeId!==employee.id)continue;
   const add=(start:number,end:number,at:Action['at'])=>actions.push({start:delay+duration*start,end:delay+duration*end,at});
   if(f.kind==='recebimento'){
     const keys=receivingPath(f.to,false,partial),trips=tripCount(f,partial);
     add(.08,.96,u=>{
       const p=sampleReceiving(keys,tripPhase(.08+u*.88,trips));
       return pose([p.x,p.z+.86*(1-p.boarding)],p.yaw,p.driving?'drive':'walk',.42*p.boarding);
     });
   }else if(f.kind==='material'){
     const follow=follower(supplyRoute(f.from,f.to),1.12,false);
     add(.1,.94,u=>{
       const t=.1+u*.84;
       const body=follow(t>.73?1-ease((t-.73)/.21):ease((t-.17)/.38));
       body.mode='cart';return body;
     });
   }else{
     const follow=follower(loadRoute(f,fabrication>0),.9,f.kind==='entrega'||f.kind==='venda'||f.kind==='expedicao_balcao');
     add(.18,.82,follow);
   }
 }
 actions.sort((a,b)=>a.start-b.start);
 const parts:Action[]=[];
 let previous=pose(origin),time=since;
 function connect(dest:Pose,end:number,carry?:Pose['paper']){
   const from=previous;
   if(end<=time)return;
   const points=walkPath(from.point,dest.point,blocks);
   const len=lengthOf(points);
   const start=Math.max(time,end-Math.max(.035,len/65));
   if(len>.001)legs.push({start,end,points});
   if(start>time)parts.push({start:time,end:start,at:()=>({...pose(from.point,from.heading),paper:carry})});
   parts.push({start,end,at:u=>{
     const q=ease(u);
     const heading=direction(alongDockPath(points,Math.max(0,q-.01)),alongDockPath(points,Math.min(1,q+.01)));
     return {...pose(alongDockPath(points,q),len>.001?heading:dest.heading,len>.001?'walk':'idle'),paper:carry};
   }});
 }
 for(const action of actions){
   const dest=action.at(0);
   connect(dest,action.start,action.carry);
   parts.push(action);
   previous=action.at(1);time=action.end;
 }
 if(!actions.length||1-time>.24){
   connect(pose(home),Math.min(1,time+Math.max(.07,distance(previous.point,home)/55)));
   previous=pose(home,employee.station?Math.PI:0);
 }
 return {legs,at:(p:number)=>{
   for(const a of parts)if(p<=a.end)return a.at(clamp01((p-a.start)/(a.end-a.start||1)));
   return pose(previous.point,previous.heading);
 }};
}

// Reserve real screen time before pickup, including at high replay speeds.
// Expand all simultaneous actions on one shared timeline, preserving dependencies.
export function withApproaches(replay:Replay,state?:GameState):Replay{
 const boundaries=[...new Set(replay.map(r=>r.delay))].sort((a,b)=>a-b);
 const slot=.105;
 const span=1+slot*boundaries.length;
 const before=(t:number)=>boundaries.filter(b=>b<t-1e-8).length*slot;
 const scheduled=replay.map(r=>{
   const delay=r.delay+before(r.delay)+slot;
   const end=r.delay+r.duration;
   const service=r.service>0?delay-(r.delay-r.service+before(r.delay-r.service)):0;
   const fabrication=r.fabrication>0?delay-(r.delay-r.fabrication+before(r.delay-r.fabrication)):0;
   return {...r,service:service/span,delay:delay/span,duration:(end+before(end)-delay)/span,fabrication:fabrication/span};
 });
 if(!state)return scheduled;
 const {notices,span:prefix}=dispatchPlan(state);
 const scale=1-prefix;
 for(const entry of scheduled){
   entry.delay=prefix+entry.delay*scale;
   entry.duration*=scale;
   entry.fabrication*=scale;
   entry.service*=scale;
 }
 return Object.assign(scheduled,{notices});
}

// Distribute a fixed hour of screen time by distance as well as labour.
// One shared curve keeps the cargo, vehicle and operator together.
export function replayClock(tracks:ReturnType<typeof itinerary>[],replay:Replay){
 const times=new Set<number>([0,1]);
 const subdivide=(a:number,b:number,n:number)=>{
   for(let i=0;i<=n;i++)times.add(clamp01(a+(b-a)*i/n));
 };
 for(const track of tracks)for(const leg of track.legs)subdivide(leg.start,leg.end,24);
 for(const {delay,duration,flow,partial} of replay){
   const n=flow.kind==='recebimento'?240*tripCount(flow,partial):100;
   subdivide(delay,delay+duration,n);
 }
 const raw=[...times].sort((a,b)=>a-b);
 const cost=[0];
 const last=tracks.map(t=>t.at(0).point);
 for(let i=1;i<raw.length;i++){
   let travel=0;
   for(let j=0;j<tracks.length;j++){
     const next=tracks[j].at(raw[i]).point;
     travel=Math.max(travel,distance(last[j],next));last[j]=next;
   }
   cost.push(cost[i-1]+travel+60*(raw[i]-raw[i-1]));
 }
 return (progress:number)=>{
   if(progress<=0||progress>=1)return clamp01(progress);
   const target=progress*cost[cost.length-1];
   let lo=0,hi=cost.length-1;
   while(hi-lo>1){
     const mid=(hi+lo)>>1;
     if(cost[mid]<target)lo=mid;else hi=mid;
   }
   return raw[lo]+(raw[hi]-raw[lo])*(target-cost[lo])/(cost[hi]-cost[lo]);
 };
}
