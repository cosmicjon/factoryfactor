import {device} from '../game/device'
import {archiveRun,archiveKey} from './results'
import { loadGame, saveGame } from '../game/persistence';
import { STORAGE_KEY } from '../game/saveStore';
import type { GameState } from '../game/types';
import { decodeDockCheckpoint, dock3IsOpen, encodeDockCheckpoint } from './dock-model';
import { emptyFrame, type PendingSale } from './model';
import { DEFAULT_SETTINGS, parseSettings, type GameSettings } from './session-model';

export const DOCK_SAVE_KEY = 'factoryfactor:visual-docks:v1';
export const SETTINGS_KEY = 'factoryfactor:settings:v1';
export type SaveResult = 'saved' | 'tutorial' | 'error';

export function readSession(): GameState | null {
  try {
    const state = loadGame();
    return state?.persistenceEnabled && Number.isFinite(state.hour) && Number.isFinite(state.cash) ? state : null;
  } catch { return null; }
}

export function restoreFrame(state: GameState) {
  const frame = { ...emptyFrame(state.hour), dispatchOpen: dock3IsOpen(state) };
  try { frame.pendingSales = decodeDockCheckpoint(state, device().getItem(DOCK_SAVE_KEY)); } catch { /* Empty on storage failure. */ }
  return frame;
}

/** Keep the economic save and dock queue at the same hour. If a write fails,
 * restore the previous pair instead of advertising a partial checkpoint. */
function changeSave(write: () => void,replace=false): boolean {
  const keys=replace?[STORAGE_KEY,DOCK_SAVE_KEY,archiveKey]:[STORAGE_KEY,DOCK_SAVE_KEY]
  let previous: (string | null)[];
  try { previous = keys.map(key=>device().getItem(key)); }
  catch { return false; }
  try { write(); return true; }
  catch {
    try {
      keys.forEach((key, index) => {
        const value = previous[index];
        if (value === null) device().removeItem(key);
        else device().setItem(key, value);
      });
    } catch { /* Caller keeps the running session and reports the failure. */ }
    return false;
  }
}

export function saveSession(state: GameState, pending: PendingSale[]): SaveResult {
  if (!state.persistenceEnabled) return 'tutorial';
  return changeSave(() => {
    const dock = encodeDockCheckpoint(state, pending);
    if (!saveGame(state)) throw new Error('Save unavailable');
    device().setItem(DOCK_SAVE_KEY, dock);
  }) ? 'saved' : 'error';
}

/** Call only after the player confirms replacing an existing session. */
export function prepareSession(state: GameState): boolean {
  const previous=readSession()
  return changeSave(()=>{
    if(previous&&(!previous.career||previous.career.runId!==state.career?.runId)&&!archiveRun(previous))
      throw new Error('Archive unavailable')
    if(state.persistenceEnabled){
      if(saveSession(state,[])!=='saved')throw new Error('Save unavailable')
    }else{
      device().removeItem(STORAGE_KEY)
      device().removeItem(DOCK_SAVE_KEY)
    }
  },true)
}

export function loadSettings(): GameSettings {
  try { return parseSettings(device().getItem(SETTINGS_KEY)); }
  catch { return { ...DEFAULT_SETTINGS }; }
}

export function saveSettings(settings: GameSettings): boolean {
  try { device().setItem(SETTINGS_KEY, JSON.stringify(settings)); return true; }
  catch { return false; }
}
