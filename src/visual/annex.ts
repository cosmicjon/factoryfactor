import { plot, plots,lotOrigin } from '../game/modular';
import type { GameState } from '../game/types';
import type { Point } from './model';

// Find the actual bridge, including outer lots connected through another row.
export function approach(s: GameState | undefined, [x, z]: Point): Point[] {
  if (Math.abs(x) < 35) return [];
  const lots = s ? s.properties.flatMap((p) => plot(p.propertyId) ?? []) : plots;
  const first = lots.find((p) => Math.abs(x - p.x) <= 12 && Math.abs(z - p.z) <= 10);
  if (!first) return [];
  const queue = [[first]],
    seen = new Set([first]);
  for (const path of queue) {
    const here = path[path.length - 1];
    if (Math.abs(here.x) === lotOrigin) {
      const sign = Math.sign(here.x);
      const route: Point[] = [
        [24 * sign, 7],
        [24 * sign, Math.sign(here.z)*16],
        [55 * sign, Math.sign(here.z)*16],
        [55 * sign, here.z],
      ];
      for (const p of path.reverse()) route.push([p.x, p.z]);
      route.push([x, first.z]);
      return route;
    }
    for (const p of lots)
      if (!seen.has(p) && Math.abs(p.x - here.x) + Math.abs(p.z - here.z) <= 24) {
        seen.add(p);
        queue.push([...path, p]);
      }
  }
  return [];
}
