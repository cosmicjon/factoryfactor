import {shortDate} from '../game/calendar'
import type { GameState, LedgerCategory } from '../game/types';
import { dayOf, formatMoney } from '../game/selectors';
import { totalDebt } from '../game/finance';

export const FINANCE_COLORS = { entrada: '#60c5a0', saida: '#e79277', resultado: '#adbad0', receber: '#8eafe5', alerta: '#f0bc5a' };
export type FinanceKind = keyof typeof FINANCE_COLORS;
export interface FinanceNotice { id: string; kind: FinanceKind; text: string; amount: number; priority: number }
export interface FinanceActivity {
  incoming: number;
  outgoing: number;
  nonCash: number;
  receivableAdded: number;
  entryIds: string[];
  notices: FinanceNotice[];
  reset: boolean;
}
const TITLES: Record<LedgerCategory, string> = {
  venda: 'Balcão', contrato: 'Contratos', insumo: 'Material', cmv: 'CMV', salario: 'Salários',
  manutencao: 'Manutenção', energia:'Conta de luz', agua:'Conta de água', frete: 'Frete', armazenagem: 'Armazenagem',taxas:'Taxas',sucata:'Sobras e descartes',
  investimento: 'Investimento', multa: 'Multa', marketing: 'Marketing', pesquisa: 'Pesquisa',
  aluguel: 'Aluguel', emprestimo: 'Financiamento', juros: 'Juros', aporte: 'Aporte',
  dividendo: 'Dividendos', recrutamento: 'Recrutamento', outros: 'Outros',
};
const money = (value: number) => formatMoney(Math.abs(value));
const isNewSession = (before: GameState, after: GameState) => after.hour < before.hour ||
  (before.persistenceEnabled && !after.persistenceEnabled) || (before.introSeen && !after.introSeen);

/** Observe actual new records, including purchases made while the clock is
 * paused. Never dispatch, post money, infer a receipt from a missing receivable,
 * or replay saved ledger history when opening the scene. */
export function observeFinance(before: GameState | null, after: GameState): FinanceActivity {
  const activity: FinanceActivity = { incoming: 0, outgoing: 0, nonCash: 0, receivableAdded: 0, entryIds: [], notices: [], reset: !before || isNewSession(before, after) };
  if (!before || activity.reset) return activity;
  const known = new Set(before.ledger.map(entry => entry.id));
  const groups = new Map<string, { amount: number; title: string; kind: FinanceKind; firstId: string; priority: number }>();
  for (const entry of after.ledger) {
    if (known.has(entry.id) || !Number.isFinite(entry.amount) || !entry.amount) continue;
    activity.entryIds.push(entry.id);
    const kind = entry.flow === 'resultado' ? 'resultado' : entry.amount > 0 ? 'entrada' : 'saida';
    if (kind === 'resultado') activity.nonCash += entry.amount;
    else if (kind === 'entrada') activity.incoming += entry.amount;
    else activity.outgoing -= entry.amount;
    const title = entry.description.startsWith('Custo de admissão') ? 'Admissão' : TITLES[entry.category];
    const key = `${kind}:${title}:${Math.sign(entry.amount)}`;
    const existing = groups.get(key);
    if (existing) existing.amount += entry.amount;
    else groups.set(key, { amount: entry.amount, title, kind, firstId: entry.id,
      priority: ['multa', 'emprestimo', 'juros', 'aporte', 'aluguel'].includes(entry.category) ? 3 : kind === 'resultado' ? 0 : 1 });
  }
  for (const group of groups.values()) activity.notices.push({
    id: `ledger:${group.firstId}`, kind: group.kind, amount: group.amount, priority: group.priority,
    text: group.kind === 'resultado' ? `${group.title} ${money(group.amount)} · sem caixa` : `${group.title} ${group.amount > 0 ? '+' : '−'}${money(group.amount)}`,
  });
  const knownReceivables = new Set(before.receivables.map(note => note.id));
  for (const note of after.receivables) if (!knownReceivables.has(note.id)) {
    activity.receivableAdded += note.amount;
    activity.notices.push({ id: `receivable:${note.id}`, kind: 'receber', amount: note.amount, priority: 4,
      text: `A receber ${money(note.amount)} · ${shortDate(note.dueDay)}` });
  }
  const today = dayOf(after.hour), yesterday = dayOf(before.hour);
  for (const loan of after.loans.filter(loan => loan.status !== 'quitado')) {
    const previous = before.loans.find(old => old.id === loan.id);
    if (loan.status === 'inadimplente' && previous?.status !== 'inadimplente') {
      activity.notices.push({ id: `late:${loan.id}:${loan.lateInstallments}`, kind: 'alerta', amount: loan.installment, priority: 6, text: `Parcela em atraso · ${money(loan.installment)}` });
    } else if (loan.status !== 'inadimplente' && loan.nextPaymentDay - today <= 1 &&
      (!previous || previous.nextPaymentDay !== loan.nextPaymentDay || yesterday !== today)) {
      activity.notices.push({ id: `due:${loan.id}:${loan.nextPaymentDay}:${today}`, kind: 'alerta', amount: loan.installment, priority: 4,
        text: `Parcela ${loan.nextPaymentDay <= today ? 'vence hoje' : 'amanhã'} · ${money(loan.installment)}` });
    }
  }
  if (after.cash < 0 && before.cash >= 0) activity.notices.push({ id: `cash:${after.hour}`, kind: 'alerta', amount: after.cash, priority: 7, text: `Caixa negativo · −${money(after.cash)}` });
  const knownDays = new Set(before.history.map(day => day.day));
  for (const day of after.history) if (!knownDays.has(day.day)) {
    activity.notices.push({ id: `close:${day.day}`, kind: 'resultado', amount: day.revenue - day.expenses, priority: 4,
      text: `${shortDate(day.day)} · resultado ${formatMoney(day.revenue - day.expenses)}` });
  }
  activity.notices.sort((a, b) => b.priority - a.priority || Math.abs(b.amount) - Math.abs(a.amount));
  return activity;
}

/** Always-current balances shown on the financial desk, without animated
 * fabricated transactions. Result-only entries are excluded from cash totals. */
export function financeSnapshot(state: GameState) {
  const today = dayOf(state.hour);
  const entries = state.ledger.filter(entry => entry.day === today && entry.flow !== 'resultado');
  const incoming = entries.filter(entry => entry.amount > 0).reduce((sum, entry) => sum + entry.amount, 0);
  const outgoing = -entries.filter(entry => entry.amount < 0).reduce((sum, entry) => sum + entry.amount, 0);
  const loans = state.loans.filter(loan => loan.status !== 'quitado');
  const overdue = loans.filter(loan => loan.status === 'inadimplente');
  const next = [...loans].sort((a, b) => a.nextPaymentDay - b.nextPaymentDay)[0];
  return {
    cash: state.cash, incoming, outgoing, entries: entries.length,
    receivable: state.receivables.reduce((sum, note) => sum + note.amount, 0),
    receivableCount: state.receivables.length, debt: totalDebt(state),
    deadline: overdue.length ? `${overdue.length} financiamento(s) em atraso` : next ? `Parcela ${money(next.installment)} · ${shortDate(next.nextPaymentDay)}` : '',
    overdue: overdue.length > 0,
  };
}
