import { Factory, Lock, Pause, Play, Save, ShieldAlert } from 'lucide-react';

import { useAccount } from '../game/accountStore';
import { gameDate } from '../game/calendar';
import { useGame } from '../game/context';
import { entitlementsFor } from '../game/entitlements';
import {
  clockLabel,
  dayOf,
  formatMoney,
  isUnlocked,
  shiftLabel,
} from '../game/selectors';
import { LOCK_REASON, TUTORIAL_STEPS } from '../game/tutorial';
import type { ViewId } from '../game/types';
import { Badge, Button } from './ui/kit';

interface NavItem {
  id: ViewId;
  label: string;
  icon: string;
  hint?: string;
}

const PANELS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '📋' },
  { id: 'pd', label: 'P&D', icon: '🔬' },
  { id: 'imoveis', label: 'Imóveis', icon: '🏢', hint: 'Unidades, filiais e regiões' },
  { id: 'marketing', label: 'Marketing', icon: '📣' },
  { id: 'internacional', label: 'Internacional', icon: '🌍' },
  { id: 'sustentabilidade', label: 'Sustentabilidade', icon: '🌱' },
];

const STATIONS: NavItem[] = [
  { id: 'producao', label: 'Produção', icon: '🏭', hint: 'Máquinas, ferramentas e turnos' },
  { id: 'estoque', label: 'Estoque', icon: '📦', hint: 'Material, compras e espaço do galpão' },
  { id: 'rh', label: 'Equipe', icon: '👷', hint: 'Quem trabalha aqui e quem contratar' },
  { id: 'logistica', label: 'Logística', icon: '🚚', hint: 'Clientes fixos, caminhões e entregas' },
  { id: 'financas', label: 'Finanças', icon: '📊', hint: 'Caixa, resultado, crédito e capital' },
  { id: 'vendas', label: 'Vendas', icon: '📈', hint: 'Catálogo, preços e procura' },
];

export function Header() {
  const { state, dispatch, lastSavedAt } = useGame();
  const { account } = useAccount();
  // Pausa e velocidades permanecem disponíveis durante toda a partida.
  const direitos = entitlementsFor(account.plan, dayOf(state.hour), Boolean(account.userId));
  const podeTempo = direitos.podeControlarTempo;
  const day = dayOf(state.hour);
  const date = gameDate(day);

  return (
    <header className="sticky top-0 z-20 border-b border-slate-700/60 bg-slate-900/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3">
        <h1 className="flex items-center gap-2 text-lg font-bold text-slate-50">
          <Factory className="h-5 w-5 text-sky-400" /> FactoryFactor
        </h1>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-md bg-slate-800 px-3 py-1.5 font-medium tabular-nums text-emerald-400">
            {formatMoney(state.cash)}
          </span>
          <span
            className="rounded-md bg-slate-800 px-3 py-1.5 tabular-nums text-slate-200"
            title={`Dia ${day} de operação · ${date.dayOfMonth} de ${date.monthName} do ano ${date.year}`}
          >
            <span className="font-medium">
              {String(date.dayOfMonth).padStart(2, '0')} {date.monthShort}
            </span>
            <span className="mx-1.5 text-slate-500">·</span>
            Ano {date.year}
            <span className="mx-1.5 text-slate-500">·</span>
            {clockLabel(state.hour)}
            <span className="mx-1.5 text-slate-500">·</span>
            <span className={shiftLabel(state.hour) === 'Dia' ? 'text-amber-300' : 'text-indigo-300'}>
              {shiftLabel(state.hour)}
            </span>
            <span className="ml-2 text-xs text-slate-500">d{day}</span>
          </span>

          <div
            className={`flex items-center overflow-hidden rounded-md bg-slate-800 ${
              podeTempo ? '' : 'opacity-60'
            }`}
            title={direitos.motivo.tempo ?? undefined}
          >
            <button
              type="button"
              disabled={!podeTempo}
              onClick={() => dispatch({ type: 'TOGGLE_PAUSE' })}
              className="px-3 py-1.5 text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:hover:bg-transparent"
              title={
                direitos.motivo.tempo ??
                (state.paused ? 'Retomar o relógio' : 'Pausar o relógio')
              }
            >
              {!podeTempo ? (
                <Lock className="h-4 w-4" />
              ) : state.paused ? (
                <Play className="h-4 w-4" />
              ) : (
                <Pause className="h-4 w-4" />
              )}
            </button>
            {([1, 2, 4] as const).map((speed) => (
              <button
                key={speed}
                type="button"
                disabled={!podeTempo && speed !== 1}
                onClick={() => dispatch({ type: 'SET_SPEED', speed })}
                title={speed === 1 ? undefined : direitos.motivo.tempo ?? undefined}
                className={`px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed ${
                  state.speed === speed ? 'bg-sky-600 text-white' : 'text-slate-300 hover:bg-slate-700'
                } disabled:hover:bg-transparent`}
              >
                {speed}x
              </button>
            ))}
          </div>

          {!podeTempo && (
            <span className="hidden items-center gap-1.5 rounded-md bg-amber-900/40 px-3 py-1.5 text-xs text-amber-300 sm:flex">
              <Lock className="h-3.5 w-3.5" />
              Controle de tempo é da assinatura
            </span>
          )}

          {state.persistenceEnabled ? (
            <span
              className="flex items-center gap-1.5 rounded-md bg-slate-800 px-3 py-1.5 text-xs text-slate-300"
              title={lastSavedAt ? `Último salvamento: ${lastSavedAt.toLocaleTimeString('pt-BR')}` : 'Salva a cada virada de dia'}
            >
              <Save className="h-3.5 w-3.5 text-emerald-400" />
              {lastSavedAt ? lastSavedAt.toLocaleTimeString('pt-BR') : 'Ativo'}
            </span>
          ) : (
            <span
              className="flex items-center gap-1.5 rounded-md bg-amber-900/40 px-3 py-1.5 text-xs text-amber-300"
              title="Durante o roteiro de abertura nada é gravado: se você recarregar a página, volta ao começo."
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Roteiro de abertura — nada é salvo ainda
            </span>
          )}
        </div>
      </div>
    </header>
  );
}

function NavButton({ id, label, icon, hint }: { id: ViewId; label: string; icon: string; hint?: string }) {
  const { state, view, setView } = useGame();
  const unlocked = isUnlocked(state, id);
  const active = view === id;

  return (
    <button
      type="button"
      disabled={!unlocked}
      onClick={() => setView(id)}
      title={unlocked ? hint : LOCK_REASON[id] ?? 'Continue o roteiro para liberar.'}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      // Em telas estreitas os botões viram uma tira horizontal rolável: a lista
      // vertical de onze itens empurrava a estação inteira para fora da tela.
      className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm transition lg:w-full ${
        active
          ? 'bg-sky-600 font-medium text-white'
          : unlocked
            ? 'text-slate-200 hover:bg-slate-700/70'
            : 'cursor-not-allowed text-slate-600'
      }`}
    >
      <span aria-hidden>{unlocked ? icon : '🔒'}</span>
      <span className="truncate lg:flex-1">{label}</span>
    </button>
  );
}

function NavGroup({ title, items }: { title: string; items: NavItem[] }) {
  return (
    <div className="min-w-0">
      <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 lg:px-3">
        {title}
      </p>
      <nav className="flex gap-1 overflow-x-auto pb-1 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0">
        {items.map((item) => (
          <NavButton key={item.id} {...item} />
        ))}
      </nav>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="rounded-xl border border-slate-700/60 bg-slate-800/70 p-3">
      {/* Lado a lado no tablet, empilhado no desktop, rolável no celular. */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 lg:gap-5">
        <NavGroup title="Visão geral" items={PANELS} />
        <NavGroup title="Onde trabalhar" items={STATIONS} />
      </div>
    </aside>
  );
}

/**
 * Cartão do roteiro de abertura.
 *
 * Vivia no fim da coluna da direita, o que significava que num celular ele
 * aparecia DEPOIS da estação inteira: o jogador tinha de rolar a tela toda para
 * descobrir qual era o passo. Agora é uma faixa de largura total logo abaixo do
 * cabeçalho — primeiro no DOM, primeiro na tela, em qualquer largura.
 */
export function TutorialCard() {
  const { state, dispatch, view, setView } = useGame();
  if (state.tutorialCompleted) return null;

  const step = TUTORIAL_STEPS[state.tutorialStep];
  if (!step) return null;

  const onTarget = view === step.view;
  // Passos de leitura são confirmados pelo botão; os demais, pela ação real.
  const isAckStep = step.completedBy.includes('TUTORIAL_ACK') && (step.id!=='resultado'||state.guide?.reviewed);
  const progresso = ((state.tutorialStep + 1) / TUTORIAL_STEPS.length) * 100;

  return (
    <section className="overflow-hidden rounded-xl border border-sky-700/60 bg-sky-950/40">
      <div className="h-1 bg-sky-900/60">
        <div
          className="h-full bg-sky-400 transition-[width] duration-500"
          style={{ width: `${progresso}%` }}
        />
      </div>

      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="sky">
              Passo {state.tutorialStep + 1} de {TUTORIAL_STEPS.length}
            </Badge>
            <h3 className="font-semibold text-sky-100">{step.title}</h3>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-sky-200/80">{step.body}</p>
        </div>

        <div className="flex flex-col gap-2 rounded-lg bg-sky-900/50 p-3">
          <p className="text-sm font-medium leading-relaxed text-sky-100">▸ {step.task}</p>
          <div className="flex flex-wrap gap-2">
            {!onTarget && (
              <Button size="sm" variant="ghost" onClick={() => setView(step.view)}>
                Levar-me até lá
              </Button>
            )}
            {isAckStep && (
              <Button size="sm" onClick={() => dispatch({ type: 'TUTORIAL_ACK' })}>
                Entendi, continuar
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
