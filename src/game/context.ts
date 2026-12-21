// Contexto do jogo e o hook de acesso.
//
// Vivem separados de GameContext.tsx de propósito. Um arquivo que exporta um
// componente e também um hook faz o Fast Refresh cair para recarga total: ao
// salvar uma edição no provider, o estado inteiro da fábrica seria descartado e
// a partida voltaria ao último save. Com o hook aqui, GameContext.tsx exporta
// apenas o componente e o refresh preserva o estado.

import { createContext, useContext } from 'react';

import type { GameAction } from './reducer';
import type { GameState, ViewId } from './types';

export interface GameContextValue {
  clock: import('./hour-clock').HourClock;
  state: GameState;
  dispatch: (action: GameAction) => void;
  view: ViewId;
  setView: (view: ViewId) => void;
  /** Última gravação bem-sucedida, para o indicador do cabeçalho. */
  lastSavedAt: Date | null;
}

export const GameContext = createContext<GameContextValue | null>(null);

export function useGame(): GameContextValue {
  const context = useContext(GameContext);
  if (!context) throw new Error('useGame precisa estar dentro de <GameProvider>.');
  return context;
}
