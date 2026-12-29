import {AndroidMenu} from '../integrations/AndroidMenu'
import {shortDate} from '../game/calendar'
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronRight, Factory, LogOut, Pause, Play, Plus, Save, Settings2 } from 'lucide-react';
import { clockLabel, dayOf, formatMoney } from '../game/selectors';
import { TUTORIAL_STEPS } from '../game/tutorial';
import { hourDurationMs } from '../game/content';
import type { GameState } from '../game/types';
import { FactoryScene } from './FactoryScene';
import type { Frame } from './model';
import { DEFAULT_SETTINGS, type GameSettings, type StartMode } from './session-model';
import type { SaveResult } from './session-storage';
import './main-menu.css';

type Props = {
  state: GameState;
  frame: Frame;
  canContinue: boolean;
  inMemory: boolean;
  saveResult: SaveResult | null;
  settings: GameSettings;
  initialPrompt: StartMode | null;
  onContinue: () => void;
  onStart: (mode: StartMode,ticket?:import('../game/ranked').Ticket) => boolean;
  onSettings: (settings: GameSettings) => boolean;
};

function NewGameConfirmation({ mode, onCancel, onConfirm }: { mode: StartMode; onCancel: () => void; onConfirm: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  return <dialog ref={dialog} className="new-game-confirm" aria-labelledby="new-game-title" aria-describedby="new-game-description" onCancel={event => { event.preventDefault(); onCancel(); }}>
    <span className="start-kicker">RECOMEÇAR A OPERAÇÃO</span>
    <h2 id="new-game-title">{mode === 'tutorial' ? 'Iniciar o tutorial?' : 'Começar um novo jogo?'}</h2>
    <p id="new-game-description">A nova partida substitui o salvamento atual. Os resultados das cinco partidas anteriores ficam neste navegador. Você começa com o galpão, a bancada, os materiais e o capital iniciais.</p>
    <p className="confirm-detail">{mode === 'tutorial' ? `O roteiro tem ${TUTORIAL_STEPS.length} passos e não é salvo. Fechar ou recarregar a aba perde os passos já feitos. Concluir ou pular o tutorial ativa o salvamento.` : 'Você entra direto na gestão. O relógio começa pausado.'}</p>
    <div className="confirm-actions"><button autoFocus className="start-secondary" onClick={onCancel}>Cancelar</button><button className="start-primary" onClick={onConfirm}>{mode === 'tutorial' ? 'Iniciar tutorial' : 'Iniciar novo jogo'}<ArrowRight size={17}/></button></div>
  </dialog>;
}

export function MainMenu({ state, frame, canContinue, inMemory, saveResult, settings, initialPrompt, onContinue, onStart, onSettings }: Props) {
  const [page, setPage] = useState<'main' | 'settings' | 'exit'>('main');
  const [prompt, setPrompt] = useState<StartMode | null>(initialPrompt);
  const [error, setError] = useState('');
  const [settingsMessage, setSettingsMessage] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const preview = useMemo(() => ({ ...state, paused: true }), [state]);
  const camera = useMemo(() => ({ id: 0, type: settings.camera }), [settings.camera]);
  useEffect(() => { title.current?.focus(); }, [page]);

  const start = (mode: StartMode) => {
    if (!onStart(mode)) {
      setPrompt(null);
      setError(canContinue ? 'Não foi possível preparar o salvamento. A partida atual continua disponível. Verifique o armazenamento do navegador e tente novamente.' : 'Não foi possível iniciar o salvamento. Verifique o armazenamento do navegador e tente novamente.');
    }
  };
  const choose = (mode: StartMode) => { setError(''); if (canContinue) setPrompt(mode); else start(mode); };
  const configure = (next: GameSettings) => {
    setSettingsMessage(onSettings(next) ? 'Configuração salva.' : 'Configuração aplicada nesta sessão. Não foi possível salvar neste navegador.');
  };
  const saveText = saveResult === 'error' ? 'Não foi possível salvar. A partida continua nesta aba; retome e tente abrir o menu novamente antes de fechar.'
    : inMemory && !state.persistenceEnabled ? 'Tutorial pausado nesta aba. Conclua ou pule o roteiro para ativar o salvamento.'
      : saveResult === 'saved' ? 'Progresso salvo neste navegador.'
        : canContinue ? 'Partida salva neste navegador.' : 'Seu primeiro turno está esperando.';

  return <main className="start-screen">
    {page !== 'exit' && <div className="start-scene" aria-hidden="true"><FactoryScene state={preview} frame={frame} labels={false} onSelect={() => {}} onChart={() => {}} command={camera}/></div>}
    <div className="start-shade"/>
    <div className="start-shell">
      <header className="start-header"><span className="start-emblem"><Factory size={23}/></span><span>FACTORYFACTOR<small>GESTÃO INDUSTRIAL</small></span><span className="start-edition">MENU PRINCIPAL</span></header>
      {page === 'main' && <div className="start-content">
        <section className="start-panel" aria-labelledby="start-title">
          <span className="start-kicker">SUA FÁBRICA. SUAS DECISÕES.</span>
          <h1 id="start-title" tabIndex={-1} ref={title}>FACTORY<span>FACTOR</span></h1>
          <p className="start-intro">Da primeira peça à próxima expansão.</p>
          <nav className="start-options" aria-label="Menu inicial" onKeyDown={event => {
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
            const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
            event.preventDefault(); buttons[next]?.focus();
          }}>
            <button className={!canContinue ? 'recommended' : ''} onClick={() => choose('new')}><Plus size={22}/><span>Novo Jogo<small>Comece uma nova fábrica</small></span><ChevronRight size={19}/></button>
            <button className={canContinue ? 'recommended' : ''} onClick={onContinue} disabled={!canContinue}><Play size={20}/><span>Continue<small>{canContinue ? inMemory ? 'Retome a partida em andamento' : 'Retome seu último salvamento' : 'Nenhuma partida salva'}</small></span><ChevronRight size={19}/></button>
            <AndroidMenu state={state} canContinue={canContinue} start={ticket=>onStart('new',ticket)}/>
            <button onClick={() => setPage('settings')}><Settings2 size={21}/><span>Configuração<small>Ajuste sua experiência</small></span><ChevronRight size={19}/></button>
            <button onClick={() => setPage('exit')}><LogOut size={21}/><span>Sair<small>Encerrar por aqui</small></span><ChevronRight size={19}/></button>
          </nav>
          {error && <p className="start-warning" role="alert">{error}</p>}
        </section>
        <aside className="start-resume" aria-label="Resumo da partida">
          <span className="start-kicker"><Pause size={13}/> {canContinue ? 'OPERAÇÃO EM ESPERA' : 'PRONTA PARA COMEÇAR'}</span>
          <h2>{state.properties.length > 1 ? `${state.properties.length} plantas. Uma operação.` : 'Galpão da família'}</h2>
          {canContinue ? <><div className="resume-values"><span><small>DATA DA PARTIDA</small><strong>{shortDate(dayOf(state.hour))} <em>· {clockLabel(state.hour)}</em></strong></span><span><small>CAIXA DISPONÍVEL</small><strong>{formatMoney(state.cash)}</strong></span></div>{!state.tutorialCompleted && <p className="resume-tutorial">Tutorial · passo {state.tutorialStep + 1} de {TUTORIAL_STEPS.length}</p>}</> : <p>Uma bancada, materiais e R$ 32 mil.<br/>O próximo passo é seu.</p>}
          <p className={`resume-save ${saveResult === 'error' ? 'save-error' : ''}`} role="status"><Save size={15}/>{saveText}</p>
        </aside>
      </div>}
      {page === 'settings' && <section className="start-settings" aria-labelledby="settings-title">
        <button className="start-back" onClick={() => setPage('main')}><ArrowLeft size={18}/>Voltar ao menu</button>
        <span className="start-kicker">DO SEU JEITO</span><h1 id="settings-title" tabIndex={-1} ref={title}>Configuração</h1>
        <p>As preferências ficam neste navegador.</p>
        <label className="settings-switch"><span><strong>Rótulos na fábrica</strong><small>Identifique setores, equipe e materiais na cena.</small></span><input type="checkbox" checked={settings.labels} onChange={event => configure({ ...settings, labels: event.target.checked })}/></label>
        <fieldset><legend>Câmera ao entrar na fábrica</legend><div className="settings-options">{([{ value: 'home', label: 'Isométrica' }, { value: 'top', label: 'Vista de cima' }] as const).map(option => <label key={option.value}><input type="radio" name="camera" value={option.value} checked={settings.camera === option.value} onChange={() => configure({ ...settings, camera: option.value })}/><span>{option.label}</span></label>)}</div></fieldset>
        <fieldset><legend>Velocidade de novas partidas</legend><div className="settings-options">{([1, 2, 4] as const).map(speed => <label key={speed}><input type="radio" name="starting-speed" value={speed} checked={settings.startingSpeed === speed} onChange={() => configure({ ...settings, startingSpeed: speed })}/><span>{speed}×<small>1h = {hourDurationMs(speed) / 1000}s</small></span></label>)}</div><p>A partida começa pausada. Você pode mudar entre 1×, 2× e 4× a qualquer momento. “Continue” mantém a velocidade da sua partida.</p></fieldset>
        <div className="settings-bottom"><button className="start-secondary" onClick={() => configure({ ...DEFAULT_SETTINGS })}>Restaurar padrão</button><span role="status">{settingsMessage && <><Check size={15}/>{settingsMessage}</>}</span></div>
      </section>}
      {page === 'exit' && <section className="start-exit" aria-labelledby="exit-title"><span className="exit-mark"><Factory size={40}/></span><span className="start-kicker">TURNO ENCERRADO</span><h1 id="exit-title" tabIndex={-1} ref={title}>Até o próximo turno.</h1><p>{saveResult === 'error' ? 'O jogo está parado. Retome para tentar salvar antes de fechar a aba.' : 'O jogo está parado. Você pode fechar esta aba.'}</p><p className={saveResult === 'error' ? 'start-warning' : 'exit-save'} role="status">{inMemory && !state.persistenceEnabled ? 'O tutorial continua disponível enquanto esta aba estiver aberta. Se fechar agora, os passos do tutorial não serão salvos.' : saveText}</p><button className="start-primary" onClick={() => setPage('main')}><ArrowLeft size={18}/>Voltar ao menu</button></section>}
      <footer className="start-footer"><span>FACTORYFACTOR <i/> SIMULAÇÃO INDUSTRIAL</span><span>{page === 'main' ? 'Use as setas para escolher · Enter para abrir' : 'O tempo do jogo fica parado no menu'}</span></footer>
    </div>
    {prompt && <NewGameConfirmation mode={prompt} onCancel={() => setPrompt(null)} onConfirm={() => start(prompt)}/>}
  </main>;
}
