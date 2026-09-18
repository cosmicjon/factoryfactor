import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createInitialState } from '../src/game/initialState';
import { post, tick } from '../src/game/engine';
import { financeSnapshot, observeFinance } from '../src/visual/finance-model';
import { FinanceScene } from '../src/visual/finance-scene';
import type { GameState, Loan } from '../src/game/types';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
function base(hour = 8): GameState {
  const state = createInitialState(); state.hour = hour; state.introSeen = true;
  state.tutorialCompleted = true; state.persistenceEnabled = true; state.paused = false;
  state.cash = 100_000; state.ledger = []; return state;
}
const before = base(), after = structuredClone(before);
post(after, 'venda', 'Venda de teste', 123.456);
post(after, 'salario', 'Salário de teste', -40.25);
post(after, 'insumo', 'Material para estoque', -65.125, 'caixa');
post(after, 'cmv', 'Material consumido', -15, 'resultado');
const savedBefore = JSON.stringify(before), savedAfter = JSON.stringify(after);
const event = observeFinance(before, after), snapshot = financeSnapshot(after);
near(event.incoming, 123.456); near(event.outgoing, 105.375); near(event.nonCash, -15);
near(event.incoming - event.outgoing, after.cash - before.cash);
near(snapshot.incoming, event.incoming); near(snapshot.outgoing, event.outgoing);
assert.equal(snapshot.entries, 3); assert.equal(event.entryIds.length, 4);
assert.ok(event.notices.some(notice => notice.text.includes('sem caixa')));
assert.equal(JSON.stringify(before), savedBefore); assert.equal(JSON.stringify(after), savedAfter);
assert.equal(observeFinance(null, after).notices.length, 0, 'do not replay an existing saved ledger');
assert.equal(observeFinance(after, structuredClone(after)).notices.length, 0, 'no duplicate notices on rerender');

// Same-hour actions must animate even if the net cash change is exactly zero.
const balanced = structuredClone(after);
post(balanced, 'venda', 'Entrada compensada', 50); post(balanced, 'outros', 'Saída compensada', -50);
near(balanced.cash, after.cash); const paired = observeFinance(after, balanced);
near(paired.incoming, 50); near(paired.outgoing, 50); assert.equal(paired.entryIds.length, 2);

// New receivables are paper claims. The engine posts their cash only on payment.
const receivable = base(23);
receivable.receivables.push({ id: 'pending', client: 'Cliente', description: 'Consignação', amount: 321.75, dueDay: 2 });
const pending = observeFinance(base(23), receivable);
near(pending.incoming, 0); near(pending.receivableAdded, 321.75);
assert.ok(pending.notices.some(notice => notice.kind === 'receber'));
const paid = tick(receivable), payment = observeFinance(receivable, paid);
assert.equal(paid.receivables.length, 0); near(payment.incoming, 321.75);
assert.ok(payment.notices.some(notice => notice.kind === 'entrada' && notice.text.includes('Contratos')));
assert.ok(payment.notices.some(notice => notice.id.startsWith('close:')));
near(payment.incoming - payment.outgoing, paid.cash - receivable.cash);
const pruned = { ...paid, ledger: [] };
assert.equal(observeFinance(paid, pruned).entryIds.length, 0, 'pruning history is not a new payment');

const loan: Loan = { id: 'loan', lenderId: 'test', lender: 'Banco', principal: 1000, outstanding: 1000, monthlyRate: .01, termMonths: 12, installmentsPaid: 0, installment: 88.85, nextPaymentDay: 3, startDay: 1, lateInstallments: 0, status: 'ativo' };
const debt = base(23); debt.loans = [loan];
const tomorrow = { ...structuredClone(debt), hour: 24 };
assert.ok(observeFinance(debt, tomorrow).notices.some(notice => notice.text.includes('amanhã')));
assert.equal(observeFinance(tomorrow, { ...tomorrow, hour: 25 }).notices.length, 0, 'do not repeat a deadline every hour');
const late = structuredClone(tomorrow); late.loans[0].status = 'inadimplente'; late.loans[0].lateInstallments = 1;
assert.ok(observeFinance(tomorrow, late).notices.some(notice => notice.text.includes('em atraso')));
assert.equal(financeSnapshot(late).overdue, true);
const negative = structuredClone(after); post(negative, 'investimento', 'Investimento', -200_000);
assert.ok(observeFinance(after, negative).notices.some(notice => notice.text.includes('Caixa negativo')));

// Exercise the real animation controller with simple Three.js primitives.
// No browser, DOM, canvas renderer or fabricated screenshot is used here.
const box = (g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, color: string) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color }));
  mesh.position.set(x, y, z); mesh.scale.set(w, h, d); g.add(mesh); return mesh;
};
const desk = new FinanceScene({ box, cylinder: (g, x, y, z, r, h, color) => box(g, x, y, z, r, h, r, color),
  label: (g, text, x, y, z) => { const sprite = new THREE.Sprite(); sprite.position.set(x, y, z); sprite.userData.label = text; g.add(sprite); return sprite; },
  clear: group => { group.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); }); group.clear(); },
});
desk.update(null, before); assert.equal(desk.packets.length, 0);
desk.update(before, after); assert.equal(desk.packets.length, 3, 'cash in, cash out and noncash document');
desk.animate(1, false, 1, false); const position = desk.packets[0].group.position.clone();
assert.ok(position.distanceTo(desk.packets[0].from) > .01, 'money should move toward the desk');
desk.animate(1, true, 4, false); near(desk.age, 1); assert.deepEqual(desk.packets[0].group.position, position);
desk.update(after, structuredClone(after)); near(desk.age, 1, 'unrelated rerender must not restart animation');
desk.animate(.5, false, 4, false); near(desk.age, 3);
desk.animate(1, false, 4, true); near(desk.age, 3, 'hidden scene does not advance');
desk.animate(3, false, 1, false); assert.ok(desk.packets.every(packet => !packet.group.visible));
assert.ok(desk.notices.every(notice => notice.userData.active === false), 'brief notices expire');
desk.update(after, balanced); assert.equal(desk.packets.length, 2);
desk.update(balanced, createInitialState()); assert.equal(desk.packets.length, 0); assert.equal(desk.notices.length, 0);
desk.dispose();
console.log(JSON.stringify({ passed: true, cashIncoming: event.incoming, cashOutgoing: event.outgoing, nonCash: event.nonCash, receivablePayment: payment.incoming, cases: ['ledger and cash reconciliation', 'same-hour zero-net transactions', 'result-only entries', 'no replay or duplicate', 'consignment paid by engine', 'daily close', 'loan deadlines', 'negative cash', 'pause and speed', 'brief notices expire', 'reset', 'state immutability'] }, null, 2));
