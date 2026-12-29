import {device} from '../game/device'
import {migrateDispatches} from './finished-goods';
// Persistência com trava de onboarding.
//
// Regra do jogo: durante o roteiro introdutório nada é gravado. `saveGame`
// recusa estados com `persistenceEnabled === false`, então não existe caminho
// pelo qual um saldo de tutorial chegue ao disco.

import { createInitialState } from './initialState';
import { SAVE_VERSION, STORAGE_KEY } from './saveStore';
import type { GameState } from './types';

// Caminho SÍNCRONO de boot: o jogo precisa de um estado inicial antes do
// primeiro render, então lê o armazenamento local direto. O save na nuvem é
// assíncrono e entra depois, por hidratação — ver saveStore.ts.
const SAVE_KEY = STORAGE_KEY;

interface SaveEnvelope {
  version: number;
  savedAt: string;
  state: GameState;
}

export function saveGame(state: GameState): boolean {
  if (!state.persistenceEnabled) return false;
  try {
    const envelope: SaveEnvelope = {
      version: SAVE_VERSION,
      savedAt: new Date().toISOString(),
      state,
    };
    device().setItem(SAVE_KEY, JSON.stringify(envelope));
    return true;
  } catch (error) {
    console.error('Falha ao salvar a partida:', error);
    return false;
  }
}

export function loadGame(): GameState | null {
  try {
    const raw = device().getItem(SAVE_KEY);
    if (!raw) return null;

    const envelope = JSON.parse(raw) as Partial<SaveEnvelope>;
    if (envelope.version !== SAVE_VERSION || !envelope.state) {
      // Formato antigo: descartado em vez de carregado pela metade.
      device().removeItem(SAVE_KEY);
      return null;
    }

    // Completa campos ausentes com o padrão, para saves de versões próximas.
    return migrateDispatches({ ...createInitialState(), ...envelope.state });
  } catch (error) {
    console.error('Save corrompido, iniciando partida nova:', error);
    device().removeItem(SAVE_KEY);
    return null;
  }
}

export function savedAt(): Date | null {
  try {
    const raw = device().getItem(SAVE_KEY);
    if (!raw) return null;
    const envelope = JSON.parse(raw) as Partial<SaveEnvelope>;
    return envelope.savedAt ? new Date(envelope.savedAt) : null;
  } catch {
    return null;
  }
}

export function clearSave(): void {
  try {
    device().removeItem(SAVE_KEY);
  } catch (error) {
    console.error('Falha ao apagar o save:', error);
  }
}
