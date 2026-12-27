import {shiftDay,shiftOf,scheduled} from './schedule'
import type { GameState, Product } from './types';
import { inventory, point, capacityOf } from './modular';
import { itemModel } from './content';
import { schedule } from './movement';
import { openOrders } from './workforce';


export const modes = ['quantidade', 'ordens', 'minmax', 'turno'] as const;
export type Mode = (typeof modes)[number];
export type Bin = Record<string, number>;
export type Transfer = {
  item: string;
  qty: number;
  shelf: number;
  key: string;
  station?: string;
  worker: string;
  refill: boolean;
};
export type Kanban = {
  mode: Mode;
  quantity: number;
  min: number;
  max: number;
  bins: Bin[];
  shift?: number;
};
export const shelves = (s: GameState) => inventory(s).filter((c) => c.k === 'shelf');
export const capacity = capacityOf('shelf');
export const defaults = (): Kanban => ({ mode: 'quantidade', quantity: 40, min: 25, max: 95, bins: [] });
export function level(s: GameState) {
  const skill = Math.max(
    0,
    ...s.employees.filter((e) => e.role === 'supervisor' && !e.life?.pause).map((e) => e.skill),
  );
  return skill >= 75 ? 3 : skill >= 55 ? 2 : skill >= 35 ? 1 : 0;
}
export const current = (s: GameState): Mode => {
  const k = s.kanban?.mode ?? 'quantidade';
  return modes.includes(k) && modes.indexOf(k) <= level(s) && (k !== 'ordens' || openOrders(s).length)
    ? k
    : 'quantidade';
};
export function volume(b: Bin) {
  return Object.entries(b).reduce((sum, [id, q]) => sum + q * itemModel(id).volume, 0);
}
export const stored = (s: GameState, id: string) =>
  s.kanban?.bins.reduce((sum, b) => sum + (b[id] ?? 0), 0) ?? 0;
export const stockTotal = (s: GameState, id: string) => s.stock.find((l) => l.itemId === id)?.qty ?? 0;
// Bins partition the stock ledger. Removing a shelf releases its allocation.
export function reconcile(s: GameState) {
  const count = shelves(s).length;
  if (!count && !s.kanban) return;
  const k = (s.kanban ??= defaults());
  if (k.bins.length !== count) delete k.shift;
  k.bins = k.bins.slice(0, count);
  while (k.bins.length < count) k.bins.push({});
  const remaining: Bin = {};
  for (const bin of k.bins)
    for (const id of Object.keys(bin)) {
      remaining[id] ??= stockTotal(s, id);
      bin[id] = Math.min(remaining[id], bin[id]);
      remaining[id] -= bin[id];
      if (bin[id] < 1e-8) delete bin[id];
    }
}
export function configure(s: GameState, mode: Mode, quantity: number, min: number, max: number) {
  if (
    !shelves(s).length ||
    !modes.includes(mode) ||
    modes.indexOf(mode) > level(s) ||
    ![quantity, min, max].every(Number.isInteger) ||
    quantity < 1 ||
    quantity > 9999 ||
    min < 0 ||
    min >= max ||
    max > 100
  )
    return false;
  reconcile(s);
  if (s.kanban!.mode !== mode) delete s.kanban!.shift;
  Object.assign(s.kanban!, { mode, quantity, min, max });
  return true;
}
export function refill(
  s: GameState,
  products: Product[],
  demand: number[],
  rate: number[],
  saving: number,
) {
  reconcile(s);
  const k = s.kanban;
  if (!k?.bins.length) return;
  const mode = current(s),
    crew=s.employees.filter(e=>e.role==='operador'&&scheduled(e,s.hour)),
    shiftKey=crew.length?Math.max(...crew.map(e=>(shiftDay(e,s.hour)-1)*24+shiftOf(e).start)):s.hour,
    left=Math.max(1,...crew.map(e=>(shiftOf(e).end-s.hour%24+24)%24));
  if (mode === 'turno' && k.shift === shiftKey) return;
  const target: Bin = {},
    next: Bin = {};
  products.forEach((p, i) => {
    if (demand[i] <= 0) return;
    const units =
      mode === 'ordens'
        ? demand[i]
        : Math.min(demand[i], Math.ceil(rate[i] * left));
    for (const l of p.bom) {
      target[l.itemId] = (target[l.itemId] ?? 0) + units * l.qty * saving;
      next[l.itemId] = (next[l.itemId] ?? 0) + Math.min(demand[i], Math.ceil(rate[i])) * l.qty * saving;
    }
  });
  const ids = Object.keys(target);
  if (!ids.length) return;
  const room = capacity * k.bins.length;
  const required = volume(target);
  const scale = mode === 'minmax' ? (room * k.max) / 100 / required : Math.min(1, room / required);
  if (mode === 'minmax' && ids.every((id) => stored(s, id) > (target[id] * scale * k.min) / k.max))
    return;
  if (mode === 'quantidade' && ids.every((id) => stored(s, id) + 1e-8 >= Math.min(next[id], k.quantity)))
    return;
  if (mode === 'ordens' && ids.every((id) => stored(s, id) + 1e-8 >= next[id])) return;
  const needs: Bin = {};
  for (const id of ids) {
    const total = stockTotal(s, id);
    const goal = mode === 'quantidade' ? k.quantity : target[id] * scale;
    needs[id] = Math.max(0, Math.min(total, goal) - stored(s, id));
  }
  const free = Math.max(0, room - k.bins.reduce((v, b) => v + volume(b), 0));
  const factor = Math.min(1, free / Math.max(1e-8, volume(needs)));
  for (const id of ids) needs[id] *= factor;
  // Each actual trip consumes the assigned employee's minutes.
  const order = [...k.bins.entries()].sort((a, b) => volume(a[1]) - volume(b[1]));
  let remaining = order.reduce((n, [, b]) => n + volume(b), 0) + volume(needs);
  for (const [index, [i, bin]] of order.entries()) {
    let space = Math.min(capacity, remaining / (order.length - index)) - volume(bin);
    remaining -= volume(bin) + Math.max(0, space);
    const portions: Bin = {};
    for (const id of ids) {
      const unit = itemModel(id).volume;
      const qty = Math.min(needs[id], space / unit);
      if (qty <= 1e-6) continue;
      portions[id] = qty;
      space -= qty * unit;
    }
    const qty = volume(portions);
    if (qty < 1e-6) continue;
    const key = 'kanban-' + i;
    if (
      !schedule(s, [
        { job: 'material', key, label: 'Reposição Kanban', qty, unit: 'pt', kanban: 'refill' },
      ])
    )
      break;
    const done = s.movement!.done;
    const worker = done[done.length - 1].employeeId;
    for (const [item, amount] of Object.entries(portions)) {
      bin[item] = (bin[item] ?? 0) + amount;
      needs[item] -= amount;
      (s.movement!.transfers ??= []).push({ item, qty: amount, shelf: i, key, worker, refill: true });
    }
    if (mode === 'turno') k.shift = shiftKey;
  }
}
export function withdraw(s: GameState, item: string, perUnit: number, key: string, firstMove: number) {
  if (!s.kanban?.bins.length || !s.movement) return;
  for (const t of s.movement.done.slice(firstMove)) {
    if (t.job !== 'material' || t.key !== key) continue;
    let qty = t.qty * perUnit;
    const take = (shelf: number, amount: number) => {
      if (amount <= 1e-8) return;
      (s.movement!.transfers ??= []).push({
        item,
        qty: amount,
        shelf,
        key,
        station: t.stationId,
        worker: t.employeeId,
        refill: false,
      });
      qty -= amount;
    };
    s.kanban.bins.forEach((b, i) => {
      const q = Math.min(qty, b[item] ?? 0);
      if (q > 0) {
        b[item] -= q;
        take(i, q);
      }
    });
    take(-1, qty);
  }
}
export function access(s: GameState, index: number): [number, number] {
  const c = shelves(s)[index],
    [x, z] = point(c);
  return [x + 1.4 * Math.sin((c.r * Math.PI) / 2), z + 1.4 * Math.cos((c.r * Math.PI) / 2)];
}
