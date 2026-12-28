import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/initialState';
import { reducer } from '../src/game/reducer';
import { fits, storageAreas, materialSlots } from '../src/game/warehouse';
import { inventory, home, starter, type Cell } from '../src/game/modular';
import { orderStock } from '../src/game/engine';
import { materialBins } from '../src/visual/warehouse-layout';
import { defaults } from '../src/game/kanban';
import { loadGame, saveGame } from '../src/game/persistence';
import { worker } from './crew';
const s = createInitialState();
s.tutorialCompleted = s.persistenceEnabled = true;
s.stock = [{ ...s.stock[0], qty: 600 }];
const cell: Cell = { lot: home, i: 0, k: 'warehouse', r: 0 };
const build = (state: typeof s, cells: Cell[]) => reducer(state, { type: 'BUILD_PLAN', cells });
assert.equal(storageAreas(s).warehouse.free, 0);
assert(!fits(s, 'aco-1020', 376));
assert(fits(s, 'bem:sup-100', 1080));
assert(!fits(s, 'bem:sup-100', 1081));
const expanded = build(s, [...starter, cell]);
assert.equal(s.cash - expanded.cash, 3200);
assert.equal(storageAreas(expanded).warehouse.free, 150);
assert.equal(storageAreas(expanded).production.free, 675);
assert(orderStock(expanded, 'aco-1020', 150));
assert(!orderStock(expanded, 'aco-1020', 376));
assert.equal(storageAreas(expanded).warehouse.reserved, 150);
assert.equal(storageAreas(build(expanded, starter)).warehouse.capacity, 750);
assert(fits(expanded, 'aco-1020', 150, false));
expanded.stock[0].qty += 150;
expanded.shipments[0].status = 'concluido';
const bins = materialBins(expanded);
assert.deepEqual(bins[4].point, [-6, -9]);
assert.deepEqual(
  bins.map((b) => b.used),
  [150, 150, 150, 150, 150],
);
assert.equal(storageAreas(build(expanded, starter)).warehouse.capacity, 750);
const prod = build(s, [...starter, { ...cell, k: 'rack' }]);
assert.equal(storageAreas(prod).warehouse.free, 0);
assert.equal(storageAreas(prod).production.free, 825);
prod.finishedGoods['sup-100'] = 1320;
prod.stock[0].qty = 590;
assert(fits(prod, 'aco-1020', 10));
assert(!fits(prod, 'bem:sup-100', 1));
const pick = build(s, [...starter, { ...cell, k: 'shelf' }, { ...cell, i: 1, k: 'locker' }]);
assert(!fits(pick, 'aco-1020', 376));
assert(fits(pick, 'eixo', 150));
assert(!fits(pick, 'eixo', 1088));
pick.kanban = { ...defaults(), bins: [{ 'aco-1020': 90 }] };
pick.stock.push({ ...s.stock[0], itemId: 'eixo', qty: 150 });
assert.equal(storageAreas(pick).warehouse.free, 90);
assert.equal(storageAreas(pick).kanban.used, 90);
assert.equal(storageAreas(pick).used, 660);
assert.equal(
  materialSlots(pick).reduce((v, b) => v + b.used, 0),
  570,
);
pick.stock[0].qty += 90;
assert.equal(inventory(build(pick, starter)).length, 5);
const legacy = structuredClone(s);
legacy.stock[0].qty = 840;
legacy.storageExpansion = 300;
legacy.employees = [worker()];
let save = '';
Object.assign(globalThis, {
  localStorage: { getItem: () => save, setItem: (_: string, value: string) => (save = value) },
});
assert(saveGame(legacy));
const restored = loadGame()!;
assert.equal(restored.stock[0].qty, 840);
assert.equal(storageAreas(restored).production.free, 948.75);
assert(!fits(restored, 'aco-1020', 282));
assert(fits(restored, 'bem:sup-100', 1));
assert.equal(
  materialSlots(restored).reduce((v, b) => v + b.used, 0),
  840,
);
assert(saveGame(expanded));
assert.equal(storageAreas(loadGame()!).warehouse.capacity, 750);
console.log(
  'PASS dedicated capacity, picking, cabinets, modular slots, inbound reservations, legacy saves',
);
