import assert from 'node:assert/strict';
import { createSession, DEFAULT_SETTINGS } from '../src/visual/session-model';
import { tick } from '../src/game/engine';
import { ensure } from '../src/game/attributes';
import { makeRng } from '../src/game/rng';
import { reducer } from '../src/game/reducer';
import type { RoleId } from '../src/game/types';
// Stress fixture. Pre-funded to isolate shift, memory and interaction behavior.
Math.random = makeRng(20261222);
let s = createSession('new', DEFAULT_SETTINGS);
s.cash = 500000;
s.paused = false;
s.autoPauseImportant = false;
const roster: [string, RoleId, number][] = [
  ['Jorge Nakamura', 'operador', 46],
  ['Heitor Bandeira', 'operador', 67],
  ['Elaine Ferraz', 'operador', 22],
  ['Helena Vasques', 'supervisor', 93],
  ['Diego Ramalho', 'almoxarife', 27],
  ['Ivone Carvalho', 'manutencao', 71],
  ['Lucas Andrade', 'vendedor', 35],
  ['Karina Duarte', 'pesquisador', 48],
];
s.employees = roster.map(([name, role, skill], i) => ({
  name,
  role,
  skill,
  id: 'emp' + i,
  station: i === 0 ? s.equipment[0].id : null,
  fatigue: i === 0 ? 98 : 0,
  morale: 75,
  hiredDay: 1,
  wage: 40,
  lowMoraleDays: 0,
}));
s.equipment[0].operators = ['emp0'];
s.equipment[0].status = 'operando';
s.stock.forEach((r) => (r.qty = r.itemId === 'epi' ? 1000 : 200));
let exchanges = 0,
  pauses = 0,
  lines = 0;
for (let i = 0; i < 2160; i++) {
  if (i === 1080) s = JSON.parse(JSON.stringify(s));
  if (i % 120 === 0) s = reducer(s, { type: 'TRAIN', id: 'emp2' });
  s = tick(s);
  assert.ok(!s.paused);
  const cues = s.people?.lines ?? [];
  assert.ok(cues.length <= 3);
  lines += cues.length;
  exchanges += Number(cues.some((c) => c.reply));
  for (const e of s.employees) {
    const l = ensure(e);
    pauses += Number(l.pause);
    for (const n of [e.fatigue, e.morale, e.skill, l.motivation, l.health, l.stress, l.mental])
      assert.ok(n >= 0 && n <= 100);
    assert.ok(l.memory.length <= 12);
    if (l.pause) assert.ok(!s.movement?.done.some((t) => t.employeeId === e.id));
  }
}
assert.ok(pauses && exchanges && s.totalProduced);
assert.ok(s.employees[2].skill > 22);
console.log({
  hour: s.hour,
  employees: s.employees.length,
  produced: s.totalProduced,
  exchanges,
  lines,
  pauses,
  skill: s.employees[2].skill,
});
