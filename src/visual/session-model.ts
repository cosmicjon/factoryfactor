import { createInitialState } from '../game/initialState';
import { INITIAL_UNLOCKS, TUTORIAL_STEPS } from '../game/tutorial';
import type { GameState } from '../game/types';

export type StartMode = 'tutorial' | 'new';
export interface GameSettings {
  labels: boolean;
  camera: 'home' | 'top';
  startingSpeed: 1 | 2 | 4;
}
export const DEFAULT_SETTINGS: GameSettings = { labels: true, camera: 'home', startingSpeed: 1 };

/** Only onboarding flags change. No tutorial actions are simulated: purchases,
 * hiring, money, products and later progression remain owned by the engine. */
export function skipTutorial(state: GameState): GameState {
  if (state.tutorialCompleted) return state;
  const {guide: _guide,...game}=state;
  return {
    ...game,
    introSeen: true,
    tutorialCompleted: true,
    tutorialStep: TUTORIAL_STEPS.length,
    persistenceEnabled: true,
    unlocked: [...new Set([...state.unlocked, ...INITIAL_UNLOCKS, ...TUTORIAL_STEPS.flatMap(step => step.unlocks)])],
  };
}

export function createSession(mode: StartMode, settings: GameSettings): GameState {
  const state = { ...createInitialState(), introSeen: true, speed: settings.startingSpeed };
  return mode === 'tutorial' ? state : skipTutorial(state);
}

export function parseSettings(raw: string | null): GameSettings {
  try {
    const value = JSON.parse(raw ?? 'null');
    return {
      labels: typeof value?.labels === 'boolean' ? value.labels : DEFAULT_SETTINGS.labels,
      camera: value?.camera === 'top' ? 'top' : 'home',
      startingSpeed: [1, 2, 4].includes(value?.startingSpeed) ? value.startingSpeed : 1,
    };
  } catch { return { ...DEFAULT_SETTINGS }; }
}
