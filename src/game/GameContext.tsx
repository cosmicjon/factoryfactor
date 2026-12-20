import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { TICK_MS } from './content';
import { createInitialState } from './initialState';
import { loadGame, saveGame } from './persistence';
import { reducer } from './reducer';
import { dayOf } from './selectors';
import type { GameState, ViewId } from './types';
import { GameContext, type GameContextValue } from './context';

function bootstrap(initialState?: GameState): GameState {
  // Um save só existe se o onboarding foi concluído — ver persistence.ts.
  const state = { ...(initialState ?? loadGame() ?? createInitialState()) }; delete state.skipUntilHour; return state;
}

export function GameProvider({ children, initialState, suspended = false }: { children: ReactNode; initialState?: GameState; suspended?: boolean }) {
  const [state, dispatch] = useReducer(reducer, initialState, bootstrap);
  const [view, setView] = useState<ViewId>('dashboard');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  // Relógio do mundo. O intervalo é recriado quando a velocidade muda, para
  // que a alteração tenha efeito imediato.
  useEffect(() => {
    if (state.paused || suspended) return undefined;
    const id = window.setTimeout(() => dispatch({ type: 'TICK' }), state.skipUntilHour ? 200 : TICK_MS / state.speed);
    return () => window.clearTimeout(id);
  }, [state.hour, state.paused, state.speed, state.skipUntilHour, suspended]);

  // Salvamento automático a cada virada de dia, apenas depois do tutorial.
  const lastSavedDay = useRef<number | null>(null);
  useEffect(() => {
    if (!state.persistenceEnabled) return;
    const day = dayOf(state.hour);
    if (lastSavedDay.current === day) return;
    lastSavedDay.current = day;
    if (saveGame(state)) setLastSavedAt(new Date());
  }, [state]);

  // A base de candidatos deixou de ser buscada sozinha a cada virada de dia.
  // Agora contratar é uma decisão com custo: o jogador escolhe o canal de
  // recrutamento na estação Equipe (recepção, campanha ou agência) e paga por
  // ele. Ver candidates.ts e a ação SEARCH_CANDIDATES.

  const navigate = useCallback((next: ViewId) => setView(next), []);

  const value = useMemo<GameContextValue>(
    () => ({ state, dispatch, view, setView: navigate, lastSavedAt }),
    [state, view, navigate, lastSavedAt],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
