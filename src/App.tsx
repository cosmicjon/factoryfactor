import {useRankSync} from './integrations/AndroidMenu'
import {startRanked,type Ticket} from './game/ranked'
import {configured} from './lib/supabase'
import {SupabaseAccountStore} from './game/SupabaseAccountStore'
const activeStore=configured?new SupabaseAccountStore():undefined
import {initCareer} from './game/achievements'
import {prepareAlertAudio} from './visual/alert-audio';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { AccountProvider } from './game/account';
import { GameProvider } from './game/GameContext';
import { useGame } from './game/context';
import { isUnlocked } from './game/selectors';
import { LOCK_REASON } from './game/tutorial';

import { DashboardPanel } from './components/panels/DashboardPanel';
import { InternationalPanel } from './components/panels/InternationalPanel';
import { MarketingPanel } from './components/panels/MarketingPanel';
import { PropertiesPanel } from './components/panels/PropertiesPanel';
import { ResearchPanel } from './components/panels/ResearchPanel';
import { SustainabilityPanel } from './components/panels/SustainabilityPanel';
import { FinanceStation } from './components/stations/FinanceStation';
import { HRStation } from './components/stations/HRStation';
import { InventoryStation } from './components/stations/InventoryStation';
import { LogisticsStation } from './components/stations/LogisticsStation';
import { ProductionStation } from './components/stations/ProductionStation';
import { SalesStation } from './components/stations/SalesStation';
import { Locked } from './components/ui/kit';

import './App.css';
import { FactoryGame } from './visual/FactoryGame';
import { useDockFrame } from './visual/useDockFrame';
import { MainMenu } from './visual/MainMenu';
import { createSession, skipTutorial, type GameSettings, type StartMode } from './visual/session-model';
import { loadSettings, prepareSession, readSession, restoreFrame, saveSession, saveSettings, type SaveResult } from './visual/session-storage';
import type { GameState } from './game/types';
import type { Frame } from './visual/model';

function Workspace({ onLocateUnit, frame }: { onLocateUnit: (id: string) => void; frame:Frame }) {
  const { state, view } = useGame();

  if (!isUnlocked(state, view)) {
    return <Locked reason={LOCK_REASON[view] ?? 'Continue o roteiro introdutório para liberar esta área.'} />;
  }

  switch (view) {
    case 'dashboard':
      return <DashboardPanel />;
    case 'pd':
      return <ResearchPanel />;
    case 'imoveis':
      return <PropertiesPanel onLocateUnit={onLocateUnit} />;
    case 'marketing':
      return <MarketingPanel />;
    case 'internacional':
      return <InternationalPanel />;
    case 'sustentabilidade':
      return <SustainabilityPanel />;
    case 'producao':
      return <ProductionStation />;
    case 'estoque':
      return <InventoryStation />;
    case 'rh':
      return <HRStation />;
    case 'logistica':
      return <LogisticsStation pending={frame.pendingSales}/>;
    case 'financas':
      return <FinanceStation />;
    case 'vendas':
      return <SalesStation />;
    default:
      return <DashboardPanel />;
  }
}

type Snapshot = { state: GameState; frame: Frame };

/** Remains mounted while the menu is open, preserving both the reducer state
 * and the unsent dock lots, including a tutorial that is not persisted yet. */
function Session({ active, settings, onSettings, onMenu }: {
  active: boolean;
  settings: GameSettings;
  onSettings: (settings: GameSettings) => boolean;
  onMenu: (snapshot: Snapshot, result: SaveResult, prompt?: StartMode) => void;
}) {
  const { state, dispatch, lastSavedAt, setView } = useGame();
  useRankSync(state)
  const frame = useDockFrame(state, lastSavedAt);
  const latest = useRef({ state, frame });
  latest.current = { state, frame };
  useEffect(() => {
    const checkpoint = () => { const current = latest.current; saveSession(current.state, current.frame.pendingSales); };
    const hidden = () => { if (document.hidden) checkpoint(); };
    window.addEventListener('pagehide', checkpoint);
    document.addEventListener('visibilitychange', hidden);
    return () => { window.removeEventListener('pagehide', checkpoint); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  if (!active) return null;
  const openMenu = (prompt?: StartMode) => onMenu({ state, frame }, saveSession(state, frame.pendingSales), prompt);
  return <FactoryGame
    workspace={onLocateUnit => <Workspace onLocateUnit={onLocateUnit} frame={frame}/>}
    frame={frame}
    settings={settings}
    onSettings={onSettings}
    onMenu={() => openMenu()}
    onSkipTutorial={() => { dispatch({ type: 'LOAD_STATE', state: skipTutorial(state) }); setView('dashboard'); }}
    restart={<button type="button" className="restart-game" onClick={() => openMenu('new')} title="Recomeçar com os recursos iniciais, sem tutorial."><RotateCcw size={17}/><span>Reiniciar jogo</span></button>}
  />;
}

export default function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [saved, setSaved] = useState(readSession);
  const [session, setSession] = useState<{ id: number; initialState: GameState } | null>(null);
  const [screen, setScreen] = useState<'menu' | 'playing'>('menu');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [saveResult, setSaveResult] = useState<SaveResult | null>(null);
  const [prompt, setPrompt] = useState<StartMode | null>(null);
  const nextId = useRef(0);
  const [initialPreview] = useState(() => createSession('tutorial', settings));
  const preview = snapshot?.state ?? saved ?? initialPreview;
  const previewFrame = useMemo(() => snapshot?.frame ?? restoreFrame(preview), [snapshot, preview]);
  const configure = (next: GameSettings) => { setSettings(next); return saveSettings(next); };

  const start = (mode: StartMode,ticket?:Ticket): boolean => {
    const initialState = ticket?startRanked(ticket):createSession(mode, settings);
    if(mode==='new')initCareer(initialState,'standard')
    if (!prepareSession(initialState)) return false;
    if(initialState.tutorialCompleted)prepareAlertAudio();
    setSaved(initialState.persistenceEnabled ? initialState : null);
    setSnapshot(null);
    setSaveResult(initialState.persistenceEnabled ? 'saved' : 'tutorial');
    setSession({ id: ++nextId.current, initialState });
    setPrompt(null);
    setScreen('playing');
    return true;
  };
  const resume = () => {
    prepareAlertAudio();
    if (!session) {
      if (!saved) return;
      setSession({ id: ++nextId.current, initialState: saved });
    }
    setPrompt(null);
    setScreen('playing');
  };

  return <AccountProvider store={activeStore}>
    {session && <GameProvider key={session.id} initialState={session.initialState} suspended={screen !== 'playing'}>
      <Session active={screen === 'playing'} settings={settings} onSettings={configure} onMenu={(current, result, request) => {
        setSnapshot(current);
        setSaveResult(result);
        if (result === 'saved') setSaved(current.state);
        setPrompt(request ?? null);
        setScreen('menu');
      }}/>
    </GameProvider>}
    {screen === 'menu' && <MainMenu state={preview} frame={previewFrame} canContinue={Boolean(session || saved)} inMemory={Boolean(session)} saveResult={saveResult} settings={settings} initialPrompt={prompt} onContinue={resume} onStart={start} onSettings={configure}/>}
  </AccountProvider>;
}
