import type { GameState } from './types';
import { inventory, capacityOf, home, plot, type Cell } from './modular';
import { itemModel } from './content';
import { propertyModel } from './properties';
import { allocateFinishedLots } from './finished-goods';
import { staged } from './movement';

export function fixedSpace(s: GameState) {
  return s.properties.reduce(
    (sum, p) => sum + Math.max(0, propertyModel(p.propertyId).capacity - 300),
    0,
  );
}
export const fixedCount = (s: GameState) => Math.ceil(fixedSpace(s) / 150);
const bonus = (s: GameState) => (s.employees.some((e) => e.role === 'almoxarife') ? 1.15 : 1);
const component = (id: string) => itemModel(id).category === 'componente' || id === 'lubrificante';
function materials(s: GameState, n: number) {
  return s.stock.map(({ itemId, qty }) => {
    const picked = Math.min(
      qty,
      s.kanban?.bins.slice(0, n).reduce((v, b) => v + (b[itemId] ?? 0), 0) ?? 0,
    );
    return { itemId, qty: qty - picked, picked, volume: itemModel(itemId).volume };
  });
}
export function storageAreas(s: GameState, extra?: string, qty = 0, includePending = true) {
  const cells = inventory(s);
  const count = (k: Cell['k']) => cells.filter((c) => c.k === k).length;
  const cabinets = count('locker') * capacityOf('locker');
  const outputs =
    count('rack') * 150 +
    300 * s.properties.filter((p) => p.propertyId !== home && !plot(p.propertyId)).length +
    (s.storageExpansion ?? 0);
  let raw = 0,
    parts = 0,
    picking = 0;
  for (const line of materials(s, count('shelf'))) {
    picking += line.picked * line.volume;
    if (component(line.itemId)) parts += line.qty * line.volume;
    else raw += line.qty * line.volume;
  }
  const central = raw + Math.max(0, parts - cabinets);
  const stored = Math.min(parts, cabinets);
  let incoming = 0;
  function reserve(symbol: string, amount: number) {
    if (symbol.startsWith('bem:')) {
      incoming += amount * 0.8;
      return;
    }
    const id = symbol.replace(/^item:/, '');
    const size = itemModel(id).volume * amount;
    if (component(id)) parts += size;
    else raw += size;
  }
  if (includePending) {
    for (const sh of s.shipments)
      if (sh.kind === 'recebimento' && sh.status === 'em_transito') reserve(sh.itemId, sh.qty);
    // Sell orders also leave the ledger until filled or returned.
    for (const e of s.escrow?.entries ?? []) reserve(e.symbol, e.qty);
  }
  if (extra) reserve(extra, qty);
  const ready = Object.keys(s.movement?.staged ?? {}).filter((id) => staged(s, id));
  const dispatch = ready.length
    ? allocateFinishedLots(s).reduce(
        (n, l) => n + (l.contractId && ready.includes(l.contractId) ? l.qty : 0),
        0,
      )
    : 0;
  const finished = Object.values(s.finishedGoods).reduce((n, q) => n + q, 0);
  function zone(name: string, used: number, capacity: number, reserved = 0) {
    const free = capacity - used - reserved;
    return { name, used, capacity, reserved, free, load: (used + reserved) / Math.max(1, capacity) };
  }
  const warehouse = zone(
    'Almoxarifado',
    central,
    (fixedSpace(s) + count('warehouse') * 150) * bonus(s),
    raw + Math.max(0, parts - cabinets) - central,
  );
  const production = zone(
    'Produtos acabados',
    Math.max(0, finished - dispatch) * 0.8,
    outputs * bonus(s),
    incoming,
  );
  const locker = zone('Armários', stored, cabinets, Math.min(parts, cabinets) - stored);
  const kanban = zone('Kanban', picking, count('shelf') * capacityOf('shelf'));
  const zones = [warehouse, production, locker, kanban];
  return {
    warehouse,
    production,
    locker,
    kanban,
    zones,
    dispatch,
    capacity: zones.reduce((v, z) => v + z.capacity, 0),
    used: zones.reduce((v, z) => v + z.used, 0),
  };
}
export function storageProblem(s: GameState, next: GameState) {
  const prev = storageAreas(s);
  return storageAreas(next).zones.find((z, i) => z.free < Math.min(0, prev.zones[i].free) - 1e-8)?.name;
}
export function fits(s: GameState, id: string, qty: number, pending = true) {
  const key = id.startsWith('bem:') ? 'production' : 'warehouse';
  const after = storageAreas(s, id, qty, pending)[key];
  return after.free >= -1e-8 || after.free >= storageAreas(s, undefined, 0, pending)[key].free - 1e-8;
}
type Slot = {
  tools: GameState['tools'];
  cell?: Cell;
  capacity: number;
  used: number;
  contents: { itemId: string; qty: number }[];
};
export function materialSlots(s: GameState) {
  const cells = inventory(s);
  const fixed = fixedSpace(s);
  const slot = (capacity: number, cell?: Cell): Slot => ({
    capacity,
    cell,
    used: 0,
    contents: [],
    tools: [],
  });
  const racks = Array.from({ length: fixedCount(s) }, (_, i) =>
    slot(Math.min(150, fixed - i * 150) * bonus(s)),
  );
  for (const c of cells) if (c.k === 'warehouse') racks.push(slot(150 * bonus(s), c));
  const lockers = cells.filter((c) => c.k === 'locker').map((c) => slot(60, c));
  // Loose tools use dedicated drawers, separate from the material shelves.
  if (lockers.length)
    s.tools.filter((t) => !t.installedOn).forEach((t, i) => lockers[i % lockers.length].tools.push(t));
  // Use all installed storage, including annexes, before allowing overflow.
  const lines = materials(s, cells.filter((c) => c.k === 'shelf').length);
  const size = (line: (typeof lines)[number]) => line.qty * line.volume;
  const raw = lines.reduce((v, l) => v + size(l), 0);
  const inLockers = Math.min(
    lockers.length * 60,
    lines.filter((l) => component(l.itemId)).reduce((v, l) => v + size(l), 0),
  );
  const ratio = Math.min(
    1,
    (raw - inLockers) /
      Math.max(
        1,
        racks.reduce((v, b) => v + b.capacity, 0),
      ),
  );
  for (const [i, line] of lines.entries()) {
    let left = line.qty;
    function fill(b: Slot, overflow = false) {
      if (left <= 1e-8) return;
      const target = b.capacity * (b.cell?.k === 'locker' ? 1 : ratio);
      const qty = overflow ? left : Math.min(left, (target - b.used) / line.volume);
      if (qty <= 1e-8) return;
      const previous = b.contents.find((l) => l.itemId === line.itemId);
      if (previous) previous.qty += qty;
      else b.contents.push({ itemId: line.itemId, qty });
      b.used += qty * line.volume;
      left -= qty;
    }
    if (component(line.itemId)) for (const b of lockers) fill(b);
    if (racks[i]) fill(racks[i]);
    for (const b of racks) fill(b);
    if (racks.length) fill(racks[racks.length - 1], true);
  }
  return [...racks, ...lockers];
}
