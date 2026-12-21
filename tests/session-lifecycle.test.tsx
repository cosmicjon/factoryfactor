import {worker} from './crew';
// Mounted React lifecycle test. Uses react-test-renderer 18.3.1 as an optional
// development dependency; no WebGL/browser or visual review is performed.
import assert from 'node:assert/strict';
import { act, create, type ReactTestRenderer, type ReactTestInstance } from 'react-test-renderer';
import App from '../src/App';
import { FactoryScene } from '../src/visual/FactoryScene';
import { FactoryGame } from '../src/visual/FactoryGame';
import { createSession, DEFAULT_SETTINGS } from '../src/visual/session-model';
import { DOCK_SAVE_KEY, readSession, restoreFrame, saveSession } from '../src/visual/session-storage';
import type { GameState } from '../src/game/types';
import type { Frame } from '../src/visual/model';

const storage = new Map<string, string>();
let failNextWrite: string | null = null, writes = 0;
const timers = new Map<number, { callback: () => void; ms: number }>();
let timerId = 0;
class TestWindow extends EventTarget {
  setTimeout(callback: () => void, ms: number) { const id = ++timerId; timers.set(id, { callback, ms }); return id; }
  clearTimeout(id: number) { timers.delete(id); }
}
class TestDocument extends EventTarget {
  hidden = false;
  activeElement = null;
}
const testWindow = new TestWindow(), testDocument = new TestDocument();
Object.assign(globalThis, { window: testWindow, document: testDocument, localStorage: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => { if (key === failNextWrite) { failNextWrite = null; throw new Error('Simulated write failure'); } writes++; storage.set(key, value); },
  removeItem: (key: string) => { writes++; storage.delete(key); },
} });

let app: ReactTestRenderer;
const text = (node: ReactTestInstance | string): string => typeof node === 'string' ? node : node.children.map(text).join('');
const button = (label: string) => app.root.findAllByType('button').find(node => text(node).startsWith(label))!;
const click = async (node: ReactTestInstance) => { assert.ok(node, 'button exists'); assert.ok(!node.props.disabled); await act(async () => node.props.onClick()); };
const scene = () => app.root.findByType(FactoryScene);
const state = () => scene().props.state as GameState;
const frame = () => scene().props.frame as Frame;
const tickOnce = async () => { assert.equal(timers.size, 1); await act(async () => [...timers.values()][0].callback()); };
const menu = async () => click(app.root.findByProps({ 'aria-label': 'Abrir menu inicial' }));
const mount = async () => {
  await act(async () => { app = create(<App/>, { createNodeMock: element => {
    // The real scene is imported and receives state, but no renderer is started.
    if (element.props.className === 'world-canvas') return null;
    return { focus() {}, showModal() {}, isConnected: true };
  } }); });
};

async function run() {
  await mount();
  assert.equal(timers.size, 0, 'landing on the menu must not start the engine');
  assert.equal(writes, 0, 'landing on the menu must not overwrite storage');
  assert.equal(button('Continue').props.disabled, true);
  await click(button('Novo Jogo'));
  assert.equal(state().tutorialCompleted, true);
  assert.equal(state().paused, true);
  assert.equal(timers.size, 0);
  await click(app.root.findByProps({ 'aria-label': 'Retomar relógio' }));
  assert.equal([...timers.values()][0].ms, 16000);
  await tickOnce();
  const running = state();
  await menu();
  assert.equal(timers.size, 0, 'opening the menu cancels the real provider interval');
  assert.deepEqual(readSession(), running, 'opening the menu saves the current state');
  await click(button('Configuração'));
  assert.equal(timers.size, 0, 'settings cannot advance the simulation');
  await act(async () => app.root.findAllByType('input').find(node => node.props.name === 'starting-speed' && node.props.value === 4)!.props.onChange());
  await act(async () => app.root.findAllByType('input').find(node => node.props.name === 'camera' && node.props.value === 'top')!.props.onChange());
  await act(async () => app.root.findByProps({ type: 'checkbox' }).props.onChange({ target: { checked: false } }));
  await click(button('Voltar ao menu'));
  await click(button('Continue'));
  assert.deepEqual(state(), running, 'Continue preserves the original state and chosen pause/speed');
  assert.ok([...timers.values()][0].ms > 15000 && [...timers.values()][0].ms <= 16000, 'new-game speed preference must not affect an existing game');
  assert.equal(scene().props.command.type, 'top');
  assert.equal(scene().props.labels, false);

  await menu();
  const beforePrompt = new Map(storage);
  await click(button('Novo Jogo'));
  assert.equal(app.root.findAllByType('dialog').length, 1);
  assert.deepEqual(storage, beforePrompt);
  await click(button('Cancelar'));
  assert.deepEqual(storage, beforePrompt, 'canceling restart preserves both save files');
  await click(button('Continue'));
  assert.deepEqual(state(), running);
  await menu();
  await click(button('Sair'));
  assert.equal(timers.size, 0);
  assert.equal(app.root.findAllByType(FactoryScene).length, 0, 'exit releases the scene');
  await click(button('Voltar ao menu'));
  await click(button('Continue'));
  assert.deepEqual(state(), running);

  // Tutorial stays resumable in memory, then skipping it enables the original
  // persistence without replaying purchasing, recruitment or production.
  await menu();
  await click(button('Tutorial'));
  await click(button('Iniciar tutorial'));
  assert.equal(state().tutorialCompleted, false);
  assert.equal(state().speed, 4);
  assert.equal(readSession(), null);
  await click(button('Entendi'));
  const partial = state();
  await menu();
  await click(button('Continue'));
  assert.deepEqual(state(), partial, 'menu preserves a tutorial that is not saved yet');
  await click(button('Pular tutorial e assumir'));
  assert.equal(state().tutorialCompleted, true);
  assert.equal(state().persistenceEnabled, true);
  assert.equal(state().cash, partial.cash);
  assert.deepEqual(state().stock, partial.stock);
  assert.deepEqual(state().employees, partial.employees);
  assert.deepEqual(readSession(), state());
  assert.equal(timers.size, 0, 'skipping a paused tutorial keeps the clock paused');
  await act(async () => app.unmount());

  // Continue an actual persisted night queue. The frame hook stays alive while
  // game UI is unmounted in menu/settings/exit, so its lots cannot vanish.
  const night = { ...createSession('new', DEFAULT_SETTINGS), hour: 20, employees:[worker()], paused: false, spotDemandRemainders:{'sup-100':0.99}, finishedGoods: { 'sup-100': 80 } };
  const queue = [{ productId: 'sup-100', label: 'SUP-100', qty: 7.125, soldAtHour: 19 }];
  assert.equal(saveSession(night, queue), 'saved');
  await mount();
  assert.equal(timers.size, 0);
  await click(button('Continue'));
  assert.deepEqual(frame().pendingSales, queue);
  await tickOnce();
  const nightState = state(), nightFrame = frame();
  assert.deepEqual(nightFrame.pendingSales,queue);
  assert.ok(nightState.movement!.orders['sup-100']>0);
  await menu();
  assert.deepEqual(restoreFrame(readSession()!).pendingSales, nightFrame.pendingSales);
  await click(button('Continue'));
  assert.deepEqual(state(), nightState);
  assert.deepEqual(frame(), nightFrame);
  await tickOnce();
  await act(async () => testWindow.dispatchEvent(new Event('pagehide')));
  assert.deepEqual(readSession(), state());
  assert.deepEqual(restoreFrame(readSession()!).pendingSales, frame().pendingSales);

  // Save failure stays visible, keeps memory intact, and can be retried without
  // closing the game or overwriting the previous complete checkpoint.
  await tickOnce();
  const unsaved = state(), prior = new Map(storage);
  failNextWrite = DOCK_SAVE_KEY;
  await menu();
  assert.deepEqual(storage, prior);
  assert.match(text(app.root), /Não foi possível salvar/);
  await click(button('Continue'));
  assert.deepEqual(state(), unsaved);
  await menu();
  assert.deepEqual(readSession(), unsaved);
  assert.equal(timers.size, 0);
  await click(button('Continue'));
  await act(async () => testWindow.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape', code: 'Escape' })));
  assert.equal(timers.size, 0, 'Escape opens menu and suspends the engine');
  assert.equal(app.root.findAllByType(FactoryGame).length, 0);
  await act(async () => app.unmount());
  assert.equal(timers.size, 0);
  console.log(JSON.stringify({ passed: true, cases: ['idle launch', 'new game skips tutorial', 'clock suspended in menu/settings/exit', 'same-state Continue', 'settings take effect', 'restart confirmation and cancel', 'exit return', 'tutorial resume in memory', 'in-game skip enables saving', 'night queue across menu', 'pagehide checkpoint', 'save failure and retry', 'Escape shortcut'], mountedReact: true, browserReview: false }, null, 2));
}
// React 18 act retains MessagePorts under Node 24. Every mount is unmounted and
// the interval map is asserted empty before terminating the test process.
run().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
