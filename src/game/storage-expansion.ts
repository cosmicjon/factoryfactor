import type { GameState } from './types';
import { roleCount, storageCapacity } from './selectors';

export const RACK_CAPACITY = 150;
export const RACK_STREETS = 4;
export const RACK_LEVELS = 3;
export const RACK_BAYS = 2;
export type RackExpansion = 1 | 2;

/** Existing units include two racks. Previously purchased +300 expansions
 * correspond to two more; deriving this preserves old saves without charging
 * again or changing their capacity. Organization bonuses do not create racks. */
export function palletRackCount(state:GameState):number {
  return Math.max(1,state.properties.length)*2+Math.floor(Math.max(0,state.storageExpansion??0)/RACK_CAPACITY);
}

export function storageExpansionQuote(state:GameState,racks:RackExpansion=2){
  const baseCapacity=RACK_CAPACITY*racks;
  return {
    racks,baseCapacity,
    capacity:baseCapacity*(roleCount(state,'almoxarife')>0?1.15:1),
    cost:Math.round((6000+storageCapacity(state)*4)*racks/2),
  };
}
