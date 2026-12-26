import type {Flow,Point} from './model';
import type {PalletPosition} from './expedition-model';
import {DOCKS} from './dock-layout';
import {clamp01} from './production-animation';

type Entry={flow:Flow;delay:number;duration:number};
export const dropPhase=.82;
export const isCounterExit=(f:Flow)=>f.kind==='venda'&&f.stage==='saida';
export const waitingAtCounter=(f:Flow,phase:number)=>isCounterExit(f)&&phase>=.54&&phase<.74;

// Short acceleration and braking ramps with a constant cruising speed.
function ramp(value:number){
  const t=clamp01(value), edge=.12;
  if(t<edge)return t*t/(2*edge*(1-edge));
  if(t>1-edge)return 1-(1-t)**2/(2*edge*(1-edge));
  return (t-edge/2)/(1-edge);
}

// Both the handler and the load stop at the same handover point.
export function travel(f:Flow,phase:number){
  if(!isCounterExit(f))return ramp((phase-.18)/.64);
  const path=f.waypoints??[];
  let total=0,stop=0;
  for(let i=1;i<path.length;i++){
    total+=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);
    if(same(path[i],DOCKS[3].staging))stop=total;
  }
  const split=total?stop/total:0;
  return split*ramp((phase-.12)/.42)+(1-split)*ramp((phase-.74)/.21);
}
const same=(a:Point,b:Point)=>a[0]===b[0]&&a[1]===b[1];

// A single reservation can fill multiple physical pallets and shelf levels.
export function visibleFrom(position:PalletPosition,replay:readonly Entry[]){
  const lots=position.overflowLots??[position.lot];
  let time=0;
  for(const {flow,delay,duration} of replay){
    const staged=flow.kind==='reserva'&&position.lot.zone==='contrato'&&!position.rackId;
    const waiting=flow.kind==='venda'&&flow.stage==='aguardando'&&position.lot.zone==='aguardo';
    const produced=flow.kind==='producao'&&position.lot.zone===flow.cargo;
    if(!staged&&!waiting&&!produced)continue;
    if(!lots.some(l=>l.productId===flow.itemId&&l.id===flow.lotId&&l.contractId===flow.contractId))continue;
    if(!staged&&(!same(flow.to,position.point)||position.qty>flow.qty))continue;
    time=Math.max(time,delay+dropPhase*duration);
  }
  return time;
}
