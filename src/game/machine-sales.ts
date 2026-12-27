import type {Equipment,GameState} from './types';
import {equipmentModel} from './content';
import {machineSlots} from './properties';
import {inside,extras,plots} from './modular';

export function salePrice(eq:Equipment){
  if(eq.status==='quebrado')return 0;
  const condition=Math.max(0,Math.min(100,eq.integrity))/100;
  const age=1/(1+Math.max(0,eq.hoursRun)/3000);
  return Math.floor(equipmentModel(eq.modelId).price*.65*condition*age);
}

export function bayOrder(s:GameState){
  const free=new Set(Array.from({length:machineSlots(s)},(_,i)=>i));
  const order:number[]=[];
  for(const n of s.slotOrder??[])if(free.delete(n))order.push(n);
  return [...order,...free];
}
export function bayName(s:GameState,n:number){
  const annex=extras(s,'bay');
  const cell=inside(s,'bay')[n]??annex[n-machineSlots(s)+annex.length];
  const place=plots.find(p=>p.propertyId===cell?.lot)?.name??'Galpão';
  return 'Vaga '+(n+1)+(cell?' · '+place+' · célula '+(cell.i+1):'');
}

// Keep equipment indices paired with their physical bays, including after a swap.
export function detachMachine(s:GameState,eq:Equipment){
  const i=s.equipment.indexOf(eq);
  if(i<0||eq.status==='operando'||eq.status==='manutencao')return false;
  const order=bayOrder(s);
  const [released]=order.splice(i,1);
  s.equipment.splice(i,1);
  if(released!==undefined)order.splice(s.equipment.length,0,released);
  s.slotOrder=order;
  for(const e of s.employees)if(e.station===eq.id)e.station=null;
  for(const t of s.tools)if(t.installedOn===eq.id)t.installedOn=null;
  if(s.machineProducts)delete s.machineProducts[eq.id];
  if(s.workingEquipment)s.workingEquipment=s.workingEquipment.filter(id=>id!==eq.id);
  for(const q of s.workforce?.overtime??[]){
    if(q.day!==Math.floor(s.hour/24)+1||!q.equipmentIds.includes(eq.id))continue;
    q.equipmentIds=q.equipmentIds.filter(id=>id!==eq.id);
    if(!q.equipmentIds.length)q.status='expirada';
  }
  return true;
}
