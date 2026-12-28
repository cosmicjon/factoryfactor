export type DockPoint = [number, number];
export const DOCKS = {
  1: { number: 1, label: 'Doca 1 · Recebimento', sector: 'estoque', color: '#dda63e', point: [-26, 3] as DockPoint, staging: [-24, 3] as DockPoint, street: [-31, 3] as DockPoint },
  2: { number: 2, label: 'Doca 2 · Contratos', sector: 'logistica', color: '#548ddd', point: [26, -6] as DockPoint, staging: [23, -6] as DockPoint, street: [31, -6] as DockPoint },
  3: { number: 3, label: 'Doca 3 · Balcão', sector: 'logistica', color: '#d39754', point: [26, 5] as DockPoint, staging: [23, 5] as DockPoint, street: [31, 5] as DockPoint },
} as const;
export const FINISHED_ZONES = { contrato: [13, 3.3] as DockPoint, balcao: [17, 3.3] as DockPoint };
export type CargoStyle = 'insumo' | 'contrato' | 'balcao';
export function finishedPoint(style: 'contrato'|'balcao', index: number): DockPoint {
  const base=FINISHED_ZONES[style];
  return [base[0]+(index%2)*1.9,index<8?base[1]+Math.floor(index/2)*2.4:-14-Math.floor((index-8)/2)*2.4];
}
// Only the transverse MX row uses 3.5 m spacing north of the modular floor.
const mixedRow=([x,z]:DockPoint)=>z<-12&&Math.abs(x)<=7&&x%3.5===0;
/** Paths through the named dock, including a real turning point at its threshold. */
export function dockExitPath(number: 2|3, from: DockPoint,crossAisleZ=1): DockPoint[] {
  const d=DOCKS[number];
  const aisle:DockPoint[] = mixedRow(from)
    ? [[from[0],from[1]+1.95],[10,from[1]+1.95],[10,7],[24,7]]
    : Math.abs(from[0])<=7 && from[1]>-12
    ? [[from[0]+2.1,from[1]],[from[0]+2.1,7],[24,7]]
    : from[0]<11
    ? [[from[0]+2.1,from[1]],[from[0]+2.1,crossAisleZ],[10,crossAisleZ],[10,7],[24,7]]
    : [[from[0],from[1]+1.2],[24,from[1]+1.2]];
  return [from,...aisle,[24,d.point[1]],d.point,d.street];
}
/** Approach a pallet through the gap in front of its row and the side aisles. */
export function palletApproach(to:DockPoint,crossAisleZ=1):DockPoint[]{
  if(mixedRow(to))return [[10,7],[10,to[1]+1.95],[to[0],to[1]+1.95],to];
  if(Math.abs(to[0])<=7&&to[1]>-12)return [[to[0]+2.1,7],[to[0]+2.1,to[1]],to];
  if(to[0]<11)return [[10,7],[10,crossAisleZ],[to[0]+2.1,crossAisleZ],[to[0]+2.1,to[1]],to];
  return [[24,7],[24,to[1]+1.2],[to[0],to[1]+1.2],to];
}
export function palletTransferPath(from:DockPoint,to:DockPoint,fromCrossAisleZ=1,toCrossAisleZ=fromCrossAisleZ):DockPoint[]{
  return [...palletApproach(from,fromCrossAisleZ)].reverse().concat(palletApproach(to,toCrossAisleZ));
}
export function shipmentPosition(kind:'recebimento'|'entrega',progress:number,lane=0):DockPoint {
  const d=DOCKS[kind==='recebimento'?1:2];
  const x=kind==='recebimento'?-31-lane*.8:31+lane*.8;
  const route:DockPoint[]=[[x,20],[x,d.point[1]],d.point];
  return alongDockPath(kind==='recebimento'?route:[...route].reverse(),progress);
}
export function alongDockPath(points:DockPoint[],progress:number):DockPoint {
  const p=Math.max(0,Math.min(1,progress));
  if(p===1)return [...points[points.length-1]];
  const lengths=points.slice(1).map((q,i)=>Math.hypot(q[0]-points[i][0],q[1]-points[i][1]));
  let distance=lengths.reduce((a,b)=>a+b,0)*p;
  for(let i=0;i<lengths.length;i++){
    if(lengths[i]>0&&distance<=lengths[i]){const t=distance/lengths[i];return [points[i][0]+(points[i+1][0]-points[i][0])*t,points[i][1]+(points[i+1][1]-points[i][1])*t];}
    distance-=lengths[i];
  }
  return [...points[points.length-1]];
}
