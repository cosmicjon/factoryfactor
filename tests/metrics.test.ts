import {worker} from './crew';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createInitialState } from '../src/game/initialState';
import { post, tick } from '../src/game/engine';
import { reducer } from '../src/game/reducer';
import { dayOf, dre } from '../src/game/selectors';
import { sceneCharts, quantityCards, type ChartId } from '../src/visual/metrics-model';
import { chartScale, drawChart } from '../src/visual/chart-drawing';
import { CHART_AREAS, MetricsScene } from '../src/visual/metrics-scene';
import { CanvasSceneRenderer } from '../src/visual/canvas-renderer';
import { emptyFrame, observeHour } from '../src/visual/model';
import { projectDockHour, finishedAllocation } from '../src/visual/dock-model';
import { floorPlan } from '../src/visual/plant-layout';
import type { GameState } from '../src/game/types';

const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);
const chart = (state: GameState, id: ChartId) => sceneCharts(state).find(chart => chart.id === id)!;
const current = (state: GameState, id: ChartId) => chart(state, id).days.at(-1)!.values as number[];
const base = () => { const state = createInitialState(); state.ledger = []; state.cash = 100_000; state.tutorialCompleted = true; state.introSeen = true; state.paused = false; return state; };

// Exercise the real posting function and the existing DRE's treatment of capital,
// purchases, consumed materials and legacy entries without a flow field.
const finance = base();
post(finance, 'investimento', 'Capital', 750);
post(finance, 'venda', 'Venda', 200);
post(finance, 'emprestimo', 'Crédito', 500, 'caixa');
post(finance, 'insumo', 'Material comprado', -120, 'caixa');
post(finance, 'cmv', 'Material consumido', -35, 'resultado');
post(finance, 'salario', 'Folha', -70); finance.ledger.at(-1)!.flow = undefined;
near(current(finance, 'cash')[0], 1450); near(current(finance, 'cash')[1], 190);
near(current(finance, 'profit')[0], 95); near(current(finance, 'profit')[1], 105);
near(current(finance, 'profit')[0], dre(finance, 1).result);
near(current(finance, 'profit')[1], dre(finance, 1).totalExpenses);
const unchangedCash = finance.cash;
post(finance, 'venda', 'Entrada compensada', 17.375); post(finance, 'outros', 'Saída compensada', -17.375);
near(finance.cash, unchangedCash); near(current(finance, 'cash')[0], 1467.375); near(current(finance, 'cash')[1], 207.375);
const frozen = JSON.stringify(finance); sceneCharts(finance); quantityCards(finance, emptyFrame(finance.hour)); assert.equal(JSON.stringify(finance), frozen);

const unpaid = base(); unpaid.hour = 23; unpaid.receivables.push({ id: 'r1', client: 'Cliente', description: 'Consignação', amount: 321.75, dueDay: 2 });
near(current(unpaid, 'cash')[0], 0); near(current(tick(unpaid), 'cash')[0], 321.75);
const loss = base(); post(loss, 'salario', 'Custo sem receita', -80);
near(current(loss, 'profit')[0], -80); assert.ok(chartScale(chart(loss, 'profit')).min <= -80);
for (const spec of sceneCharts(base())) { const axis = chartScale(spec); assert.ok(Number.isFinite(axis.step) && axis.max > axis.min); }

// Nine days of real sales and daily dispatches. Independent observation totals
// validate midnight closing, fractional units, price changes and the 7-day window.
let game = base(); game.employees=[worker(),worker("vendedor")]; game.finishedGoods['sup-100'] = 2000;
game.products.forEach(product => { product.active = product.id === 'sup-100'; });
game = reducer(game, { type: 'REFRESH_CONTRACTS' });
const offer = game.contracts.find(contract => contract.productId === 'sup-100') ?? game.contracts[0]; assert.ok(offer);
game.finishedGoods[offer.productId] = 2000;
game.contracts = [{ ...offer, kind: 'recorrente', status: 'ativo', unitsPerDelivery: 3.25, deliveriesTotal: 20, deliveriesDone: 0, intervalDays: 1, nextDueDay: 2, signedDay: 1 }];
const observed = new Map<number, { counter: number; contract: number }>();
let closed = 0, pending = emptyFrame(game.hour).pendingSales;
for (let i = 0; i < 216; i++) {
  if (i === 35) game = reducer(game, { type: 'SET_PRICE', productId: 'sup-100', price: 63.75 });
  const before = game; game = tick(before);
  const frame = observeHour(before, game), projected = projectDockHour(before, game, frame, pending); pending = projected.pending;
  const salesDay = Math.max(1, Math.ceil(game.hour / 24));
  const total = observed.get(salesDay) ?? { counter: 0, contract: 0 };
  total.counter += frame.sold; total.contract += frame.flows.filter(flow => flow.kind === 'entrega').reduce((sum, flow) => sum + flow.qty, 0); observed.set(salesDay, total);
  if (dayOf(game.hour) !== dayOf(before.hour)) {
    closed++;
    const snapshot = game.history.at(-1)!;
    const values = chart(game, 'sales').days.find(day => day.day === snapshot.day)!.values as number[];
    near(values[0], observed.get(snapshot.day)!.counter); near(values[1], observed.get(snapshot.day)!.contract);
    near(values[0] + values[1], snapshot.sold);
    near(current(game, 'sales')[0], game.today.sold); near(current(game, 'sales')[1], 0);
  }
  near(current(game, 'profit')[0], dre(game, 1).result);
}
assert.equal(closed, 9); assert.ok([...observed.values()].some(day => day.counter > 0 && day.contract > 0));
assert.equal(chart(game, 'sales').days.length, 7);
for (const day of chart(game, 'sales').days) if (day.day !== dayOf(game.hour)) {
  near(day.values[0]!, observed.get(day.day)!.counter); near(day.values[1]!, observed.get(day.day)!.contract);
}
const loaded = JSON.parse(JSON.stringify(game)) as GameState; assert.deepEqual(sceneCharts(loaded), sceneCharts(game));
const missing = structuredClone(game); missing.history = missing.history.filter(day => day.day !== dayOf(game.hour) - 2);
assert.deepEqual(chart(missing, 'sales').days.at(-3)!.values, [null, null], 'missing snapshots are gaps, not zero sales');
assert.equal(sceneCharts(createInitialState())[0].days.length, 1, 'restart must not retain a previous chart');

const stock = base(); stock.contracts = [{ ...game.contracts[0], productId: 'sup-100', unitsPerDelivery: 7.5, nextDueDay: 2, status: 'ativo' }]; stock.finishedGoods = { 'sup-100': 11.25 };
const held = emptyFrame(stock.hour); held.pendingSales = [{ productId: 'sup-100', label: 'Peça', qty: 2.125, soldAtHour: stock.hour }];
const cards = quantityCards(stock, held), allocation = finishedAllocation(stock)[0];
near(allocation.contract, 8); near(allocation.counter, 3);
assert.equal(cards.find(card => card.id === 'contract')!.lines[0], '8 un.');
assert.equal(cards.find(card => card.id === 'counter')!.lines[0], '3 un.');
assert.equal(cards.find(card => card.id === 'pending')!.lines[0], '2 un.');
assert.deepEqual(cards.find(card => card.id === 'materials')!.lines, ['120 kg', '82 un'], 'material totals aggregate matching units only');

// Validate drawing operations using a recording canvas adapter, without claiming
// this is a browser screenshot or a visual quality review.
let images = 0, invalid = 0;
const context = new Proxy({ measureText: (text: string) => ({ width: text.length * 8 }) }, {
  get: (target, key) => key in target ? target[key as keyof typeof target] : (...args: unknown[]) => {
    if (key === 'drawImage') images++;
    if (args.some(value => typeof value === 'number' && !Number.isFinite(value))) invalid++;
  }, set: () => true,
}) as unknown as CanvasRenderingContext2D;
const makeCanvas = () => ({ width: 1, height: 1, style: {}, getContext: () => context });
Object.assign(globalThis, { document: { createElement: () => makeCanvas() } });
for (const data of [base(), finance, loss, game, missing]) for (const spec of sceneCharts(data)) for (const width of [320, 800, 1024]) drawChart(context, width, 400, spec);
const metrics = new MetricsScene(); metrics.update(stock, held); assert.equal(metrics.chartMeshes.length, 3); assert.equal(metrics.quantities.children.length, 4);
const texture = metrics.chartMeshes[0].material.map; metrics.update(stock, held); assert.equal(metrics.chartMeshes[0].material.map, texture, 'reuse unchanged chart textures');
const floor = floorPlan(stock);
for (const area of CHART_AREAS) { assert.ok(area.x - area.width / 2 > -27 && area.x + area.width / 2 < 27); assert.ok(area.z - area.depth / 2 > floor.north && area.z + area.depth / 2 < floor.south); }
const renderer = new CanvasSceneRenderer(); renderer.setSize(800, 600); renderer.last = -1000;
const scene = new THREE.Scene(); scene.add(metrics.root); const camera = new THREE.OrthographicCamera(-40, 40, 30, -30, .1, 1000); camera.position.set(43, 46, 55); camera.lookAt(0, 0, 0);
renderer.render(scene, camera); assert.equal(images, 7, 'fallback paints 3 chart textures and 4 quantity badges'); assert.equal(invalid, 0);
metrics.dispose(); renderer.dispose();
console.log(JSON.stringify({ passed: true, engineHours: 216, dailyCloses: closed, charts: 3, quantityCards: 4, cases: ['cash versus DRE', 'negative profit', 'same-hour zero-net entries', 'consignment payment', 'staffed dispatch', 'fractional sales and price changes', 'load/reset', '7-day retention', 'missing data gaps', 'separate pending stock', 'fallback charts', 'finite drawing coordinates'] }, null, 2));
