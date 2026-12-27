import {floorObstacles,itinerary,withApproaches,replayClock} from './walking';
import type {GameState} from '../game/types';
import {DOCKS,dockExitPath,palletApproach,palletTransferPath,shipmentPosition} from './dock-layout';
import {employeePlace,machinePoint,stockPoint,type Frame,type Point} from './model';
import {expeditionBays} from './expedition-model';
import {floorPlan} from './plant-layout';
import {parking,receivingPath,sceneSchedule} from './receiving';
import {supplyRoute} from './production-animation';

export const layers=[
 ['Entrada','Fornecedor → doca 1','#a3560b'],
 ['Descarga','Doca 1 → almoxarifado','#c87505'],
 ['Abastecimento','Insumos → máquina','#087f76'],
 ['Fabricação','Bancada → pallet de saída','#6c49b7'],
 ['Armazenagem','Máquina → porta-pallet','#08729d'],
 ['Separação','Rack → espera da doca 2','#3458bf'],
 ['Contrato','Doca 2 → cliente','#693acd'],
 ['Balcão','Estoque livre → doca 3','#c63b60'],
 ['Equipe','Acesso, postos e apoio','#546477']
] as const;
export interface Trace {layer:number;points:Point[];name:string;start:number;end:number;back?:boolean}
export function routes(s:GameState,frame:Frame,overview:boolean){
 const paths:Trace[]=[];
 function add(layer:number,points:Point[],name:string,start=0,end=1,back=false){
   if(points.length>1)paths.push({layer,points,name,start,end,back});
 }
 const plan=floorPlan(s),cross=plan.productionNorth-.5;
 const d1=DOCKS[1].point;
 function unload(to:Point,name:string,t:number,d:number,partial=false){
   const keys=receivingPath(to,false,partial,s);
   const segment=(a:number,b:number)=>keys.filter(k=>k.at>=a&&k.at<=b).map(k=>[k.x,k.z] as Point);
   add(1,segment(0,.24),name+' · busca',t,t+.24*d,true);
   add(1,[d1,...segment(.24,.75),to],name,t+.24*d,t+.75*d);
   add(1,segment(.75,1),name+' · retorno',t+.75*d,t+d,true);
 }
 function feed(from:Point,to:Point,name:string,t:number,d:number,route?:Point[]){
   const path=route??supplyRoute(from,to);
   add(2,[from,...path,to],name,t,t+.73*d);
   add(2,[...path].reverse(),name+' · paleteira vazia',t+.73*d,t+.94*d,true);
 }
 function make([x,z]:Point,name:string,t:number,d:number){
   add(3,[[x-1.58,z+.45],[x,z+.45],[x+2.1,z+1.14]],name,t,t+d);
 }
 function store([x,z]:Point,to:Point,name:string,t:number,d:number,tail?:Point[]){
   add(4,[[x+2.1,z+1.14],[x+2.1,7],...(tail??palletApproach(to,cross))],name,t,t+d);
 }
 if(overview){
   const m=machinePoint(0,s),stock=stockPoint(0);
   const rack=plan.palletRacks[0].bays[0],counter=plan.palletRacks[1].bays[0];
   const dock=expeditionBays(s).filter(b=>b.point[0]>11&&b.point[1]<0).sort((a,b)=>Math.hypot(a.point[0]-23,a.point[1]+6)-Math.hypot(b.point[0]-23,b.point[1]+6))[0].point;
   add(0,[[-31,20],[-31,3],d1],'Caminhão de insumos',0,.1);
   unload(stock,'Empilhadeira a gás',.1,.18);
   feed(stock,m,'Paleteira manual',.28,.16);
   make(m,'Ciclo da máquina',.44,.12);
   store(m,rack,'Empilhadeira elétrica',.56,.12);
   store(m,counter,'Produção para o balcão',.56,.12);
   add(5,palletTransferPath(rack,dock,cross),'Lote reservado',.68,.84);
   add(6,[...dockExitPath(2,dock,cross),[31,20]],'Expedição de contrato',.84,1);
   add(7,dockExitPath(3,counter,cross),'Venda e saída de balcão',.68,.95);
   for(const [i,p] of ([[m[0],m[1]+1.65],[-20,3.8],[-24.45,plan.researchZ+1.4],[-2,6],[8,12],[-21,plan.researchZ+1.4]] as Point[]).entries())
     add(8,[[-24.5,16],[-24.5,7],[p[0],7],p],['Operador','Almoxarife','Manutenção','Supervisor','Comercial','Pesquisa'][i],0,.24,true);
   add(8,[[-20,3.8],parking],'Acesso à empilhadeira',.1,.12,true);
 }else{
   const replay=withApproaches(sceneSchedule(s,frame.flows),s);
   const blocks=floorObstacles(s);
   for(const {flow:f,delay:t,duration:d,fabrication,partial} of replay){
     const name=[f.worker,f.label,partial?'parcial':f.qty.toLocaleString('pt-BR')+' '+f.unit].filter(Boolean).join(' · ');
     if(f.kind==='recebimento'){
       add(0,[[-33.2,3],[-28.2,3]],'Manobra na doca 1',t,t+d*.09);
       unload(f.to,name,t,d,partial);
     }else if(f.kind==='material')feed(f.from,f.to,name,t,d,f.waypoints);
     else if(f.kind==='producao'){
       if(fabrication)make(f.from,f.label,t-fabrication,fabrication);
       if(f.plannedRoute)add(4,f.plannedRoute,name,t,t+d);else store(f.from,f.to,name,t,d,f.waypoints?.slice(2));
     }else add(f.kind==='reserva'?5:f.kind==='entrega'?6:7,f.plannedRoute??f.waypoints??[f.from,f.to],name,t,t+d);
   }
   const tracks:ReturnType<typeof itinerary>[]=[];
   s.employees.forEach((e,i)=>{
     const place=employeePlace(s,i);
     if(!place.working)return;
     const path=itinerary(s,replay,i,place.point,blocks);
     tracks.push(path);
     for(const leg of path.legs)add(8,leg.points,e.name+' · deslocamento',leg.start,leg.end,true);
   });
   const clock=replayClock(tracks,replay);
   const screenTime=(phase:number)=>{
     let lo=0,hi=1;
     for(let i=0;i<20;i++){
       const mid=(lo+hi)/2;
       if(clock(mid)<phase)lo=mid;else hi=mid;
     }
     return (lo+hi)/2;
   };
   for(const path of paths){path.start=screenTime(path.start);path.end=screenTime(path.end);}
   s.shipments.filter(sh=>sh.status==='em_transito').forEach((sh,i)=>{
     const pos=(h:number)=>shipmentPosition(sh.kind,(h-sh.departedAtHour)/Math.max(1,sh.arrivesAtHour-sh.departedAtHour),i%3);
     const a=pos(s.hour-1),b=pos(s.hour);
     if(a.join()!==b.join())add(sh.kind==='recebimento'?0:6,[a,b],sh.description);
   });
 }
 return paths;
}
