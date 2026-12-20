import { pieces } from './model';
import type { GameState } from '../game/types';
import { HOURS_PER_DAY, itemModel } from '../game/content';
import { dayOf } from '../game/selectors';
import { finishedAllocation } from './dock-model';
import { expeditionPallets, type ExpeditionZone } from './expedition-model';
import type { Frame } from './model';

export type ChartId = 'sales' | 'profit' | 'cash';
export interface ChartDay { day: number; values: (number | null)[] }
export interface ChartSpec {
  id: ChartId; title: string; unit: 'R$' | 'un.'; kind: 'lines' | 'bars';
  series: { label: string; color: string }[];
  days: ChartDay[]; note: string;
}
export interface QuantityCard {
  id: string; title: string; lines: string[]; caption: string; color: string;
  position: [number, number, number];
}
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
export const metricNumber = (value: number) => number.format(value);
export const metricValue = (value: number | null, unit: string) => value === null ? 'Sem registro' : unit === 'R$' ? `R$ ${metricNumber(value)}` : `${metricNumber(value)} ${unit}`;

/** Read-only projections. Financial days follow the ledger/DRE; sales days
 * follow DailySnapshot. Contracts dispatch at midnight BEFORE the engine closes
 * the preceding sales day. Do not infer quantities from rounded ledger text or
 * from today's price, and do not count a queued counter sale a second time. */
export function sceneCharts(state: GameState): ChartSpec[] {
  const today = dayOf(state.hour), first = Math.max(1, today - 6);
  const days = Array.from({ length: today - first + 1 }, (_, index) => first + index);
  const financial = new Map(days.map(day => [day, { revenue: 0, expenses: 0, incoming: 0, outgoing: 0 }]));
  for (const entry of state.ledger) {
    const total = financial.get(entry.day);
    if (!total) continue;
    const flow = entry.flow ?? 'ambos';
    if (flow !== 'resultado') {
      total.incoming += Math.max(0, entry.amount);
      total.outgoing += Math.max(0, -entry.amount);
    }
    // Same exclusions as the existing dre() selector, including initial capital.
    if (flow !== 'caixa' && entry.category !== 'investimento') {
      total.revenue += Math.max(0, entry.amount);
      total.expenses += Math.max(0, -entry.amount);
    }
  }
  const dispatched = new Map<number, number>();
  for (const shipment of state.shipments) if (shipment.kind === 'entrega' && shipment.departedAtHour <= state.hour) {
    const day = Math.max(1, Math.ceil(shipment.departedAtHour / HOURS_PER_DAY));
    dispatched.set(day, (dispatched.get(day) ?? 0) + shipment.qty);
  }
  // Shipments retain at least ten days; this seven-day view stays inside that
  // window, including shipments that have already reached the client.
  const history = new Map(state.history.map(snapshot => [snapshot.day, snapshot]));
  const knownDay = (day: number) => day === today || history.has(day);
  return [
    {
      id: 'sales', title: 'Vendas por dia', unit: 'un.', kind: 'lines',
      series: [{ label: 'Balcão', color: '#d77822' }, { label: 'Contratos', color: '#237dca' }],
      days: days.map(day => {
        const sold = day === today ? state.today.sold : history.get(day)?.sold;
        const contract = dispatched.get(day) ?? 0;
        return { day, values: sold === undefined || contract > sold + 1e-6 ? [null, null] : [Math.max(0, sold - contract), contract] };
      }),
      note: 'Balcão: unidades vendidas, inclusive as que aguardam expedição. Contratos: unidades despachadas. Dias conforme o fechamento do jogo; o despacho à meia-noite integra o dia encerrado.',
    },
    {
      id: 'profit', title: 'Lucro / prejuízo e gastos', unit: 'R$', kind: 'bars',
      series: [{ label: 'Lucro / prejuízo', color: '#168369' }, { label: 'Gastos', color: '#d77822' }],
      days: days.map(day => {
        const total = financial.get(day)!;
        return { day, values: knownDay(day) ? [total.revenue - total.expenses, total.expenses] : [null, null] };
      }),
      note: 'Resultado calculado com os mesmos lançamentos da DRE. Compra de estoque e outros movimentos somente de caixa ficam fora; material consumido entra como gasto. Valores negativos de resultado indicam prejuízo.',
    },
    {
      id: 'cash', title: 'Entradas e saídas', unit: 'R$', kind: 'bars',
      series: [{ label: 'Entradas', color: '#168369' }, { label: 'Saídas', color: '#d15c45' }],
      days: days.map(day => {
        const total = financial.get(day)!;
        return { day, values: knownDay(day) ? [total.incoming, total.outgoing] : [null, null] };
      }),
      note: 'Fluxo de caixa por dia do extrato, incluindo aportes e compras de materiais. Lançamentos somente de resultado não movimentam caixa. Contas a receber entram quando o pagamento é registrado.',
    },
  ];
}

export function quantityCards(state: GameState, frame: Frame): QuantityCard[] {
  const allocation = finishedAllocation(state);
  const contract = allocation.reduce((sum, lot) => sum + lot.contract, 0);
  const counter = allocation.reduce((sum, lot) => sum + lot.counter, 0);
  const pending = frame.pendingSales.reduce((sum, lot) => sum + Math.floor(lot.qty+1e-8), 0);
  const pallets=expeditionPallets(state,frame.pendingSales);
  const anchor=(zone:ExpeditionZone,fallback:[number,number,number]):[number,number,number]=>{
    const group=pallets.filter(p=>p.lot.zone===zone);if(!group.length)return fallback;
    return [(Math.min(...group.map(p=>p.point[0]))+Math.max(...group.map(p=>p.point[0])))/2,5.5+Math.max(...group.map(p=>p.level))*1.5,(Math.min(...group.map(p=>p.point[1]))+Math.max(...group.map(p=>p.point[1])))/2];
  };
  const byUnit = new Map<string, number>();
  for (const line of state.stock) {
    const unit = itemModel(line.itemId).unit;
    byUnit.set(unit, (byUnit.get(unit) ?? 0) + line.qty);
  }
  return [
    { id: 'materials', title: 'INSUMOS', lines: byUnit.size ? [...byUnit].map(([unit, qty]) => `${metricNumber(qty)} ${unit}`) : ['0 itens'], caption: 'no estoque', color: '#966517', position: [-18.5, 4.3, -6.5] },
    { id: 'contract', title: 'CONTRATOS', lines: [`${pieces(contract)} un.`], caption: 'reservadas', color: '#237dca', position: anchor('contrato',[18,4.2,-7]) },
    { id: 'counter', title: 'BALCÃO', lines: [`${pieces(counter)} un.`], caption: 'disponíveis', color: '#a56827', position: anchor('balcao',[5,4.2,-11]) },
    { id: 'pending', title: 'AGUARDO · DOCA 3', lines: [`${pieces(pending)} un.`], caption: 'aguardam saída', color: '#9864ae', position: anchor('aguardo',[21,4.8,3.3]) },
  ];
}
