import type { GameState } from './types';
import {inventory,parts} from './modular'
import { roleCount } from './selectors';

export const RACK_CAPACITY = 150;
export const RACK_STREETS = 4;
export const RACK_LEVELS = 3;
export const RACK_BAYS = 2;
export const MIXED_COLUMNS = 5;
export const MIXED_SLOTS = MIXED_COLUMNS * RACK_LEVELS;
export type RackExpansion = 1 | 2;

/** Existing units include two racks. Previously purchased +300 expansions
 * correspond to two more; deriving this preserves old saves without charging
 * again or changing their capacity. Organization bonuses do not create racks. */
export function palletRackCount(state:GameState):number {
  return inventory(state).filter(c=>c.k==='rack').length+legacyRacks(state)
}
export function legacyRacks(state:GameState):number {
  return Math.max(1,state.properties.filter(p=>!p.propertyId.startsWith('lote-')).length)*2-2+Math.floor(Math.max(0,state.storageExpansion??0)/RACK_CAPACITY);
}

export function storageExpansionQuote(state:GameState,racks:RackExpansion=2){
  const baseCapacity=RACK_CAPACITY*racks;
  return {
    racks,baseCapacity,
    capacity:baseCapacity*(roleCount(state,'almoxarife')>0?1.15:1),
    cost:parts.rack[1]*racks,
  };
}
