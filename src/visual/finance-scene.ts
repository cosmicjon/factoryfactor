import {animationRate} from '../game/content';
import * as THREE from 'three';
import type { GameState } from '../game/types';
import { formatMoney } from '../game/selectors';
import { FINANCE_COLORS, financeSnapshot, observeFinance, type FinanceActivity } from './finance-model';

interface Drawing {
  box: (group: THREE.Object3D, x: number, y: number, z: number, width: number, height: number, depth: number, color: string) => THREE.Mesh;
  cylinder: (group: THREE.Object3D, x: number, y: number, z: number, radius: number, height: number, color: string) => THREE.Mesh;
  label: (group: THREE.Object3D, text: string, x: number, y: number, z: number, color?: string, background?: string, size?: number) => THREE.Sprite;
  clear: (group: THREE.Group) => void;
}
type Packet = { group: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; delay: number };
const DESK = new THREE.Vector3(-3, 1.15, 10.8);

/** A ledger-driven desk: receipts, banknotes and due-date signs, with no added
 * employee, random transaction, timer dispatch or modification of game state. */
export class FinanceScene {
  root = new THREE.Group(); balances = new THREE.Group(); activity = new THREE.Group();
  packets: Packet[] = []; notices: THREE.Sprite[] = []; lamp: THREE.Mesh | null = null;
  age = 6; snapshotKey = '';
  constructor(private draw: Drawing) { this.root.add(this.balances, this.activity); }

  update(before: GameState | null, state: GameState) {
    const event = observeFinance(before, state), snapshot = financeSnapshot(state);
    if (event.reset) { this.draw.clear(this.activity); this.packets = []; this.notices = []; this.lamp = null; this.age = 6; }
    const key = JSON.stringify(snapshot);
    if (key !== this.snapshotKey) {
      this.snapshotKey = key; this.draw.clear(this.balances);
      const { box, cylinder, label } = this.draw, g = this.balances;
      // Keep documents at the desk; the free floor now carries the daily charts.
      // Receivables are blue invoices. Their stack is an aggregate, not cash.
      box(g, -1.5, .72, 10.5, 1.1, .12, 1.1, '#476a83');
      for (let i = 0; i < Math.min(8, snapshot.receivableCount); i++) box(g, -1.5, .81 + i * .055, 10.5, .85, .035, .9, '#c4d8ed');
      const cash = label(g, `Caixa ${formatMoney(snapshot.cash)}`, -3, 3.15, 11.1, snapshot.cash < 0 ? '#ffe1d5' : '#e0fbec', snapshot.cash < 0 ? '#783f36' : '#285847', 7);
      cash.userData.detail = false; cash.userData.financeBalance = true;
      label(g, `Entradas hoje +${formatMoney(snapshot.incoming)}`, -5.1, 2.5, 9, '#224b3c', '#d0ecdd', 7);
      label(g, `Saídas hoje −${formatMoney(snapshot.outgoing)}`, -.6, 2.5, 9, '#693b2f', '#f1d4c7', 7);
      if (snapshot.receivableCount) label(g, `A receber ${formatMoney(snapshot.receivable)}`, .1, 2.7, 11, '#244d76', '#d5e4f5', 7);
      if (snapshot.debt > 0) label(g, `Dívida ${formatMoney(snapshot.debt)}`, -6.3, 1.5, 11.2, '#483f30', '#ecdfc9', 7);
      if (snapshot.deadline) {
        const due = label(g, snapshot.deadline, -.4, 1.55, 11.5, snapshot.overdue ? '#fff0de' : '#574a31', snapshot.overdue ? '#8c5130' : '#eedebc', 7);
        due.userData.detail = !snapshot.overdue;
      }
      // The terminal lamp shows whether the available balance is negative.
      cylinder(g, -2.7, 1.04, 10.4, .1, .12, snapshot.cash < 0 ? '#e5826b' : '#74bea0');
    }
    if (event.notices.length || event.entryIds.length) this.start(event);
  }

  private start(event: FinanceActivity) {
    this.draw.clear(this.activity); this.packets = []; this.notices = []; this.age = 0;
    const { box, cylinder, label } = this.draw;
    const lampColor=event.incoming||event.outgoing?(event.outgoing>event.incoming?FINANCE_COLORS.saida:FINANCE_COLORS.entrada):FINANCE_COLORS[event.notices[0]?.kind??'resultado'];
    this.lamp = box(this.activity, -3, 1.02, 10.3, 1.05, .045, .5, lampColor);
    const packet = (color: string, from: THREE.Vector3, to: THREE.Vector3, amount: number, coins: boolean, delay: number) => {
      const group = new THREE.Group();
      if (coins) {
        box(group, 0, .07, 0, .65, .09, .42, color);
        for (let i = 0; i < Math.min(5, 1 + Math.floor(Math.log10(1 + Math.abs(amount)))); i++) cylinder(group, .1, .15 + i * .075, 0, .14, .065, '#e9bd5c');
      } else {
        box(group, 0, .045, 0, .68, .04, .92, color);
        for (let i = 0; i < 3; i++) box(group, 0, .07, -.2 + i * .17, .42, .012, .045, '#eff4f2');
      }
      group.position.copy(from); this.activity.add(group); this.packets.push({ group, from, to, delay });
    };
    if (event.incoming > 0) packet(FINANCE_COLORS.entrada, new THREE.Vector3(-7, .85, 12), DESK.clone(), event.incoming, true, 0);
    if (event.outgoing > 0) packet(FINANCE_COLORS.saida, DESK.clone(), new THREE.Vector3(1, .85, 12), event.outgoing, true, .45);
    if (event.receivableAdded > 0) packet(FINANCE_COLORS.receber, new THREE.Vector3(1, 1, 10), new THREE.Vector3(-1.5, .9, 10.5), event.receivableAdded, false, .2);
    if (event.nonCash !== 0) packet(FINANCE_COLORS.resultado, new THREE.Vector3(-3, 1.1, 9.9), new THREE.Vector3(-4.5, .9, 10.3), event.nonCash, false, .6);
    // Three brief messages per batch prioritize deadlines and exceptional costs.
    // All money still appears in the signed daily totals and original statement.
    const messages = event.notices.slice(0, 3);
    messages.forEach((notice, index) => {
      const tag = label(this.activity, notice.text, -3, 4.4, 11.2, '#182e3a', FINANCE_COLORS[notice.kind], 9);
      tag.userData.detail = false; tag.userData.financeNotice = true; tag.userData.active = index === 0;
      tag.visible = index === 0; this.notices.push(tag);
    });
  }

  animate(dt: number, paused: boolean, speed: number, hidden: boolean) {
    if (!paused && !hidden) this.age = Math.min(6, this.age + dt * animationRate(speed));
    for (const packet of this.packets) {
      const p = Math.max(0, Math.min(1, (this.age - packet.delay) / 3.4));
      packet.group.visible = this.age < 4.5;
      packet.group.position.copy(packet.from).lerp(packet.to, p);
      packet.group.position.y += Math.sin(p * Math.PI) * .95;
      packet.group.rotation.y = Math.sin(p * Math.PI) * .35;
    }
    if (this.lamp) { this.lamp.visible = this.age < 6; this.lamp.scale.y = .045 * (1 + Math.sin(this.age * 4) * .25); }
    const active = this.age < 6 ? Math.min(this.notices.length - 1, Math.floor(this.age / (6 / this.notices.length))) : -1;
    this.notices.forEach((notice, index) => { notice.userData.active = index === active; if (index !== active) notice.visible = false; });
  }

  dispose() { this.draw.clear(this.balances); this.draw.clear(this.activity); this.root.clear(); }
}
