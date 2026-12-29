import {device} from '../game/device'
// Onde a partida é guardada.
//
// ================== PONTO DE TROCA PARA O BOLT ==================
// `persistence.ts` fala só com esta interface. Para ligar o save na nuvem,
// escreva um `SupabaseSaveStore` e injete-o no provider — nenhum outro arquivo
// do jogo muda.
//
//   load  -> SELECT state, version, saved_at FROM saves WHERE user_id = auth.uid()
//   save  -> INSERT ... ON CONFLICT (user_id) DO UPDATE
//   clear -> DELETE FROM saves WHERE user_id = auth.uid()
//
// Cuidado ao implementar: `save` é chamado a cada virada de dia do jogo. Com
// relógio a 4x isso é uma escrita a cada ~8 segundos por jogador. Faça debounce
// (ou grave só a cada N dias) antes de apontar para o banco.
// ================================================================

import type { GameState } from './types';

/** Sobe a cada mudança de formato do estado. Save de versão diferente é descartado. */
export const SAVE_VERSION = 6;

export interface SaveEnvelope {
  version: number;
  savedAt: string;
  state: GameState;
}

export interface SaveStore {
  readonly kind: 'local' | 'nuvem';
  load(): Promise<SaveEnvelope | null>;
  save(envelope: SaveEnvelope): Promise<boolean>;
  clear(): Promise<void>;
}

/** Exportada para que persistence.ts (caminho síncrono de boot) use a mesma. */
export const STORAGE_KEY = 'factoryfactor:save';

/** Armazenamento no próprio navegador. É o padrão do plano gratuito. */
export class LocalSaveStore implements SaveStore {
  readonly kind = 'local' as const;

  async load(): Promise<SaveEnvelope | null> {
    try {
      const raw = device().getItem(STORAGE_KEY);
      if (!raw) return null;
      const envelope = JSON.parse(raw) as Partial<SaveEnvelope>;
      if (envelope.version !== SAVE_VERSION || !envelope.state) {
        device().removeItem(STORAGE_KEY);
        return null;
      }
      return envelope as SaveEnvelope;
    } catch (error) {
      console.error('Save corrompido, iniciando partida nova:', error);
      try {
        device().removeItem(STORAGE_KEY);
      } catch {
        // Sem armazenamento: nada a limpar.
      }
      return null;
    }
  }

  async save(envelope: SaveEnvelope): Promise<boolean> {
    try {
      device().setItem(STORAGE_KEY, JSON.stringify(envelope));
      return true;
    } catch (error) {
      console.error('Falha ao salvar a partida:', error);
      return false;
    }
  }

  async clear(): Promise<void> {
    try {
      device().removeItem(STORAGE_KEY);
    } catch {
      // Sem armazenamento: nada a limpar.
    }
  }
}

/** Store em uso. Trocado uma vez, na inicialização, por quem liga o backend. */
let ativo: SaveStore = new LocalSaveStore();

export const saveStore = (): SaveStore => ativo;
export const setSaveStore = (store: SaveStore): void => {
  ativo = store;
};
