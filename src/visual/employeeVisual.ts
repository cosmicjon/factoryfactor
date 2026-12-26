import { Vector3, type OrthographicCamera, type Group, type Mesh } from 'three';
import type { GameState } from '../game/types';
import type { Speech } from '../game/attributes';
import type { Notice } from './dispatch';
type Cue = Speech & { start: number; end: number };
export function cues(s: GameState, notices: Notice[]) {
  const result: Cue[] = [];
  const used = new Set<string>();
  for (const l of s.people?.lines ?? []) {
    const start = l.reply ? 0.5 : l.other ? 0.27 : 0.16;
    result.push({ ...l, start, end: start + (l.other ? 0.23 : 0.32) });
    used.add(l.speaker);
  }
  const words = {
    material: ['Preciso de material.', 'Vou abastecer!'],
    reserva: ['Separa esse pedido?', 'Pode deixar.'],
    venda: ['Venda no balcão!', 'Vou levar pra doca.'],
    recebimento: ['Chegou a compra!', 'Já vou descarregar.'],
  };
  for (const n of notices) {
    if (n.sender === n.recipient || used.has(n.sender) || used.has(n.recipient)) continue;
    const start = n.start + 0.78 * (n.end - n.start);
    const [call, reply] = words[n.kind];
    result.push(
      {
        speaker: n.sender,
        text: call,
        symbol: '📋',
        gesture: 'point',
        priority: 4,
        start,
        end: start + 0.19,
      },
      {
        speaker: n.recipient,
        text: reply,
        symbol: '👍',
        gesture: 'wave',
        priority: 4,
        start: start + 0.19,
        end: start + 0.38,
      },
    );
    used.add(n.sender);
    used.add(n.recipient);
  }
  return result.sort((a, b) => b.priority - a.priority);
}
export function gesture(group: Group, arms: Mesh[], g: Speech['gesture'] | undefined, t: number) {
  const wave = Math.sin(t * 44);
  group.rotation.x = g === 'tired' ? 0.16 + 0.04 * wave : 0;
  arms.forEach((arm, i) => {
    arm.rotation.z = 0;
    if (!g) return;
    if (g === 'tired') {
      arm.rotation.x = -0.55;
      arm.rotation.z = (i ? 1 : -1) * 0.65;
    }
    if (g === 'wave' && i === 1) {
      arm.rotation.x = -2.45;
      arm.rotation.z = wave * 0.45;
    }
    if (g === 'wait' || g === 'think') {
      arm.rotation.x = i ? -1.3 : 0;
      arm.rotation.z = i ? -0.65 : 0;
    }
    if (g === 'point' && i === 1) arm.rotation.x = -1.48;
    if (g === 'argue' || g === 'talk')
      arm.rotation.x = (g === 'argue' ? -1.2 : -0.65) + wave * (i ? 1 : -1) * 0.42;
  });
}
export class SpeechLayer {
  schedule: Cue[] = [];
  nodes: HTMLDivElement[] = [];
  reset(s: GameState, notices: Notice[]) {
    this.schedule = cues(s, notices);
  }
  dispose() {
    this.nodes.forEach((n) => n.remove());
    this.nodes = [];
  }
  draw(
    host: HTMLDivElement,
    camera: OrthographicCamera,
    s: GameState,
    actors: { index: number; group: Group }[],
    p: number,
  ) {
    const w = host.clientWidth,
      h = host.clientHeight;
    const taken: { x: number; y: number; width: number }[] = [];
    if (s.people?.mode !== 'off')
      for (const c of this.schedule) {
        if (p < c.start || p >= c.end || taken.length === 3) continue;
        const actor = actors.find((a) => s.employees[a.index]?.id === c.speaker);
        if (!actor) continue;
        const pos = actor.group.localToWorld(new Vector3(0, 2.7, 0)).project(camera);
        if (Math.abs(pos.x) > 1 || Math.abs(pos.y) > 1 || Math.abs(pos.z) > 1) continue;
        const compact = s.people?.mode === 'icons' || camera.zoom < 1.18;
        const text = compact ? c.symbol : (c.gesture === 'think' ? '💭 ' : '') + c.text;
        const width = compact ? 36 : Math.min(226, 28 + text.length * 7);
        const x = Math.max(width / 2 + 4, Math.min(w - width / 2 - 4, ((pos.x + 1) * w) / 2));
        let y = ((1 - pos.y) * h) / 2;
        const original = y;
        while (
          taken.some((q) => Math.abs(q.x - x) < (q.width + width) / 2 + 6 && Math.abs(q.y - y) < 51)
        )
          y -= 52;
        if (y < 48 || original - y > 65) continue;
        let node = this.nodes[taken.length];
        if (!node) {
          node = document.createElement('div');
          node.className = 'crew-bubble';
          host.appendChild(node);
          this.nodes.push(node);
        }
        node.hidden = false;
        if (node.textContent !== text) node.textContent = text;
        node.dataset.tone = c.priority >= 7 ? 'urgent' : compact ? 'icon' : 'plain';
        node.style.width = width + 'px';
        node.style.transform =
          'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%,-100%)';
        taken.push({ x, y, width });
      }
    for (let i = taken.length; i < this.nodes.length; i++) this.nodes[i].hidden = true;
  }
}
