import {fixedCount} from '../game/warehouse'
import {plot,extras,point,home,inside} from "../game/modular";
import type { PendingSale } from './model';
import type { GameState, ViewId } from '../game/types';
import { machineSlots, propertyModel } from '../game/properties';
import { MIXED_COLUMNS, legacyRacks, RACK_STREETS } from '../game/storage-expansion';

export type LayoutPoint = [number, number];
export const RACK_STREET_X = [-7.2,-2.4,2.4,7.2];
export interface PalletRack { lot?:string; id:string; street:number; point:LayoutPoint; bays:LayoutPoint[] }
export interface PlantArea {
  id: string;
  name: string;
  firstSlot: number;
  slots: number;
  firstEquipment: number;
  equipmentCount: number;
  north: number;
  south: number;
  center: LayoutPoint;
}
export const productionSlotPoint = (slot: number): LayoutPoint => [-6 + (slot % 3) * 6, 4 - Math.floor(slot / 3) * 5];
export const warehousePoint = (index: number): LayoutPoint => [-21 + (index % 2) * 5, -3 - Math.floor(index / 2) * 5];

/** Equipment has no property ID in the engine. These are display positions in
 * acquisition order, constrained by each property's real machine slots. Stock,
 * production and logistics remain the engine's shared company-wide operation. */
export function plantAreas(state: GameState): PlantArea[] {
  let row = 0, equipment = 0;
  return state.properties.filter(u=>!plot(u.propertyId)).map(unit => {
    const inherited=unit.propertyId===home
    const model = {...propertyModel(unit.propertyId)}
    if(inherited)model.machineSlots=inside(state,'bay').length
    const rows = inherited?3:Math.max(1, Math.ceil(model.machineSlots / 3));
    const firstSlot = row * 3;
    const north = inherited?-12:productionSlotPoint(firstSlot + (rows - 1) * 3)[1] - 2.5;
    const south = inherited?6:productionSlotPoint(firstSlot)[1] + 2.5;
    const area: PlantArea = {
      id: unit.id, name: model.name, firstSlot, slots: model.machineSlots,
      firstEquipment: equipment, equipmentCount: state.equipment.filter((_,i)=>{const bay=state.slotOrder?.[i]??i;return bay>=equipment&&bay<equipment+model.machineSlots}).length,
      north, south, center: [0, (north + south) / 2],
    };
    row += rows;
    equipment += model.machineSlots;
    return area;
  });
}

export function equipmentPoint(state: GameState, index: number): LayoutPoint {
  index=state.slotOrder?.[index]??index
  const slot=inside(state,'bay')[index]
  if(slot)return point(slot)
  const areas = plantAreas(state);
  const area = areas.find(unit => index >= unit.firstEquipment && index < unit.firstEquipment + unit.slots);
  if (area) return productionSlotPoint(area.firstSlot + index - area.firstEquipment);
  const bay=extras(state,'bay')[index-areas.reduce((n,a)=>n+a.slots,0)]
  if(bay)return point(bay)
  // Preserve visibility for old/imported states that exceed their slot count.
  const end = areas[areas.length - 1];
  const firstFree = end ? end.firstSlot + Math.ceil(end.slots / 3) * 3 : 0;
  return productionSlotPoint(firstFree + Math.max(0, index - machineSlots(state)));
}

export interface FloorPlan {
  north: number;
  south: number;
  centerZ: number;
  depth: number;
  rackCount: number;
  researchZ: number;
  researchX: number;
  productionNorth: number;
  mixedRacks: PalletRack[];
  palletRacks: PalletRack[];
  logisticsAreas: {center:LayoutPoint;size:LayoutPoint}[];
  areas: PlantArea[];
  sectors: { id: ViewId; name: string; color: string; center: LayoutPoint; size: LayoutPoint }[];
}
export function floorPlan(state: GameState, pending:readonly PendingSale[]=[]): FloorPlan {
  const areas = plantAreas(state);
  const rackCount=fixedCount(state)
  const warehouseNorth = warehousePoint(rackCount - 1)[1] - 2.5;
  const lastEquipment = 1.5;
  // Reserve exactly the purchased machine bays, without an empty three-row hall.
  const productionNorth = Math.min(lastEquipment, ...areas.map(area => area.north));
  // Research moves behind raw materials and only grows when laboratories exist.
  const researchColumns = Math.min(3, Math.max(1, state.laboratories));
  const researchWidth = researchColumns * 3.5 + 1;
  const researchRows = Math.max(1, Math.ceil(state.laboratories / 3));
  const researchX = -23 + researchWidth / 2;
  const researchZ = warehouseNorth - 3.5;
  const researchNorth = researchZ - (researchRows - 1) * 4.5 - 2.25;
  const palletRacks:PalletRack[]=Array.from({length:legacyRacks(state)},(_,index)=>{
    const street=index%RACK_STREETS,x=RACK_STREET_X[street],front=productionNorth-3.4-Math.floor(index/RACK_STREETS)*6;
    return {id:`rack-${index+1}`,street:street+1,point:[x,front-1.2] as LayoutPoint,bays:[[x,front],[x,front-2.4]] as LayoutPoint[]};
  });
  palletRacks.unshift(...inside(state,'rack').map((c,i)=>{
    const [x,z]=point(c)
    return {lot:c.lot,id:'rack-'+(i+1),street:c.i%3+1,point:[x,z] as LayoutPoint,bays:[[x,z+1.2],[x,z-1.2]] as LayoutPoint[]}
  }))
  palletRacks.forEach((r,i)=>r.id='rack-'+(i+1))
  const racksNorth=Math.min(...palletRacks.flatMap(rack=>rack.bays.map(p=>p[1])))-2.5;
  // Building size depends on owned capacity and installed work areas, never on
  // the number of lots. Unused central space becomes expedition floor space.
  const core=state.properties.reduce((v,p)=>v+propertyModel(p.propertyId).capacity,0)+(state.storageExpansion??0)
  const capacityNorth = -19 - Math.max(0, Math.ceil((core - 900) / 600)) * 2.5;
  const north = Math.min(capacityNorth, warehouseNorth - 1.5, researchNorth - 1.5, productionNorth - 6,racksNorth-4.2);
  const mixedRacks:PalletRack[]=Array.from({length:MIXED_COLUMNS},(_,i)=>{
    const point:LayoutPoint=[(i-(MIXED_COLUMNS-1)/2)*3.5,north+2.45];
    return {id:'MX-'+(i+1),street:0,lot:home,point,bays:[point]};
  });
  for(const c of extras(state,'rack')){
    const [x,z]=point(c)
    palletRacks.push({lot:c.lot,id:'rack-'+(palletRacks.length+1),street:c.i%4+1,point:[x,z],bays:[[x,z+1.2],[x,z-1.2]]})
  }
  const south = 19;
  const area = (id: ViewId, name: string, color: string, x: number, front: number, back: number, width: number) =>
    ({ id, name, color, center: [x, (front + back) / 2] as LayoutPoint, size: [width, front - back] as LayoutPoint });
  const logisticsAreas = [
    {center:[17,(6.5+north+1.5)/2] as LayoutPoint,size:[12,6.5-north-1.5] as LayoutPoint},
    {center:[0,(productionNorth-1+north+1.5)/2] as LayoutPoint,size:[19,productionNorth-1-north-1.5] as LayoutPoint},
  ];
  return {
    north, south, centerZ: (north + south) / 2, depth: south - north, rackCount, researchZ, researchX, productionNorth, mixedRacks, palletRacks, logisticsAreas, areas,
    sectors: [
      area('estoque', 'Estoque compartilhado', '#e8aa42', -17, 6.5, Math.min(-10.5, warehouseNorth), 12),
      area('producao', 'Produção', '#00a79d', 0, 6.5, productionNorth, 19),
      area('logistica', 'Logística', '#5e97e9', 17, 6.5, north+1.5, 12),
      area('logistica', 'Estoque misto', '#5e97e9', 0, productionNorth-1, north+1.5, 19),
      area('rh', 'Equipe', '#b791ed', -17, 16, 8, 12),
      area('financas', 'Finanças', '#69b49e', -3, 16, 8, 12),
      area('vendas', 'Vendas', '#ee9064', 11, 16, 8, 12),
      area('pd', 'Engenharia', '#86a9dd', researchX, researchZ + 2.25, researchNorth, researchWidth),
    ],
  };
}

export function laboratoryPoint(state: GameState, index: number): LayoutPoint {
  return [-21 + (index % 3) * 3.5, floorPlan(state).researchZ - Math.floor(index / 3) * 4.5];
}

// Dimensions shared by the scene and the path planner. A 2.8 m entrance faces the aisle.
export const offices=[-17,-3,11]
export const officeWalls=offices.flatMap(x=>[
 {x:x-2.25,z:8.1,w:7.5,d:.2,h:2.35},
 {x:x+5.15,z:8.1,w:1.7,d:.2,h:2.35},
 {x:x-6,z:12.05,w:.2,d:8.1,h:2.05},
 {x:x+6,z:12.05,w:.2,d:8.1,h:2.05},
 {x,z:16,w:12,d:.2,h:1.1}
])
export const workshop=(s:GameState):LayoutPoint=>[-24.45,floorPlan(s).researchZ]
