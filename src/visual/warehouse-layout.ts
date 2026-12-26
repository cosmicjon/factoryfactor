import { materialSlots } from '../game/warehouse';
import { point } from '../game/modular';
import type { GameState } from '../game/types';
import { warehousePoint } from './plant-layout';
export function materialBins(s: GameState) {
  return materialSlots(s).map((b, i) => ({ ...b, point: b.cell ? point(b.cell) : warehousePoint(i) }));
}
// Distribute the observed receipt across the slots that gained material this hour.
export function materialRoutes(before: GameState, after: GameState) {
  const old = materialBins(before),
    next = materialBins(after);
  const quantity = (b: (typeof old)[number], id: string) =>
    b?.contents.find((l) => l.itemId === id)?.qty ?? 0;
  const incoming = next.map((b, i) =>
    b.contents.map((l) => ({ ...l, qty: Math.max(0, l.qty - quantity(old[i], l.itemId)) })),
  );
  const picks = new Map<string, number>();
  return {
    source(id: string) {
      const changed = old.filter((b, i) => quantity(b, id) > quantity(next[i], id) + 1e-8);
      const choices = changed.length ? changed : old.filter((b) => quantity(b, id) > 0);
      const cursor = picks.get(id) ?? before.hour;
      picks.set(id, cursor + 1);
      return (choices[cursor % choices.length] ?? next.find((b) => quantity(b, id)) ?? old[0]).point;
    },
    receive(id: string, qty: number) {
      const routes: { to: [number, number]; qty: number }[] = [];
      incoming.forEach((lines, i) => {
        const line = lines.find((l) => l.itemId === id);
        if (!line || line.qty <= 1e-8 || qty <= 1e-8) return;
        const n = Math.min(qty, line.qty);
        routes.push({ to: next[i].point, qty: n });
        line.qty -= n;
        qty -= n;
      });
      if (qty > 1e-8 && routes.length) routes[routes.length - 1].qty += qty;
      else if (qty > 1e-8)
        routes.push({ to: (next.find((b) => quantity(b, id)) ?? next[0]).point, qty });
      return routes;
    },
  };
}
