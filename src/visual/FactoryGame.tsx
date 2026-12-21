import {RouteMap} from './RouteMap';
import {Route} from 'lucide-react';
import {MovementPanel} from './MovementPanel';
import {inspect} from './inspection';
import { pieces } from './model';
import { OvertimePanel } from '../components/stations/WorkforcePanels';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronsUp, ChevronsDown, Factory, Boxes, Users, Truck, Wallet, ShoppingBag, LayoutDashboard, FlaskConical, Building2, Megaphone, Globe2, Leaf, Play, Pause, Plus, Minus, RotateCcw, RotateCw, Map, Tags, X, ChevronRight, ArrowUpRight, Bell, HelpCircle, Save, Lock, PackageCheck, CircleDot, Wrench, Clock3, BarChart3, Menu, Maximize2, Minimize2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useGame } from '../game/context';
import { dayOf, clockLabel, formatMoney, isUnlocked, finishedTotal, storageCapacity, storageUsed, averageMorale, plantCapacity } from '../game/selectors';
import { gameDate } from '../game/calendar';
import { TUTORIAL_STEPS, LOCK_REASON } from '../game/tutorial';
import { BANKRUPTCY_FLOOR } from '../game/engine';
import { roleModel, TICK_MS } from '../game/content';
import { machineSlots, propertyModel, TENURE_LABEL } from '../game/properties';
import { regionModel } from '../game/regions';
import { plantAreas } from './plant-layout';
import { GameOver } from '../components/GameOver';
import { InboxPanel } from '../components/InboxPanel';
import { StatusPanel } from '../components/StatusPanel';
import { Intro } from '../components/Intro';
import { TutorialCard } from '../components/Shell';
import type { GameState, ViewId } from '../game/types';
import { FactoryScene } from './FactoryScene';
import { MetricsDialog } from './MetricsDialog';
import type { ChartId } from './metrics-model';
import { emptyFrame, observeHour, amount, productionStatus, employeePlace, type Frame } from './model';
import type { GameSettings } from './session-model';
import { finishedAllocation } from './dock-model';
import type { WorldCommand } from './world';
import './factory.css';
import './panel-workspace.css';

const NAV:{id:ViewId;label:string;icon:LucideIcon}[]=[
 {id:'dashboard',label:'Visão geral',icon:LayoutDashboard},{id:'producao',label:'Produção',icon:Factory},{id:'estoque',label:'Estoque',icon:Boxes},{id:'rh',label:'Equipe',icon:Users},{id:'logistica',label:'Logística',icon:Truck},{id:'vendas',label:'Vendas',icon:ShoppingBag},{id:'financas',label:'Finanças',icon:Wallet},
 {id:'pd',label:'Pesquisa',icon:FlaskConical},{id:'imoveis',label:'Imóveis',icon:Building2},{id:'marketing',label:'Marketing',icon:Megaphone},{id:'internacional',label:'Internacional',icon:Globe2},{id:'sustentabilidade',label:'Sustentabilidade',icon:Leaf},
];
type Panel='station'|'inbox'|'guide'|'crew'|'flow'|'overtime'|null;
const summaryKey='factoryfactor:summary-collapsed';
export function FactoryGame({workspace,restart,frame,settings,onSettings,onMenu,onSkipTutorial}:{workspace:(onLocateUnit:(id:string)=>void)=>ReactNode;restart:ReactNode;frame:Frame;settings:GameSettings;onSettings:(settings:GameSettings)=>boolean;onMenu:()=>void;onSkipTutorial:()=>void}){
 const {clock,state,dispatch,view,setView,lastSavedAt}=useGame();
 const [panel,setPanel]=useState<Panel>(null),[intro,setIntro]=useState(false);
 const [panelExpanded,setPanelExpanded]=useState(false);
 const debugMap=typeof window!=='undefined'&&new URLSearchParams(window.location?.search).get('dev')==='mapa';
 const [showMap,setShowMap]=useState(false);
 const resumeAfterMap=useRef(false);
 const toggleMap=()=>{
   if(!showMap)resumeAfterMap.current=!state.paused;
   if(showMap?resumeAfterMap.current&&state.paused:!state.paused)dispatch({type:'TOGGLE_PAUSE'});
   setShowMap(!showMap);
 };
 const labels=settings.labels;
 const [collapsed,setCollapsed]=useState(()=>{
   try{return localStorage.getItem(summaryKey)==='1';}catch{return false;}
 });
 const toggleSummary=()=>{
   setCollapsed(!collapsed);
   try{localStorage.setItem(summaryKey,collapsed?'0':'1');}catch{/* O controle continua disponível nesta sessão. */}
 };
 const summaryAction=collapsed?'Mostrar indicadores e controles da planta':'Ocultar indicadores e controles da planta';
 const [focus,setFocus]=useState('');
 const inspection=useMemo(()=>inspect(state,frame,focus),[state,frame,focus]);
 const notice=state.supplyNotices?.join(' ');
 const [focusedUnit,setFocusedUnit]=useState('');
 const [chart,setChart]=useState<ChartId|null>(null);
 const [command,setCommand]=useState<{id:number;type:WorldCommand}>({id:0,type:settings.camera});
 const day=dayOf(state.hour),date=gameDate(day);
 const overtimePending=state.workforce?.overtime.find(request=>request.day===day&&request.status==='pendente');
 const step=TUTORIAL_STEPS[state.tutorialStep];const panelRef=useRef<HTMLDivElement>(null);const priorView=useRef(view);
 const select=(id:ViewId)=>{setView(id);setPanel('station');};
 useEffect(()=>{if(view!==priorView.current)setPanel('station');priorView.current=view;},[view]);
 useEffect(()=>{if(panel)panelRef.current?.focus();},[panel]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(showMap){if(e.key==='Escape')toggleMap();return;}if(e.key==='Escape'){if(chart||intro)return;if(panel)setPanel(null);else onMenu();return;}if((e.target as HTMLElement).closest('input,textarea,select,button,[contenteditable]'))return;if(e.code==='Space'){e.preventDefault();dispatch({type:'TOGGLE_PAUSE'});}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[dispatch,panel,chart,intro,onMenu,showMap,state.paused]);
 const cmd=(type:WorldCommand)=>{if(type==='home')setFocusedUnit('');setCommand(c=>({id:c.id+1,type}));};
 const locateUnit=(id:string)=>{setFocusedUnit(id);setPanel(null);cmd(id?`plant:${id}`:'home');};
 const areas=useMemo(()=>plantAreas(state),[state.properties,state.equipment.length]);
 const unit=state.properties.find(p=>p.id===focusedUnit);
 const unitModel=unit?propertyModel(unit.propertyId):null;
 const area=areas.find(p=>p.id===focusedUnit);
 useEffect(()=>{if(focusedUnit&&!state.properties.some(p=>p.id===focusedUnit)){setFocusedUnit('');setCommand(c=>({id:c.id+1,type:'home'}));}},[focusedUnit,state.properties]);
 const selected=NAV.find(n=>n.id===view)!;
 const used=storageUsed(state),capacity=storageCapacity(state);
 const status=productionStatus(state,frame);
 const pendingTotal=frame.pendingSales.reduce((sum,lot)=>sum+Math.floor(lot.qty+1e-8),0);
 const allocated=finishedAllocation(state);
 const contractGoods=allocated.reduce((sum,lot)=>sum+lot.contract,0);
 const counterGoods=allocated.reduce((sum,lot)=>sum+lot.counter,0);
 const recent=state.events[0];
 const [tutorialCompact,setTutorialCompact]=useState(()=>typeof window!=='undefined'&&window.innerWidth<=980);

 return <div className={`factory-app ${panel?'has-panel':''} ${panelExpanded?'panel-expanded':''}`}>
  {showMap&&<RouteMap s={state} frame={frame} close={toggleMap}/>}
  {chart&&<MetricsDialog state={state} selected={chart} onSelect={setChart} onClose={()=>setChart(null)}/>}
  {state.cash<BANKRUPTCY_FLOOR&&<GameOver onMenu={onMenu}/>}{intro&&<div className="intro-wrapper"><Intro onClose={()=>setIntro(false)}/><button className="intro-close" aria-label="Fechar apresentação" onClick={()=>setIntro(false)}><X size={20}/></button></div>}
  <header className="factory-header">
   <button className="brand" onClick={()=>setPanel(null)} aria-label="Voltar à fábrica"><span className="brand-mark"><Factory size={25}/></span><span>FACTORY<span className="brand-light">FACTOR</span><small>GESTÃO INDUSTRIAL</small></span></button>
   <div className="header-location"><span className="location-dot"/><span>{state.properties.length>1?'Operação consolidada':'Galpão da família'}<small>{state.properties.length} {state.properties.length===1?'unidade':'unidades'} em operação</small></span></div>
   <div className="game-date"><span>DIA <b>{String(day).padStart(2,'0')}</b></span><div><strong>{clockLabel(state.hour)}</strong><small>{date.weekday} · {date.dayOfMonth} {date.monthShort} · Ano {date.year}</small></div></div>
   <div className="header-actions">
    <button type="button" className="summary-toggle" aria-label={summaryAction} title={summaryAction}
      aria-controls="factory-metrics factory-plant" aria-expanded={!collapsed} onClick={toggleSummary}>
      {collapsed?<ChevronsDown size={20}/>:<ChevronsUp size={20}/>}
    </button>
    <button className="factory-menu-button" onClick={onMenu} title={state.persistenceEnabled?"Menu inicial · pausar e salvar":"Menu inicial · pausar tutorial nesta aba"} aria-label="Abrir menu inicial"><Menu size={18}/><span>Menu</span></button><button className="icon-button" onClick={()=>setPanel(panel==='inbox'?null:'inbox')} title="Caixa de entrada" aria-label="Caixa de entrada"><Bell size={20}/></button><button className="icon-button" onClick={()=>setPanel(panel==='guide'?null:'guide')} title="Ajuda e partida" aria-label="Ajuda e partida"><HelpCircle size={20}/></button></div>
  </header>
  <div className="factory-body">
   <nav className="factory-nav" aria-label="Setores da fábrica">{NAV.map(({id,label,icon:Icon},i)=><button key={id} onClick={()=>select(id)} className={`${panel==='station'&&view===id?'active':''} ${!isUnlocked(state,id)?'locked':''} ${i===7?'nav-divider':''}`} title={isUnlocked(state,id)?label:`${label} · libera no roteiro`} aria-label={label} aria-current={panel==='station'&&view===id?'page':undefined}><Icon size={21}/><span>{label}</span>{!isUnlocked(state,id)&&<Lock size={9} className="nav-lock"/>}</button>)}</nav>
   <main className="factory-main">
    <div id="factory-metrics" className="metric-strip" hidden={collapsed}>
     <button aria-label="Abrir finanças e consultar o caixa" onClick={()=>select('financas')}><span className="metric-icon cash"><Wallet size={19}/></span><span><small>CAIXA DISPONÍVEL</small><strong className={state.cash<0?'negative':''}>{formatMoney(state.cash)}</strong></span></button>
     <button aria-label="Abrir produção e fluxo de materiais" onClick={()=>setPanel('flow')}><span className="metric-icon output"><Factory size={19}/></span><span><small>PRODUÇÃO HOJE</small><strong>{pieces(state.today.produced)} <em>un.</em></strong></span></button>
     <button aria-label="Abrir equipe na fábrica" onClick={()=>setPanel('crew')}><span className="metric-icon crew"><Users size={19}/></span><span><small>EQUIPE</small><strong>{state.employees.length} <em>{state.employees.length===1?'pessoa':'pessoas'}</em></strong></span></button>
     <button aria-label="Abrir estoque e ocupação" onClick={()=>select('estoque')}><span className="metric-icon storage"><Boxes size={19}/></span><span><small>OCUPAÇÃO</small><strong>{amount(used/capacity*100)}<em>%</em></strong></span><span className="mini-fill"><i style={{height:`${Math.min(100,used/capacity*100)}%`}}/></span></button>
    </div>
    {overtimePending&&panel!=='overtime'&&<button className="overtime-shortcut" onClick={()=>{setPanel('overtime');setPanelExpanded(true);}}><Clock3 size={17}/><span>RH solicita horas extras</span><strong>Decidir jornada <ChevronRight size={16}/></strong></button>}
    <div id="factory-plant" className="plant-controls" hidden={collapsed}><label className="auto-pause-setting"><input type="checkbox" checked={state.autoPauseImportant??true} onChange={e=>dispatch({type:'SET_AUTO_PAUSE',enabled:e.target.checked})}/>Pausar em alertas importantes</label>
     <label><Building2 size={17}/><span>Planta em foco</span><select aria-label="Selecionar planta" value={focusedUnit} onChange={event=>locateUnit(event.target.value)}><option value="">Operação completa · {state.properties.length} {state.properties.length===1?'unidade':'unidades'}</option>{state.properties.map(unit=><option key={unit.id} value={unit.id}>{propertyModel(unit.propertyId).name}</option>)}</select></label>
     <span className="plant-facts">{unitModel&&unit?<>{regionModel(unitModel.region).name} · {TENURE_LABEL[unit.tenure]}<small>{area?.equipmentCount??0}/{unitModel.machineSlots} máquinas · {amount(unitModel.capacity)} pontos de armazenagem</small></>:<>{state.equipment.length}/{machineSlots(state)} vagas de máquina<small>{amount(capacity)} pontos de armazenagem compartilhada</small></>}</span>
     <button onClick={()=>select('imoveis')}><Building2 size={16}/>Gerenciar imóveis</button>
    </div>
    <div className="play-space">
     <section className="world-region" aria-label="Vista da fábrica">
      <FactoryScene clock={clock} state={state} onInspect={setFocus} frame={{...frame,focus:inspection.frame.focus}} labels={labels} onSelect={select} onChart={setChart} command={command}/>
      {state.tutorialCompleted&&<div className="flow-picker">
       <select aria-label="Inspecionar fluxo" value={focus} onChange={e=>setFocus(e.target.value)}>
        <option value="">Todos os fluxos</option>
        {inspection.options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
       </select>
       {focus&&<button aria-label="Limpar seleção" onClick={()=>setFocus('')}><X size={16}/></button>}
       {!focus&&<button className={'move-open '+(state.movement?.waiting.length?'busy':'')} onClick={()=>setPanel('flow')}><Truck size={16}/> Tarefas{state.movement?.waiting.length?' · '+state.movement.waiting.length:''}</button>}
       {focus&&<p role="status">{inspection.detail}{inspection.frame.flows.map(l=><span key={l.id}>{l.worker} · {l.label} · {amount(l.qty)} {l.unit}</span>)}</p>}
       {notice&&<p role="alert">{notice}</p>}
      </div>}
      <div className="world-heading"><div className="eyebrow"><span className="tiny-line"/> SUA OPERAÇÃO</div><h1>{unitModel?'Planta em foco':'Chão de fábrica'}</h1><span className={`operation-pill ${state.paused?'is-paused':''}`}><CircleDot size={13}/>{status}</span></div>
      <>{pendingTotal>0&&<button className="dock-queue-note" onClick={()=>setPanel('flow')}><Truck size={14}/>{pieces(pendingTotal)} un. na doca 3 · {frame.dispatchOpen?'aguardam o próximo tique':'saída às 08h'}</button>}</>
      <div className="world-tools" role="toolbar" aria-label="Gráficos e controles de câmera">{debugMap&&<button onClick={toggleMap} disabled={!!state.skipUntilHour} title="Mapa de movimentação" aria-label="Mapa de movimentação"><Route size={18}/></button>}<button onClick={()=>setChart('sales')} aria-label="Abrir gráficos da operação" title="Gráficos da operação"><BarChart3 size={18}/></button><button onClick={()=>cmd('home')} aria-label="Enquadrar fábrica" title="Enquadrar fábrica"><Map size={18}/></button><button onClick={()=>cmd('zoomIn')} aria-label="Aproximar" title="Aproximar"><Plus size={18}/></button><button onClick={()=>cmd('zoomOut')} aria-label="Afastar" title="Afastar"><Minus size={18}/></button><span/><button onClick={()=>cmd('rotate')} aria-label="Girar câmera" title="Girar câmera"><RotateCw size={17}/></button><button onClick={()=>cmd('top')} aria-label="Vista de cima" title="Vista de cima"><LayoutDashboard size={17}/></button><button className={labels?'selected':''} onClick={()=>onSettings({...settings,labels:!labels})} aria-label="Exibir rótulos" aria-pressed={labels} title="Exibir rótulos"><Tags size={17}/></button></div>
      {!state.introSeen?<div className="opening-card"><span className="eyebrow">BEM-VINDO À FÁBRICA</span><h2>Seu primeiro turno.</h2><p>Um galpão herdado. Uma bancada. R$ 32 mil para começar.</p><p className="opening-hint">Contrate, abasteça e coloque a linha em movimento.</p><button className="primary-action" onClick={()=>dispatch({type:'INTRO_ACK'})}>Assumir a fábrica <ArrowUpRight size={18}/></button><button className="text-action" onClick={()=>setIntro(true)}>Conhecer o jogo</button><button className="tutorial-skip" onClick={onSkipTutorial}>Pular tutorial</button></div>:
       !state.tutorialCompleted&&step?<div className={`mission-card ${tutorialCompact?'is-compact':''}`}><button className="tutorial-collapse" aria-label={tutorialCompact?'Expandir tutorial':'Recolher tutorial'} aria-expanded={!tutorialCompact} onClick={()=>setTutorialCompact(v=>!v)}>{tutorialCompact?'Abrir passos':'Recolher'}</button><div className="mission-top"><span>PRIMEIROS PASSOS</span><b>{String(state.tutorialStep+1).padStart(2,'0')} <small>/ {TUTORIAL_STEPS.length}</small></b></div><h2>{step.title}</h2><p>{step.task}</p><div className="mission-progress"><i style={{width:`${(state.tutorialStep+1)/TUTORIAL_STEPS.length*100}%`}}/></div><div className="mission-buttons"><button onClick={()=>select(step.view)}>{NAV.find(n=>n.id===step.view)?.label} <ChevronRight size={16}/></button>{step.completedBy.includes('TUTORIAL_ACK')&&<button className="primary-action" onClick={()=>dispatch({type:'TUTORIAL_ACK'})}>Entendi <ChevronRight size={16}/></button>}</div><button className="tutorial-skip" onClick={onSkipTutorial}>Pular tutorial e assumir a operação</button></div>:null}
      <div className="clock-controls">{(state.hour%24>=18||state.hour%24<8)&&<button className="skip-morning" onClick={()=>dispatch({type:'SKIP_TO_MORNING'})} disabled={!!state.skipUntilHour} aria-label="Avançar simulação até as 8 horas">{state.skipUntilHour?'Avançando…':'Pular para 8h'}</button>}<span className="clock-state">{state.paused?'PAUSADO':`1h = ${TICK_MS/1000/state.speed}s`}</span><button className={`play-toggle ${!state.paused?'playing':''}`} onClick={()=>dispatch({type:'TOGGLE_PAUSE'})} title={state.paused?'Retomar · Espaço':'Pausar · Espaço'} aria-label={state.paused?'Retomar relógio':'Pausar relógio'}>{state.paused?<Play size={20} fill="currentColor"/>:<Pause size={20} fill="currentColor"/>}</button><div className="speed-buttons">{([1,2,4]as const).map(speed=><button key={speed} className={state.speed===speed?'active':''} aria-label={`Velocidade ${speed} vezes`} aria-pressed={state.speed===speed} title={`1 hora de jogo em ${TICK_MS/1000/speed} segundos`} onClick={()=>dispatch({type:'SET_SPEED',speed})}>{speed}×</button>)}</div></div>
      <span className="camera-hint">Arraste para girar · aproxime com dois dedos</span>
     </section>
     {panel&&<aside ref={panelRef} tabIndex={-1} className={`management-drawer ${panelExpanded?'is-expanded':''}`} aria-label={panel==='station'?selected.label:'Painel da fábrica'}><div className="drawer-heading"><span><h2>{panel==='station'?selected.label:panel==='inbox'?'Caixa de entrada':panel==='guide'?'Ajuda e partida':panel==='crew'?'Equipe na fábrica':panel==='overtime'?'Jornada extra':'Fluxo de materiais'}</h2></span><div className="drawer-tools">{panelExpanded&&<><select className="drawer-speed" aria-label="Velocidade no painel" value={state.speed} onChange={e=>dispatch({type:'SET_SPEED',speed:Number(e.target.value) as 1|2|4})}><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option></select><button type="button" className="drawer-clock" aria-label={state.paused?'Retomar relógio no painel':'Pausar relógio no painel'} onClick={()=>dispatch({type:'TOGGLE_PAUSE'})}>{state.paused?<Play size={16}/>:<Pause size={16}/>}</button></>}<button type="button" className="drawer-size-button" onClick={()=>setPanelExpanded(v=>!v)} aria-pressed={panelExpanded} aria-label={panelExpanded?'Reduzir painel':'Ampliar painel'}>{panelExpanded?<Minimize2 size={17}/>:<Maximize2 size={17}/>}<span>{panelExpanded?'Reduzir':'Ampliar'}</span></button><button onClick={()=>setPanel(null)} className="icon-button" aria-label="Fechar painel"><X size={21}/></button></div></div>{panelExpanded&&(state.hour%24>=18||state.hour%24<8)&&<div className="drawer-night-action"><button className="skip-morning" onClick={()=>dispatch({type:'SKIP_TO_MORNING'})} disabled={!!state.skipUntilHour}>{state.skipUntilHour?'Avançando…':'Pular para 8h'}</button></div>}<div className="drawer-content">
      {panel==='station'&&<>{!isUnlocked(state,view)&&step&&<div className="drawer-notice"><Lock size={18}/><p>{LOCK_REASON[view]??'Continue o roteiro para liberar este setor.'}</p><button onClick={()=>select(step.view)}>Ir ao passo atual</button></div>}{workspace(locateUnit)}{view==='dashboard'&&<details className="panel-details overview-game-actions"><summary>Opções da partida</summary>{restart}</details>}</>}
      {panel==='overtime'&&<OvertimePanel/>}
      {panel==='inbox'&&<><InboxPanel/><StatusPanel/></>}
      {panel==='guide'&&<><TutorialCard/><section className="guide-card"><h3>Observe. Decida. Produza.</h3><p>Selecione um setor da fábrica ou um ícone lateral para abrir seus controles. A cena acompanha a sua partida.</p><p>As plantas ocupam módulos conforme suas vagas de máquina. Use o seletor para localizar uma unidade e “Gerenciar imóveis” para comprar, alugar, financiar ou devolver. Estoque, equipe de apoio e resultados pertencem à operação compartilhada.</p><p>Em 1×, uma hora do jogo leva {TICK_MS/1000} segundos e um dia completo leva 6 minutos e 24 segundos. Pausa, 2× e 4× ficam disponíveis em todos os dias.</p><p>Use <b>Espaço</b> para pausar. Arraste a cena para girar e use + / − para aproximar.</p><p>Na cena aparecem somente os funcionários dentro do turno. Fora do turno, as figuras ficam invisíveis; a equipe permanece contratada. Os trajetos são esquemáticos. Caixas representam lotes; os rótulos mostram a quantidade de cada lote.</p><p>No financeiro, notas verdes indicam entradas e notas coral indicam saídas. Documentos azuis representam valores a receber; documentos cinza representam registros sem movimentação de caixa. Os avisos destacam lançamentos, parcelas e fechamentos reais. Clique no setor para consultar o extrato.</p><p>O movimento mostra a última hora concluída. Ao pausar, ele também para. Aproxime a câmera para ver nomes, saldos e estados individuais.</p><p>{state.persistenceEnabled?'A partida é salva neste navegador a cada virada de dia, ao abrir o menu e ao sair da aba.':'Durante o roteiro de abertura, a partida ainda não é salva.'}</p><button className="secondary-action" onClick={()=>setIntro(true)}>Ver apresentação original</button>{!state.tutorialCompleted&&<button className="tutorial-skip" onClick={onSkipTutorial}>Pular tutorial e manter esta partida</button>}</section></>}
      {panel==='crew'&&<><div className="summary-row"><span>{state.employees.length} {state.employees.length===1?'pessoa':'pessoas'}</span><span>Moral {Math.round(averageMorale(state))}%</span></div>{state.employees.length===0?<div className="empty-info"><Users size={30}/><h3>O primeiro posto está esperando.</h3><p>Contrate sua equipe para movimentar a fábrica.</p></div>:state.employees.map((e,i)=>{const place=employeePlace(state,i);return <div className="person-row" key={e.id}><span className="person-avatar">{e.name.slice(0,1)}</span><div><strong>{e.name}</strong><p>{roleModel(e.role).name} · {place.task}</p><small>Perícia {e.skill.toFixed(0)} · Fadiga {e.fatigue.toFixed(0)}%</small></div></div>})}<button className="primary-action" onClick={()=>select('rh')}>Gerenciar equipe <ChevronRight size={16}/></button></>}
      {panel==='flow'&&<><MovementPanel/><div className="flow-intro"><span className="eyebrow">HORA CONCLUÍDA · {clockLabel(frame.hour)}</span><h3>{pieces(frame.produced)} unidades produzidas</h3><p>As caixas em movimento representam estes lotes. A quantidade fica indicada em cada rótulo.</p></div><div className="summary-row"><span>{pieces(frame.sold)} un. no balcão</span><span>{pieces(finishedTotal(state))} un. prontas</span></div><div className="dock-breakdown"><p><i className="contract-swatch"/>Reservado para contratos <b>{pieces(contractGoods)} un.</b></p><p><i className="counter-swatch"/>Estoque / balcão <b>{pieces(counterGoods)} un.</b></p><p><Clock3 size={14}/>Vendido, aguardando na doca 3 <b>{pieces(pendingTotal)} un.</b></p></div>{frame.pendingSales.length>0&&<div className="dock-pending"><strong>Doca 3 · {frame.dispatchOpen?'expedição no próximo tique':'aguardando abertura às 08h'}</strong>{frame.pendingSales.map(lot=><p key={`${lot.productId}:${lot.lotId??lot.soldAtHour}`}>{lot.label}{lot.lotId?` · ${lot.lotId}`:''}<b>{pieces(lot.qty)} un.</b></p>)}</div>}{!frame.reconciled&&<p className="drawer-notice">O total de produção está disponível. O detalhamento dos lotes desta hora não pôde ser conciliado.</p>}{frame.flows.length===0?<div className="empty-info"><PackageCheck size={30}/><h3>Sem movimento nesta hora.</h3><p>Os lotes aparecem quando houver consumo, produção, venda ou recebimento.</p></div>:frame.flows.map(f=><div className="flow-row" key={f.id}><span className="flow-color" style={{background:f.color}}/><div><small>{{reserva:'RESERVA · DOCA 2',material:'ESTOQUE → PRODUÇÃO',producao:'PRODUÇÃO → EXPEDIÇÃO',venda:f.stage==='aguardando'?'DOCA 3 · VENDIDO, AGUARDANDO':'DOCA 3 · VENDA / SAÍDA',recebimento:'DOCA 1 · RECEBIMENTO',entrega:'DOCA 2 · CONTRATO',expedicao_balcao:'DOCA 3 · EXPEDIÇÃO ACUMULADA'}[f.kind]}</small><strong>{f.worker} · {f.label}</strong></div><b>{f.unit==='un.'?pieces(f.qty):amount(f.qty)} <small>{f.unit}</small></b></div>)}<p className="flow-footnote">Cada pallet contém apenas um produto de um lote. Suportes usam caixas de 10 peças; gabinetes, proteção individual; redutores, caixotes de 2 peças. Faixas azuis indicam contratos; ocre indica Estoque Balcão; violeta indica vendas aguardando saída. A reserva considera as entregas nos próximos dois dias e os contratos de exclusividade. As vendas noturnas já são registradas no caixa e ficam na doca 3 até as 08h, salvo quando uma máquina estiver operando no turno noturno. Os saldos já incluem a hora concluída; o movimento é sua representação visual. Perdas naturais de estoque não são representadas como material produzido. A produção e as vendas novas trabalham com peças inteiras. Saldos fracionários de partidas anteriores são preservados no cálculo; os contadores mostram unidades completas. Insumos em kg ou litros mantêm casas decimais.</p></>}
     </div></aside>}
    </div>
    <footer className="factory-footer"><button className="event-ticker" onClick={()=>setPanel('inbox')}><Bell size={14}/><span>{recent?.message??'Sua fábrica está pronta para começar.'}</span><ChevronRight size={14}/></button><div className="save-status"><Save size={13}/>{state.persistenceEnabled?lastSavedAt?'Salvo neste navegador':'Salvamento ativo':'Tutorial não salvo: fechar a aba perde os passos'}</div></footer>
   </main>
  </div>
 </div>;
}
