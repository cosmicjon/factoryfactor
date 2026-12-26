import {approach} from './annex'
import type {GameState} from '../game/types';
import type {Flow,Point} from './model';
import {DOCKS} from './dock-layout';
import {machinePoint} from './model';
import {activity,handlingCycles,baseMinutes,type Job} from '../game/movement';

// Representative trips only. Accounting always uses the original shipment.
export function tripCount(flow:Flow,partial:boolean){
  return flow.kind==='recebimento'&&!partial?Math.min(3,handlingCycles(flow.qty)):1;
}

// The scene replays the last tick. It never credits a shipment or mutates stock.
export function sceneSchedule(s:GameState,flows:Flow[],inspection=false){
  const tasks=s.movement?activity(s.movement):[];
  const list=flows.map(flow=>({flow,partial:false}));
  if(!inspection)for(const t of s.movement?.partial??[]){
    if(t.job!=='recebimento')continue;
    const shipment=s.shipments.find(sh=>sh.id===t.key);
    if(!shipment)continue;
    list.push({partial:true,flow:{id:'unloading-'+t.key,kind:'recebimento',
      employeeId:t.employeeId,worker:t.name,taskKey:t.key,itemId:shipment.itemId,
      qty:t.qty,color:'#dda63e',unit:t.unit??'un.',label:t.label,from:DOCKS[1].point,to:[-22,5],cargo:'insumo'}});
  }
  const entries=list.map(({flow,partial})=>{
    const job:Job=flow.kind==='venda'?'expedicao_balcao':flow.kind;
    const key=flow.taskKey??flow.contractId??flow.itemId;
    const task=tasks.find(t=>(!flow.pickupTicket||flow.pickupTicket===t.pickupTicket)&&t.job===job&&t.key===key&&t.employeeId===flow.employeeId);
    const points=flow.waypoints??[flow.from,flow.to];
    let distance=0;
    for(let i=1;i<points.length;i++)distance+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    const effort=baseMinutes({job,key,label:flow.label,qty:flow.qty,stops:job==='recebimento'?handlingCycles(flow.qty):1});
    return {flow,partial,task,job,key,effort,weight:effort+distance/10};
  });
  // Split booked minutes by workload without multiplying a shared task.
  const weights=new Map<typeof tasks[number],number>();
  for(const {task,weight} of entries)if(task)weights.set(task,(weights.get(task)??0)+weight);
  const free=new Map<string,number>();
  const output=new Map<string,number>();
  for(const {flow} of entries)if(flow.kind==='producao')
    output.set(flow.itemId,(output.get(flow.itemId)??0)+flow.qty);
  const served=new Set<string>();
  const schedule=entries.map(({flow,partial,task,job,key,effort,weight})=>{
    const resources=['person:'+flow.employeeId];
    if(flow.kind==='venda'||flow.kind==='expedicao_balcao')resources.push('dock3');
    if(job==='recebimento')resources.push('gas');
    if(job==='entrega')resources.push('dock2');
    if(job==='reserva'||job==='producao')resources.push('electric');
    if(job==='reserva'||job==='entrega')resources.push('order:'+key);
    if(job==='material'||job==='producao')resources.push('line:'+key);
    if(flow.lotId)resources.push('lot:'+flow.lotId);
    if(job==='material'){
      resources.push('input:'+flow.itemId,'machine:'+flow.to.join(','));
    }
    if(job==='recebimento')resources.push('input:'+flow.itemId);
    let fabrication=0;
    if(job==='producao'){
      const machine='machine:'+flow.from.join(',');
      resources.push(machine);
      const product=s.products.find(p=>p.id===flow.itemId);
      const minutes=(s.movement?.cycles??[]).filter(c=>c.product===product?.name)
        .reduce((n,c)=>n+c.minutes,0);
      fabrication=minutes*flow.qty/(output.get(flow.itemId)||1);
      const equipment=s.equipment.find((_,i)=>machinePoint(i,s).join(',')===flow.from.join(','));
      const crew=(equipment?.operators??[]).map(id=>'person:'+id);
      const ready=Math.max(free.get(machine)??0,free.get('line:'+key)??0,...crew.map(k=>free.get(k)??0));
      const end=Math.max(ready+fabrication,...resources.map(k=>free.get(k)??0));
      for(const k of [machine,...crew])free.set(k,end);
    }
    // A single counter interaction may release several lots to dock 3.
    const serviceId=flow.pickupTicket?'ticket:'+flow.pickupTicket:key;
    const sale=flow.kind==='venda'&&!served.has(serviceId)?tasks.find(t=>t.job==='venda'&&t.key===key&&(!flow.pickupTicket||flow.pickupTicket===t.pickupTicket)):undefined;
    if(sale){
      served.add(serviceId);
      const clerk='person:'+sale.employeeId;
      const finish=Math.max(free.get(clerk)??0,...resources.map(k=>free.get(k)??0))+sale.minutes;
      free.set(clerk,finish);
      free.set(resources[0],finish);
    }
    const start=Math.max(...resources.map(k=>free.get(k)??0));
    // One job may emit a path per ingredient or lot.
    const duration=task?task.minutes*(weight/weights.get(task)!):effort;
    resources.forEach(k=>free.set(k,start+duration));
    return {flow,partial,delay:start,duration,fabrication,clerk:sale?.employeeId,service:sale?.minutes??0};
  });
  // Leave unused minutes free. Only compress an overbooked dependency chain.
  const span=Math.max(60,...free.values());
  return schedule.map(e=>({...e,delay:e.delay/span,duration:e.duration/span,service:e.service/span,fabrication:e.fabrication/span}));
}

const west=-Math.PI/2, north=-Math.PI;
export const parking:Point=[-20,5.6];
type Pose={x:number;z:number;yaw:number;lift:number;distance:number};
type Key=Pose&{at:number};
export function receivingPath(to:Point,upper:boolean,partial:boolean,state?:GameState){
  const keys:Key[]=[];
  function step(at:number,x:number,z:number,yaw:number,lift=.23,reverse=false){
    const last=keys[keys.length-1];
    const distance=last?last.distance+Math.hypot(last.x-x,last.z-z)*(reverse?-1:1):0;
    keys.push({at,x,z,yaw,lift,distance});
  }
  const [x,z]=to;
  const y=partial ? .1 : upper ? 1.62 : .42;
  const aisle=z+2.45;
  step(0,...parking,west);
  step(.12,...parking,west);
  step(.19,-22.6,3,west,.68);
  step(.24,-24.85,3,west,.68);
  step(.29,-24.85,3,west,.91);
  step(.35,-23.7,3,west,.42,true);
  step(.4,-23.7,3,north,.32);
  const bridge=approach(state,to)
  const path:Point[]=[[-23.7,7],...bridge]
  function traverse(points:Point[],start:number,end:number){
   points.forEach(([px,pz],i)=>{
    const prev=keys[keys.length-1]
    step(start+(end-start)*(i+1)/points.length,px,pz,Math.atan2(px-prev.x,pz-prev.z),.32)
   })
  }
  if(bridge.length)traverse(path,.4,.59)
  else if(x>0){
    step(.43,-23.7,7,north,.32,true);
    step(.46,-23.7,7,-1.5*Math.PI,.32);
    step(.54,x,7,-1.5*Math.PI,.32);
  }else{
    step(.49,-23.7,aisle,north,.32,aisle>3);
    step(.52,-23.7,aisle,-1.5*Math.PI,.32);
    step(.57,x,aisle,-1.5*Math.PI,.32);
  }
  step(.61,x,aisle,north,.32);
  step(.66,x,aisle,north,y+.15);
  step(.71,x,z+1.1,north,y+.15);
  step(.75,x,z+1.1,north,y);
  step(.79,x,aisle,north,y,true);
  if(bridge.length){
   traverse([...path].reverse(),.79,.91)
   step(.94,-23.7,5.6,west)
   step(1,...parking,west,.23,true)
   return keys
  }
  step(.82,x,aisle,west);
  step(.86,-23.7,aisle,west);
  const turn=aisle<5.6?0:north;
  step(.865,-23.7,aisle,turn);
  step(.89,-23.7,5.6,turn);
  step(.905,-23.7,5.6,west);
  step(.93,...parking,west,.23,true);
  step(1,...parking,west);
  return keys;
}
export function sampleReceiving(keys:Key[],p:number){
  const i=keys.findIndex(k=>k.at>=p);
  const end=keys[i<0?keys.length-1:i],start=keys[Math.max(0,(i<0?keys.length-1:i)-1)];
  const t=Math.max(0,Math.min(1,(p-start.at)/(end.at-start.at||1)));
  const ease=t*t*(3-2*t);
  const mix=(a:number,b:number)=>a+(b-a)*ease;
  const x=mix(start.x,end.x),z=mix(start.z,end.z),yaw=mix(start.yaw,end.yaw);
  const lift=mix(start.lift,end.lift);
  const load=p<.24?[-26,.68,3]:[x+1.1*Math.sin(yaw),lift,z+1.1*Math.cos(yaw)];
  return {x,z,yaw,lift,distance:mix(start.distance,end.distance),load,
    driving:p>=.12&&p<=.93,visible:p<.75,
    boarding:Math.max(0,Math.min(1,(p-.08)/.04,(.96-p)/.03))};
}
