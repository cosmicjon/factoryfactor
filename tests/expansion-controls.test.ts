import {provider} from '../src/game/licensing'
// Long-run sandbox fixture, independent of the free operating limit.
const free=provider.read
provider.read=()=> 'Bronze'
import {rentProperty,buyProperty} from '../src/game/engine';
import {plots} from '../src/game/modular';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/initialState';
import { reducer } from '../src/game/reducer';
import { ITEM_MODELS, TICK_MS } from '../src/game/content';
import { entitlementsFor } from '../src/game/entitlements';
import { MARKET_PROPERTIES, machineSlots, propertyCapacity } from '../src/game/properties';
import { storageCapacity } from '../src/game/selectors';
import { saveGame, loadGame, clearSave } from '../src/game/persistence';
import { floorPlan, equipmentPoint, warehousePoint, laboratoryPoint } from '../src/visual/plant-layout';
import { expeditionPallets } from '../src/visual/expedition-model';
import { employeePlace } from '../src/visual/model';
import type { GameState } from '../src/game/types';

function checkLayout(state: GameState) {
  const original = JSON.stringify(state), plan = floorPlan(state);
  const inside = ([x, z]: [number, number], halfX: number, halfZ: number, name: string) => {
    assert.ok(x - halfX > -27 && x + halfX < 27, `${name}: lateral boundary`);
    assert.ok(z - halfZ > plan.north + .6 && z + halfZ < plan.south, `${name}: outside enclosing shell`);
  };
  const stock = plan.sectors.find(s => s.id === 'estoque')!;
  for (let i = 0; i < plan.rackCount; i++) {
    const p = warehousePoint(i); inside(p, 1.8, .8, `rack ${i}`);
    assert.ok(p[1] - .8 >= stock.center[1] - stock.size[1] / 2, `rack ${i}: outside stock zone`);
  }
  const positions = new Set<string>();
  for (const area of plan.areas) {
    for (let i = 0; i < area.equipmentCount; i++) {
      const p = equipmentPoint(state, area.firstEquipment + i);
      inside(p, 1.5, 1.2, `machine ${i}`);
      assert.ok(p[1] - 1.2 > area.north && p[1] + 1.2 < area.south, 'machine in wrong unit');
      assert.ok(!positions.has(p.join(',')), 'duplicate machine position'); positions.add(p.join(','));
    }
  }
  assert.equal(positions.size, state.equipment.length, 'each real machine appears in exactly one plant');
  assert.equal(plan.areas.reduce((sum, area) => sum + area.slots, 0), machineSlots(state));
  for (let i = 0; i < state.laboratories; i++) inside(laboratoryPoint(state, i), 1.2, 1.4, `lab ${i}`);
  for(const pallet of expeditionPallets(state))inside(pallet.point,1.1,1.1,`pallet ${pallet.id}`);
  assert.equal(JSON.stringify(state), original, 'layout must not change game state');
  return plan;
}

let state = createInitialState();
state.tutorialCompleted = true; state.introSeen = true; state.persistenceEnabled = true;
state.cash = 50_000_000; state.hour = 101 * 24 + 8;
state.stock = ITEM_MODELS.map(item => ({ itemId: item.itemId, qty: 1, avgCost: item.unitCost, reorderPoint: 0, autoReorder: false, autoReorderQty: 1 }));
const initialPlan = checkLayout(state);
// The catalog's fifth and later stock items caused the original overhang.
assert.ok(state.stock.length > 4);
const initialCapacity = storageCapacity(state);
for (let i = 0; i < 20; i++) state = reducer(state, { type: 'EXPAND_STORAGE' });
const expanded = checkLayout(state);
assert.ok(storageCapacity(state) > initialCapacity);
// Only four free modular cells. Production storage must not add material racks or grow the shell.
assert.equal(expanded.rackCount,initialPlan.rackCount);
assert.equal(expanded.north,initialPlan.north);
assert.equal(expanded.palletRacks.length,initialPlan.palletRacks.length+4);
assert.equal(storageCapacity(state),initialCapacity+600);

// Acquire and return a real rental, using the original reducer and release rules.
state=reducer(state,{type:'RENT_PROPERTY',propertyId:'lote-0'});
const leased=state.properties.find(u=>u.propertyId==='lote-0')!;assert.ok(leased);
state=reducer(state,{type:'RELEASE_PROPERTY',unitId:leased.id});assert.ok(!state.properties.some(p=>p.id===leased.id));
for(const p of plots)state=reducer(state,{type:'BUY_PROPERTY',propertyId:p.propertyId});
assert.equal(state.properties.length,plots.length+1);
// Legacy non-modular units are only available in old games. Exercise the engine directly.
assert.ok(rentProperty(state,'interior-pequeno'));
const rented = state.properties.find(unit => unit.propertyId === 'interior-pequeno')!;
assert.ok(rented); assert.ok(checkLayout(state).areas.some(area => area.id === rented.id));
state = reducer(state, { type: 'RELEASE_PROPERTY', unitId: rented.id });
assert.ok(!checkLayout(state).areas.some(area => area.id === rented.id));

for(const model of MARKET_PROPERTIES)assert.ok(buyProperty(state,model.propertyId));
assert.equal(state.properties.length, MARKET_PROPERTIES.length + plots.length + 1);
const availableSlots = machineSlots(state);
for (let i = state.equipment.length; i < availableSlots; i++) state = reducer(state, { type: 'BUY_EQUIPMENT', modelId: state.equipment[0].modelId });
assert.equal(state.equipment.length, availableSlots);
state.laboratories = 16;
state.finishedGoods = Object.fromEntries(Array.from({ length: 35 }, (_, i) => [`fixture-${i}`, 5.75]));
const fullPlan = checkLayout(state);
assert.equal(propertyCapacity(state) + state.storageExpansion, storageCapacity(state));
// Operators follow their machine after the display is distributed across units.
const last = state.equipment[state.equipment.length - 1]; last.operators = ['test-operator'];
state.employees = [{ id: 'test-operator', name: 'Teste', role: 'operador', station: last.id, wage: 8, skill: 80, fatigue: 0, morale: 80, hiredDay: 1, lowMoraleDays: 0 }];
assert.equal(employeePlace(state, 0).point[1], equipmentPoint(state, state.equipment.length - 1)[1] + 1.65);

assert.equal(TICK_MS * 24 / 1000, 768, 'one normal-speed day lasts 12m48s');
for (const day of [1, 90, 91, 365, 1000]) for (const plan of ['gratuito', 'assinante'] as const) {
  const rights = entitlementsFor(plan, day, false);
  assert.ok(rights.podeControlarTempo); assert.equal(rights.motivo.tempo, null);
  assert.equal(rights.podeParticiparRanking, false, 'time controls must not unlock account-gated multiplayer');
}
for (const speed of [1, 2, 4] as const) {
  state = reducer(state, { type: 'SET_SPEED', speed }); assert.equal(state.speed, speed);
  state = { ...state, paused: false }; const before = state.hour;
  // GameProvider stops dispatching TICK while paused; the engine tick function
  // itself always advances one hour and remains unchanged.
  state = reducer(state, { type: 'TOGGLE_PAUSE' }); assert.equal(state.paused, true); assert.equal(state.hour, before);
  state = reducer(state, { type: 'TOGGLE_PAUSE' }); assert.equal(state.paused, false);
  state = reducer(state, { type: 'TICK' }); assert.equal(state.hour, before + 1);
}
// Restart removes the saved game and returns all original initial-state rules.
const storage = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) } });
assert.ok(saveGame(state)); assert.ok(loadGame()); clearSave(); assert.equal(loadGame(), null);
const reset = reducer(state, { type: 'RESET_GAME' });
assert.equal(reset.hour, createInitialState().hour); assert.equal(reset.equipment.length, 1);
assert.equal(reset.properties.length, 1); assert.equal(reset.tutorialCompleted, false); assert.equal(reset.paused, true);
checkLayout(reset);
console.log(JSON.stringify({ passed: true, stockItems: ITEM_MODELS.length, plants: fullPlan.areas.length, machineSlots: availableSlots, rackCount: fullPlan.rackCount, normalDaySeconds: TICK_MS * 24 / 1000, cases: ['stock enclosure', '20 expansions', 'rental acquisition and return', 'all properties acquired', 'one position per machine', 'finished stock and labs inside', 'operator follows machine', 'speed controls after day 90', 'pause/resume', 'restart and save removal', 'engine state immutability'] }, null, 2));

provider.read=free
