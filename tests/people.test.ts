import assert from 'node:assert/strict';
import { createSession, DEFAULT_SETTINGS } from '../src/visual/session-model';
import { reducer } from '../src/game/reducer';
import { assessment, ensure, profile, remember, pace } from '../src/game/attributes';
import { searchCandidates } from '../src/game/candidates';
import { beginMoves, schedule } from '../src/game/movement';
import { preparePeople, finishPeople } from '../src/game/people';
import { cues } from '../src/visual/employeeVisual';
import { tick } from '../src/game/engine';
import type { Employee } from '../src/game/types';
const base = () => createSession('new', DEFAULT_SETTINGS);
const employee = (id: string, name: string, skill: number): Employee => ({
  id,
  name,
  skill,
  role: 'operador',
  wage: 20,
  hiredDay: 1,
  station: null,
  morale: 76,
  lowMoraleDays: 0,
  fatigue: 0,
});
const pool = base();
pool.reputation = 100;
const names = new Set<string>();
for (const channel of ['recepcao', 'campanha', 'agencia'] as const) {
  for (;;) {
    const entries = searchCandidates(pool, channel);
    if (!entries.length) break;
    for (const c of entries) {
      assert.notEqual(profile(c.name).trait, 'Versátil');
      names.add(c.name);
      pool.hiredCandidateIds.push(c.id);
    }
  }
}
assert.equal(names.size, 30);
let s = base();
s = reducer(s, { type: 'SEARCH_CANDIDATES', channel: 'recepcao' });
const id = s.candidates[0].id;
for (let i = 0; i < 3; i++) s = reducer(s, { type: 'ASSESS', id });
assert.equal(s.people?.assessed?.[id], 2);
s = reducer(s, { type: 'HIRE', candidateId: id });
const hired = s.employees[0];
assert.equal(assessment(s, hired)[1], '?');
const cash = s.cash; const beforeTraining=s.closing!.cycles.recrutamento.cost;
for (let i = 0; i < 2; i++) s = reducer(s, { type: 'TRAIN', id: hired.id });
assert.equal(s.cash,cash); assert.equal(s.closing!.cycles.recrutamento.cost,beforeTraining+200);
for (let i = 0; i < 9; i++) s = tick(s);
assert.equal(s.employees[0].life?.training, 0);
assert.notEqual(assessment(s, s.employees[0])[1], '?');
assert.ok(s.employees[0].life!.xp > 0);
s = reducer(s, { type: 'SPEECH_MODE', mode: 'icons' });
assert.deepEqual(JSON.parse(JSON.stringify(s.people)), s.people);
const legacy = base(),
  op = employee('op', 'Elaine Ferraz', 22);
legacy.employees = [op];
op.fatigue = 99;
op.station = legacy.equipment[0].id;
legacy.equipment[0].operators = ['op'];
legacy.equipment[0].status = 'operando';
const paused = tick(legacy);
assert.equal(op.life, undefined);
assert.ok(paused.employees[0].life?.pause);
assert.ok(paused.people?.lines?.some((l) => l.symbol === '💤'));
assert.equal(paused.totalProduced, legacy.totalProduced);
assert.ok(!schedule(paused, [{ job: 'material', qty: 1, label: 'Aço', key: 'aco' }]));
let rested = paused;
for (let i = 0; i < 5; i++) rested = tick(rested);
assert.ok(!rested.employees[0].life?.pause);
assert.ok(rested.employees[0].fatigue < 80);
const peers = base();
const a = employee('1', 'Heitor Bandeira', 67),
  b = employee('2', 'Elaine Ferraz', 22);
peers.employees = [a, b];
assert.notEqual(pace(a, 'material'), pace(b, 'material'));
for (let day = 0; day < 10; day++)
  for (let h = 8; h < 18; h++) {
    peers.hour = day * 24 + h;
    beginMoves(peers);
    preparePeople(peers);
    finishPeople(peers);
    assert.ok(peers.people!.lines!.length <= 3);
  }
assert.ok(ensure(b).relations[a.id].affinity > 0);
assert.ok(ensure(b).xp > 0);
assert.ok(ensure(b).memory.some((m) => m.text.includes('mentoria')));
for (let i = 0; i < 20; i++) remember(a, i, 'Lembrete ' + i);
assert.equal(ensure(a).memory.length, 12);
const fired = reducer(peers, { type: 'FIRE', employeeId: a.id });
assert.equal(fired.employees[0].life?.relations[a.id], undefined);
const notices = cues(base(), [
  {
    kind: 'material',
    sender: a.id,
    recipient: b.id,
    start: 0,
    end: 0.1,
    key: 'a',
    destination: [1, 2],
    origin: [3, 4],
  },
]);
assert.equal(notices.length, 2);
assert.equal(notices[0].end, notices[1].start);
console.log('PASS · 30 perfis, treinamento, pausa, memória e mentoria');
