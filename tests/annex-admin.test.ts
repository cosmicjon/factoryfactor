import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/initialState';
import { reducer } from '../src/game/reducer';
import { tick } from '../src/game/engine';
import { worker } from './crew';
import { starter } from '../src/game/modular';
import { storageAreas } from '../src/game/warehouse';
import { materialBins, materialRoutes } from '../src/visual/warehouse-layout';
import { receivingPath } from '../src/visual/receiving';
import { expeditionPallets } from '../src/visual/expedition-model';
import { receiveFinished } from '../src/game/finished-goods';
import { employeePlace } from '../src/visual/model';
import { delegateFor } from '../src/game/delegation';
import { supervisorFactor, demandFor } from '../src/game/selectors';
import { ensure } from '../src/game/attributes';
import { beginMoves, schedule } from '../src/game/movement';
import { administer } from '../src/game/administration';

function base() {
  const s = createInitialState();
  s.paused = s.autoPauseImportant = false;
  s.tutorialCompleted = s.persistenceEnabled = true;
  s.cash = 200000;
  s.hour = 7;
  return s;
}
const lot = 'lote-0';
let s = reducer(base(), { type: 'BUY_PROPERTY', propertyId: lot });
s = reducer(s, {
  type: 'BUILD_PLAN',
  cells: [
    ...starter,
    { lot, i: 0, k: 'warehouse', r: 0 },
    { lot, i: 1, k: 'warehouse', r: 0 },
    { lot, i: 2, k: 'rack', r: 0 },
    { lot, i: 3, k: 'rack', r: 0 },
  ],
});
const bins = materialBins(s);
assert.equal(bins.length, 6);
assert(bins.every((b) => b.used > 0 && b.used < b.capacity));
assert(Math.abs(bins.reduce((v, b) => v + b.used, 0) - storageAreas(s).warehouse.used) < 1e-7);
const next = structuredClone(s);
next.stock[0].qty += 300;
const destinations = materialRoutes(s, next).receive('aco-1020', 300);
assert(Math.abs(destinations.reduce((v, b) => v + b.qty, 0) - 300) < 1e-7);
assert(destinations.some((b) => b.to[0] < -35));
const keys = receivingPath(bins[4].point, false, false, s);
assert(keys.some((k) => k.x === -55 && k.z === -10));
for (let i = 0; i < 4; i++) receiveFinished(s, 'sup-100', 40, 80);
const ready = expeditionPallets(s);
assert(ready.some((b) => b.point[0] < -35));
assert.equal(
  ready.reduce((v, b) => v + b.qty, 0),
  160,
);
s = reducer(base(), { type: 'SEARCH_CANDIDATES', channel: 'recepcao', role: 'gestorRH' });
assert.equal(s.candidates[0].role, 'gestorRH');
s = reducer(s, { type: 'HIRE', candidateId: s.candidates[0].id });
assert.equal(s.employees[0].role, 'gestorRH');
s.hour = 8;
assert.equal(employeePlace(s, 0).sector, 'rh');
s = base();
s.employees = [
  worker('supervisor'),
  worker('pesquisador'),
  worker('vendedor'),
  worker('gestorRH'),
  worker('operador'),
];
assert.equal(delegateFor(s, 'rh'),null);
s.hour = 8;
assert.equal(delegateFor(s, 'rh')?.role, 'gestorRH');
assert.equal(delegateFor(s, 'escalas')?.role, 'supervisor');
s.hour = 7;
assert.equal(supervisorFactor(s), 1);
s.employees[4].morale = 30;
s.marketingBudget = 3000;
s.activeInitiatives = [{ initiativeId: 'reciclagem', progress: 0 }];
s.laboratories = 1;
s.research = { kind: 'produto', techId: 'test', daysDone: 0 };
for (const area of ['rh', 'marketing', 'sustentabilidade', 'pesquisa'] as const)
  s = reducer(s, { type: 'SET_DELEGATION', area, enabled: true });
const after = tick(s);
assert.equal(after.administration?.work.filter((w) => w.done).length, 4);
assert(after.employees[4].wage > s.employees[4].wage);
assert(after.researchPoints > s.researchPoints);
assert(after.activeInitiatives[0].progress > 0);
assert(
  demandFor(after, after.products[0]) >
    demandFor({ ...after, administration: undefined }, after.products[0]),
);
assert.equal(employeePlace(after, 0).task, 'Inspeção ambiental');
assert.equal(tick(after).researchPoints, after.researchPoints);
const slow = base();
slow.employees = [{ ...worker('pesquisador'), skill: 32 }];
slow.delegation.pesquisa = true;
slow.laboratories = 1;
slow.research = s.research;
let progress = tick(slow);
assert.equal(progress.researchPoints, slow.researchPoints);
progress = tick(tick(progress));
assert.equal(progress.researchPoints, slow.researchPoints + 1);
assert(!progress.events.some((e) => e.message.includes('Ensaio')));
const rest = structuredClone(s);
rest.employees.forEach((e) => {
  e.fatigue = 99;
  ensure(e);
});
assert.equal(tick(rest).administration?.work.length, 0);
rest.hour = 21;
assert.equal(tick(rest).administration?.work.length, 0);
const busy = base();
busy.hour = 9;
busy.employees = [worker('supervisor')];
busy.activeInitiatives = s.activeInitiatives;
busy.delegation.sustentabilidade = true;
beginMoves(busy);
assert(schedule(busy, [{ job: 'material', key: 'x', label: 'Insumos', qty: 10 }]));
administer(
  busy,
  () => {},
  () => {},
);
assert.equal(busy.administration?.work.length, 0);
console.log('PASS annex occupancy and route, HR recruitment, workload, quality, feedback and shifts');
