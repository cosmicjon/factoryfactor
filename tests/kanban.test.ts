import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/initialState';
import { worker } from './crew';
import { starter, home, type Cell } from '../src/game/modular';
import { reducer } from '../src/game/reducer';
import { tick } from '../src/game/engine';
import { ensure } from '../src/game/attributes';
import { configure, current, stored, volume, level, stockTotal, type Mode } from '../src/game/kanban';
import { employeePlace, observeHour } from '../src/visual/model';
import { projectDockHour } from '../src/visual/dock-model';
import { sceneSchedule } from '../src/visual/receiving';
const shelf: Cell = { lot: home, i: 0, k: 'shelf', r: 0 };
function fixture(n = 1) {
  const s = createInitialState();
  s.tutorialCompleted = true;
  s.paused = false;
  s.autoPauseImportant = false;
  s.cash = 100000;
  s.hour = 7;
  s.employees = [
    { ...worker('operador', 'O'), station: s.equipment[0].id },
    worker('almoxarife', 'A'),
    worker('supervisor', 'S'),
    worker('vendedor', 'V'),
  ];
  s.equipment[0].operators = ['O'];
  s.equipment[0].status = 'operando';
  s.stock.forEach((l) => (l.qty = l.itemId === 'epi' ? 10 : 220));
  return n
    ? reducer(s, {
        type: 'BUILD_PLAN',
        cells: [...starter, ...Array.from({ length: n }, (_, i) => ({ ...shelf, i }))],
      })
    : s;
}
const sample = fixture();
assert.equal(sample.kanban?.bins.length, 1);
assert.equal(employeePlace({ ...sample, hour: 8 }, 2).sector, 'financas');
assert.equal(employeePlace({ ...sample, hour: 8 }, 3).sector, 'vendas');
ensure(sample.employees[3]).pause = true;
assert.equal(employeePlace({ ...sample, hour: 8 }, 3).sector, 'rh');
for (const [value, tier] of [
  [30, 0],
  [35, 1],
  [55, 2],
  [75, 3],
]) {
  sample.employees[2].skill = value;
  assert.equal(level(sample), tier);
  assert.equal(configure(sample, 'turno', 15, 20, 90), tier === 3);
}
sample.employees.splice(2, 1);
assert.equal(current(sample), 'quantidade');
assert.ok(!configure(sample, 'minmax', 15, 20, 90));
function run(mode: Mode, n = 1) {
  let s = fixture(n);
  if (n) assert.ok(configure(s, mode, 40, 25, 95));
  if (mode === 'ordens')
    s = reducer(s, { type: 'CREATE_MANUFACTURING_ORDER', productId: 'sup-100', quantity: 10 });
  let refills = 0,
    picks = 0,
    central = 0;
  for (let i = 0; i < 10; i++) {
    const before = s;
    s = tick(s);
    const m = s.movement!;
    refills += m.done.filter((t) => t.kanban === 'refill').length;
    picks += m.done.filter((t) => t.kanban === 'pick').length;
    central += m.done.filter((t) => t.job === 'material' && !t.kanban).length;
    const f = projectDockHour(before, s, observeHour(before, s), []).frame;
    assert.ok(sceneSchedule(s, f.flows).every((e) => Number.isFinite(e.duration)));
    for (const flow of f.flows.filter((f) => f.kanban)) {
      assert.ok(flow.employeeId && flow.waypoints?.length);
    }
    for (const l of s.stock) {
      assert.ok(stored(s, l.itemId) <= l.qty + 1e-8);
      if (l.itemId === 'aco-1020')
        assert.ok(
          Math.abs(
            l.qty -
              (stockTotal(before, l.itemId) - (s.totalProduced - before.totalProduced) * 1.8 * 1.018) *
                (1 - 0.0002 * 0.2),
          ) < 1e-6,
        );
    }
    for (const bin of s.kanban?.bins ?? []) assert.ok(volume(bin) <= 90 + 1e-6);
    if (i === 0 && n) {
      assert.equal(m.done.find((t) => t.kanban === 'refill')?.employeeId, 'A');
      assert.equal(m.done.find((t) => t.kanban === 'pick')?.employeeId, 'O');
      assert.ok(f.flows.some((t) => t.kanban && t.employeeId === 'O'));
      const removed = reducer(s, { type: 'BUILD_PLAN', cells: starter });
      assert.equal(stored(removed, 'aco-1020'), 0);
      assert.equal(stockTotal(removed, 'aco-1020'), stockTotal(s, 'aco-1020'));
      s = JSON.parse(JSON.stringify(s));
    }
  }
  console.log(mode, n, { refills, picks, central, produced: s.totalProduced });
  if (n) assert.ok(picks > 0);
  if (mode === 'turno') assert.ok(refills <= n);
  if (mode === 'ordens') assert.equal(s.totalProduced, 10);
  return refills + central;
}
const baseline = run('quantidade', 0);
assert.ok(run('quantidade') < baseline);
run('ordens');
run('minmax');
run('turno');
run('turno', 2);
const shared = fixture(2);
shared.equipment.push({ ...structuredClone(shared.equipment[0]), id: 'segunda', operators: ['O2'] });
shared.employees.push({ ...worker('operador', 'O2'), station: 'segunda' });
configure(shared, 'turno', 40, 25, 95);
const both = tick(shared);
assert.equal(both.movement!.cycles!.length, 2);
assert.ok(both.totalProduced > 7);
assert.ok(
  Math.abs(220 - both.totalProduced * 1.8 * 1.018 - stockTotal(both, 'aco-1020') / (1 - 0.00004)) < 1e-6,
);
assert.ok(stored(both, 'aco-1020') > 0);
console.log('PASS · duas bancadas e estoque compartilhado');
assert.deepEqual(
  new Set(both.movement!.transfers!.filter((t) => !t.refill).map((t) => t.worker)),
  new Set(['O', 'O2']),
);
