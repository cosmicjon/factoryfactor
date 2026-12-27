import {eventDateText} from '../game/calendar'
import {clockLabel} from '../game/selectors'
import { useState } from 'react';

import { shortDate } from '../game/calendar';
import { useGame } from '../game/context';
import {
  KIND_ICON,
  KIND_LABEL,
  inbox,
  inboxCounts,
  type InboxItem,
  type InboxPriority,
} from '../game/inbox';
const PRIORITY_STYLE: Record<InboxPriority, { border: string; dot: string; label: string }> = {
  alta: { border: 'border-rose-800/60 bg-rose-950/25', dot: 'bg-rose-500', label: 'urgente' },
  media: { border: 'border-amber-800/50 bg-amber-950/20', dot: 'bg-amber-500', label: 'atenção' },
  baixa: { border: 'border-slate-700/60 bg-slate-900/50', dot: 'bg-sky-500', label: 'quando puder' },
};

const TONE_STYLES: Record<string, string> = {
  info: 'border-slate-600 bg-slate-800/70 text-slate-300',
  sucesso: 'border-emerald-700/60 bg-emerald-950/40 text-emerald-200',
  alerta: 'border-amber-700/60 bg-amber-950/40 text-amber-200',
  erro: 'border-rose-700/60 bg-rose-950/40 text-rose-200',
  tutorial: 'border-sky-700/60 bg-sky-950/40 text-sky-200',
};

/**
 * Um item da correspondência. Fechado mostra remetente e assunto; aberto mostra
 * o corpo e o botão que leva à estação onde a decisão é tomada.
 */
type OpenItem = (item: InboxItem) => void;
function InboxRow({ item,onOpen }: { item: InboxItem; onOpen?: OpenItem }) {
  const { setView } = useGame();
  const [open, setOpen] = useState(false);
  const style = PRIORITY_STYLE[item.priority];

  return (
    <li className={`rounded-lg border transition ${style.border}`}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-start gap-2 px-2.5 py-2 text-left"
      >
        <span className="mt-1 flex shrink-0 items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden />
          <span aria-hidden>{KIND_ICON[item.kind]}</span>
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-xs font-medium text-slate-200">{item.from}</span>
            <span className="shrink-0 font-mono text-[10px] text-slate-500">
              {KIND_LABEL[item.kind]}
            </span>
          </span>
          <span className={`mt-0.5 block text-xs text-slate-400 ${open ? '' : 'line-clamp-2'}`}>
            {item.subject}
          </span>
        </span>

        <span className={`mt-1 shrink-0 text-[10px] text-slate-500 transition ${open ? 'rotate-90' : ''}`}>
          ▸
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-700/40 px-2.5 py-2">
          <p className="text-xs leading-relaxed text-slate-400">{item.body}</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wide text-slate-500">{style.label}</span>
            <button
              type="button"
              onClick={() => onOpen ? onOpen(item) : setView(item.view)}
              className="rounded-md bg-sky-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-sky-500"
            >
              {item.cta} →
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * Caixa de entrada.
 *
 * Substitui o antigo "O que aconteceu", que era só um log passivo. Aqui a
 * correspondência vem primeiro — o que espera decisão sua, ordenado por quem
 * cobra mais cedo — e o histórico vira a segunda aba, para quando o jogador
 * quiser entender o que já passou.
 */
export function InboxPanel({onOpen,entries,history}: {history?:boolean;onOpen?:OpenItem;entries?:InboxItem[]}) {
  const { state } = useGame();
  const [tab, setTab] = useState<'entrada' | 'historico'>(history?'historico':'entrada');

  const items = entries ?? inbox(state);
  const counts = inboxCounts(items);
  const urgentes = counts.alta;

  return (
    <section className="flex shrink-0 flex-col rounded-xl border border-slate-700/60 bg-slate-800/70">
      <header className="shrink-0 border-b border-slate-700/60 px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <h3 className="whitespace-nowrap text-sm font-semibold text-slate-100">
            <span aria-hidden>📬</span> Caixa de entrada
          </h3>
          <div className="flex overflow-hidden rounded-md bg-slate-900/70 text-[11px]">
            <button
              type="button"
              onClick={() => setTab('entrada')}
              className={`flex items-center gap-1 px-2 py-1 font-medium transition ${
                tab === 'entrada' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Entrada
              {items.length > 0 && (
                <span
                  className={`rounded px-1 tabular-nums ${
                    urgentes > 0
                      ? 'bg-rose-600 text-white'
                      : tab === 'entrada'
                        ? 'bg-sky-800 text-sky-100'
                        : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  {items.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('historico')}
              className={`px-2 py-1 font-medium transition ${
                tab === 'historico' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Histórico
            </button>
          </div>
        </div>
      </header>

      <div className="max-h-[26rem] overflow-y-auto p-2.5 lg:max-h-none lg:overflow-visible">
        {tab === 'entrada' ? (
          items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-emerald-800/50 bg-emerald-950/20 p-4 text-center text-sm text-emerald-200">
              Nada esperando por você. A fábrica está rodando sozinha neste momento.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {items.map((item) => (
                <InboxRow onOpen={onOpen} key={item.id} item={item} />
              ))}
            </ul>
          )
        ) : state.events.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-700 bg-slate-900/40 p-4 text-center text-sm text-slate-400">
            Nada aconteceu ainda.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {state.events.map((event) => (
              <li
                key={event.id}
                className={`rounded-md border px-2.5 py-1.5 text-xs ${TONE_STYLES[event.tone]}`}
              >
                <span className="mr-1.5 font-mono text-[10px] opacity-60">
                  {shortDate(event.day)} {clockLabel(event.hour)}
                </span>
                {eventDateText(event.message)}
              </li>
            ))}
          </ul>
        )}
      </div>

      {tab === 'entrada' && items.length > 0 && (
        <footer className="shrink-0 border-t border-slate-700/60 px-3 py-2 text-[11px] text-slate-500">
          {counts.alta > 0 && <span className="text-rose-400">{counts.alta} {counts.alta===1?'urgente':'urgentes'}</span>}
          {counts.alta > 0 && (counts.media > 0 || counts.baixa > 0) && ' · '}
          {counts.media > 0 && <span className="text-amber-400">{counts.media} para hoje</span>}
          {counts.media > 0 && counts.baixa > 0 && ' · '}
          {counts.baixa > 0 && <span>{counts.baixa} quando puder</span>}
        </footer>
      )}
    </section>
  );
}
