import {worker} from './crew';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import App from '../src/App';
import { MainMenu } from '../src/visual/MainMenu';
import { createInitialState } from '../src/game/initialState';
import { reducer } from '../src/game/reducer';
import { tick } from '../src/game/engine';
import { STORAGE_KEY } from '../src/game/saveStore';
import { TUTORIAL_STEPS } from '../src/game/tutorial';
import { createSession, skipTutorial, parseSettings, DEFAULT_SETTINGS } from '../src/visual/session-model';
import { DOCK_SAVE_KEY, SETTINGS_KEY, loadSettings, prepareSession, readSession, restoreFrame, saveSession, saveSettings } from '../src/visual/session-storage';
import { emptyFrame, observeHour } from '../src/visual/model';
import { projectDockHour } from '../src/visual/dock-model';
import type { GameState } from '../src/game/types';

const values = new Map<string, string>();
let failNextWrite: string | null = null, writes = 0;
Object.assign(globalThis, { localStorage: {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => { if (key === failNextWrite) { failNextWrite = null; throw new Error('Simulated storage failure'); } writes++; values.set(key, value); },
  removeItem: (key: string) => { writes++; values.delete(key); },
} });

const economicState = (state: GameState) => {
  const { introSeen, tutorialStep, tutorialCompleted, persistenceEnabled, unlocked, guide, ...economy } = state;
  return economy;
};
const free = createSession('new', DEFAULT_SETTINGS);
assert.deepEqual(economicState(free), economicState(createInitialState()), 'skip must not grant cash, staff, products or goods');
assert.equal(free.paused, true);
assert.equal(free.persistenceEnabled, true);
assert.equal(free.tutorialStep, TUTORIAL_STEPS.length);
assert.equal(free.tutorialCompleted, true);
assert.ok(free.unlocked.includes('imoveis'));
assert.ok(!free.unlocked.includes('credito') && !free.unlocked.includes('investidores'), 'late progression still belongs to the engine');
assert.equal(skipTutorial(free), free, 'skip is idempotent');

let tutorial = createSession('tutorial', DEFAULT_SETTINGS);
assert.equal(tutorial.tutorialStep, 0);
assert.deepEqual(tutorial.unlocked, ['dashboard']);
assert.equal(tutorial.persistenceEnabled, false);
tutorial = reducer(tutorial, { type: 'TUTORIAL_ACK' });
assert.equal(tutorial.tutorialStep, 1);
tutorial = reducer(tutorial, { type: 'INSPECT_EQUIPMENT', equipmentId: tutorial.equipment[0].id });
assert.equal(tutorial.tutorialStep, 2);
tutorial = reducer(tutorial, { type: 'ORDER_STOCK', itemId: tutorial.stock[0].itemId, qty: 1 });
assert.equal(tutorial.tutorialStep, 3);
const tutorialSnapshot = JSON.stringify(tutorial);
const skipped = reducer(tutorial, { type: 'LOAD_STATE', state: skipTutorial(tutorial) });
assert.deepEqual(economicState(skipped), economicState(tutorial), 'a partially completed tutorial keeps all actual transactions');
assert.equal(JSON.stringify(tutorial), tutorialSnapshot, 'skip must not mutate the prior state');

assert.deepEqual(parseSettings(null), DEFAULT_SETTINGS);
assert.deepEqual(parseSettings('{broken'), DEFAULT_SETTINGS);
assert.deepEqual(parseSettings('{"labels":"false","camera":"bad","startingSpeed":0}'), DEFAULT_SETTINGS);
const preferences = { labels: false, camera: 'top' as const, startingSpeed: 4 as const };
assert.equal(saveSettings(preferences), true);
assert.deepEqual(loadSettings(), preferences);
assert.equal(createSession('new', preferences).speed, 4);
assert.equal(free.speed, 1, 'configuration does not edit an existing game');

// The initial screen may inspect a save but must neither launch the engine nor
// create/replace a checkpoint before the user chooses a mode.
const initialWrites = writes;
const blankMenu = renderToStaticMarkup(<App/>);
const menuButtons = blankMenu.match(/<button\b[\s\S]*?<\/button>/g) ?? [];
assert.deepEqual(menuButtons.map(button => button.match(/<span>(Tutorial|Novo Jogo|Continue|Configuração|Sair)<small>/)?.[1]).filter(Boolean), ['Novo Jogo', 'Continue', 'Configuração', 'Sair']);
assert.match(menuButtons.find(button => button.includes('>Continue<'))!, /disabled=""/);
assert.equal(writes, initialWrites);

// Legacy paid queue and new unbilled orders: reload must retain the exact economic state and
// the queue, then morning dispatch must not credit those sales a second time.
let game = { ...free, employees:[worker()], hour: 18, paused: false, finishedGoods: { 'sup-100': 500 } };
let pending = emptyFrame(game.hour).pendingSales;
pending.push({productId:'sup-100',label:'Suporte',qty:3,soldAtHour:18});
for (let i = 0; i < 6; i++) {
  const before = game; game = tick(game);
  pending = projectDockHour(before, game, observeHour(before, game), pending).pending;
}
assert.ok(pending.reduce((sum, lot) => sum + lot.qty, 0) > 0);
assert.equal(saveSession(game, pending), 'saved');
assert.deepEqual(readSession(), game);
assert.deepEqual(restoreFrame(readSession()!).pendingSales, pending);
const savedPair = [values.get(STORAGE_KEY), values.get(DOCK_SAVE_KEY)];
const storedBeforeMenu = writes;
const savedMenu = renderToStaticMarkup(<App/>);
assert.doesNotMatch((savedMenu.match(/<button\b[\s\S]*?<\/button>/g) ?? []).find(button => button.includes('>Continue<'))!, /disabled/);
assert.equal(writes, storedBeforeMenu, 'opening the menu leaves the save untouched');

// Rendering a replacement prompt must not replace the save or call onStart.
const prompt = renderToStaticMarkup(<MainMenu state={game} frame={restoreFrame(game)} canContinue inMemory={false} saveResult={null} settings={preferences} initialPrompt="new" onContinue={() => {}} onSettings={() => true} onStart={() => { throw new Error('Unconfirmed restart'); }}/>);
assert.match(prompt, /Cancelar/);
assert.deepEqual([values.get(STORAGE_KEY), values.get(DOCK_SAVE_KEY)], savedPair);

// A failed sidecar write rolls back both halves, while settings stay independent.
failNextWrite = DOCK_SAVE_KEY;
assert.equal(saveSession(tick(game), pending), 'error');
assert.deepEqual([values.get(STORAGE_KEY), values.get(DOCK_SAVE_KEY)], savedPair);
assert.deepEqual(loadSettings(), preferences);
assert.equal(saveSession(tutorial, []), 'tutorial');
assert.deepEqual([values.get(STORAGE_KEY), values.get(DOCK_SAVE_KEY)], savedPair);

let loaded = readSession()!, restored = restoreFrame(loaded).pendingSales;
let dispatched = 0;
while (loaded.hour < 32) {
  const before = loaded; loaded = tick(loaded);
  const next = projectDockHour(before, loaded, observeHour(before, loaded), restored);
  restored = next.pending;
  dispatched += next.frame.flows.filter(flow => flow.kind === 'expedicao_balcao').reduce((sum, flow) => sum + flow.qty, 0);
}
assert.ok(dispatched >= pending.reduce((sum, lot) => sum + lot.qty, 0));
assert.equal(restored.length, 0);
let uninterrupted = game;
while (uninterrupted.hour < 32) uninterrupted = tick(uninterrupted);
// Ledger and event IDs use a process counter/time; compare the actual postings and all
// other state fields, rather than expecting two independent runs to share IDs.
const comparable = (state: GameState) => ({ ...state, events: state.events.map(({id,...event})=>event), ledger: state.ledger.map(({ id, ...entry }) => entry) });
assert.deepEqual(comparable(loaded), comparable(uninterrupted), 'restoring visual lots cannot change economic simulation');

assert.equal(prepareSession(createSession('tutorial', preferences)), true);
assert.equal(readSession(), null);
assert.equal(values.has(DOCK_SAVE_KEY), false);
assert.equal(values.has(SETTINGS_KEY), true);
assert.equal(prepareSession(free), true);
assert.deepEqual(readSession(), free);
assert.equal(restoreFrame(free).pendingSales.length, 0);

console.log(JSON.stringify({ passed: true, cases: ['four menu items', 'disabled Continue without save', 'initial menu is read only', 'confirmation does not replace a save', 'original tutorial steps', 'skip without economic changes', 'partial tutorial transactions preserved', 'late progression unchanged', 'settings validation and persistence', 'exact state and dock checkpoint', 'failed write rollback', 'morning dispatch after reload', 'tutorial and new game replacement'], browserReview: false }, null, 2));
