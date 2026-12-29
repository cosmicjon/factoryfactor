import {inspectLicense} from './engine'
import {initCareer} from './achievements'
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { HourClock } from './hour-clock';
import { createInitialState } from './initialState';
import { loadGame, saveGame } from './persistence';
import {play as reducer} from './ranked';
import { dayOf } from './selectors';
import type { GameState, ViewId } from './types';
import { GameContext, type GameContextValue } from './context';

function bootstrap(initialState?: GameState): GameState {
  // Um save só existe se o onboarding foi concluído — ver persistence.ts.
  const state = structuredClone(initialState ?? loadGame() ?? createInitialState()); if(!state.ranked)delete state.skipUntilHour; if(state.persistenceEnabled)initCareer(state); inspectLicense(state); return state;
}

export function GameProvider({ children, initialState, suspended = false }: { children: ReactNode; initialState?: GameState; suspended?: boolean }) {
  const [state, dispatch] = useReducer(reducer, initialState, bootstrap);
  const [view, setView] = useState<ViewId>('dashboard');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const [clock] = useState(() => new HourClock());
  useEffect(() => {
    if (state.paused || suspended) return;
    const delay = clock.begin(state.hour, state.speed, !!state.skipUntilHour || !!state.guide?.fast);
    const id = window.setTimeout(() => dispatch({ type: 'TICK' }), delay);
    const left=1-clock.progress(state.hour)
    const cutoff=state.hour%24===18 ? window.setTimeout(
      ()=>dispatch({type:'PICKUP_CLOSE',hour:state.hour}),
      Math.ceil(delay*Math.max(0,left-.5)/Math.max(.00001,left))
    ):undefined
    return () => { window.clearTimeout(id); window.clearTimeout(cutoff); clock.hold(); };
  }, [clock, state.hour, state.paused, state.speed, state.skipUntilHour, state.guide?.fast, suspended]);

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
    () => ({ clock, state, dispatch, view, setView: navigate, lastSavedAt }),
    [clock, state, view, navigate, lastSavedAt],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
