import {attend,climateRisk} from './retention'
import type { Employee, GameState } from './types';
import { ensure, limit, profile, remember, seed, type Speech } from './attributes';
import { activity, onDuty, roles } from './movement';
import { isDayShift } from './selectors';
import { roleModel } from './content';

export function preparePeople(s: GameState) {
  for (const e of s.employees) {
    const l = ensure(e);
    l.pause =
      onDuty(s, e) &&
      (e.fatigue >= 95 || l.mental >= 96 || (!!l.resting && Math.max(e.fatigue, l.mental) > 76));
    l.resting = l.pause;
    if (l.pause) remember(e, s.hour, 'Pausa por exaustão');
  }
}
export function departure(s: GameState, e: Employee) {
  for (const peer of s.employees) {
    const l = peer.life,
      b = l?.relations[e.id];
    if (!l || !b) continue;
    if (b.affinity > 15) {
      peer.morale = limit(peer.morale - 3);
      remember(peer, s.hour, 'Sinto falta de ' + e.name.split(' ')[0] + '.');
    }
    delete l.relations[e.id];
  }
}
function bond(a: Employee, b: Employee) {
  return (ensure(a).relations[b.id] ??= {
    affinity: 0,
    trust: 40,
    respect: 40,
    rivalry: 0,
    familiarity: 0,
  });
}
function interact(a: Employee, b: Employee, hour: number, roll: number, climate:number): Speech[] {
  const x = ensure(a),
    y = ensure(b),
    pa = profile(a.name);
  const tension=seed(a.id+'|'+hour+'|'+b.id)%100
  const conflict = tension<(climate===2?34:climate*12) || x.stress > 50 || y.stress > 50 || bond(a, b).rivalry > 65;
  const mentor = a.role === b.role && a.skill > b.skill + 12;
  const lead = (a.role === 'supervisor'||a.role==='gestorRH') && a.skill >= 55;
  const kind =
    lead && conflict
      ? 'mediação'
      : conflict
        ? 'discussão'
        : a.morale < 55 || tension<(climate===2?60:climate*25)
          ? 'queixa'
          : mentor
            ? 'mentoria'
            : pa.trait === 'Competitivo'
              ? 'desafio'
              : ['ajuda', 'conversa', 'elogio', 'ideia', 'brincadeira'][roll % 5];
  const dialogue: Record<string, [string, string, Speech['gesture']]> = {
    mediação: ['Vamos dividir essa carga?', 'Assim dá pra terminar.', 'talk'],
    discussão: ['Poxa, sobrou tudo pra mim!', 'Também tô no limite.', 'argue'],
    queixa: ['Desse jeito fica difícil…', 'É, precisamos conversar.', 'think'],
    mentoria: ['Olha como eu faço.', 'Agora entendi!', 'point'],
    desafio: ['Vamos ver quem termina antes?', 'Combinado!', 'wave'],
    ajuda: ['Precisa de uma mão?', 'Valeu pela força!', 'wave'],
    conversa: ['Tudo certo por aí?', 'Tudo em ordem.', 'talk'],
    elogio: ['Mandou bem hoje!', 'Obrigado!', 'wave'],
    ideia: ['E se a gente mudar a sequência?', 'Boa, vamos testar.', 'point'],
    brincadeira: ['Já é sexta?', 'Nos seus sonhos…', 'talk'],
  };
  let [first, second, gesture] = dialogue[kind];
  if (first === x.lastText && kind === 'mentoria') {
    first = 'Tenta desse jeito.';
    second = 'Ah, ficou mais fácil!';
  } else if (first === x.lastText && kind === 'discussão') {
    first = 'De novo essa correria?';
    second = 'Também preciso de ajuda.';
  }
  const bad = kind === 'discussão',
    peace = kind === 'mediação';
  for (const [u, v] of [
    [a, b],
    [b, a],
  ]) {
    const z = bond(u, v),
      l = ensure(u);
    z.familiarity = limit(z.familiarity + 4);
    z.affinity = Math.max(-100, Math.min(100, z.affinity + (bad ? -9 : 3)));
    z.trust = limit(z.trust + (bad ? -5 : 2));
    z.respect = limit(z.respect + (bad ? -3 : mentor ? 5 : 1));
    z.rivalry = limit(z.rivalry + (bad ? 4 : kind === 'desafio' ? 6 : peace ? -20 : -2));
    l.stress = limit(l.stress + (bad ? 3 : peace ? -15 : -2));
    u.morale = limit(u.morale + (bad ? -0.8 : peace ? 1 : 0.2));
    remember(u, hour, kind + ' · ' + v.name);
  }
  if (kind === 'mentoria') {
    y.xp = Math.min(100, y.xp + 3 + bond(b, a).respect / 25);
    if (y.xp >= 100 && b.skill < profile(b.name).potential) {
      b.skill++;
      y.xp -= 100;
    }
  }
  if (kind === 'queixa') b.morale = limit(b.morale - bond(b, a).trust / 90);
  if (kind === 'ajuda') y.mental = limit(y.mental - 3);
  if (kind === 'ideia') x.xp = Math.min(100, x.xp + pa.creativity / 50);
  return [
    {
      speaker: a.id,
      other: b.id,
      text: first,
      gesture,
      symbol: bad ? '😤' : mentor ? '💡' : '💬',
      priority: bad ? 5 : 2,
    },
    {
      speaker: b.id,
      other: a.id,
      text: second,
      gesture: bad ? 'argue' : 'talk',
      symbol: bad ? '😠' : '💬',
      priority: bad ? 5 : 2,
      reply: true,
    },
  ];
}
export function finishPeople(s: GameState) {
  const m = s.movement!,
    tasks = activity(m),
    hour = s.hour,
    day = isDayShift(hour);
  const climate=climateRisk(s);
  const available: Employee[] = [],
    events: Speech[][] = [];
  const people = (s.people ??= {});
  for (const e of s.employees) {
    const l = ensure(e),
      p = profile(e.name),
      working = onDuty(s, e) || tasks.some((t) => t.employeeId === e.id);
    const work = tasks.filter((t) => t.employeeId === e.id),
      minutes = work.reduce((n, t) => n + t.minutes, 0)+(s.administration?.work.some(w=>w.employee===e.id&&w.hour===s.hour)?60:0);
    const cycle = (m.operation?.[e.id]??0)>0;
    const switches=Math.max(0,new Set(work.map(t=>t.job)).size+Number(cycle)-2);
    const busy =
      cycle ||
      minutes > 0 ||
      (e.role === 'pesquisador' && !!s.research) ||
      (e.role === 'manutencao' && s.equipment.some((q) => q.status === 'manutencao')) ||
      e.role === 'supervisor' ||
      (e.role === 'vendedor' && s.today.sold > 0);
    const pending = m.waiting.filter((t) => roles[t.job].includes(e.role) && t.since < hour);
    const rest = !working || l.pause;
    if (rest) e.fatigue = limit(e.fatigue - ((l.pause ? 10 : 1.2) * p.recovery) / 70);
    else e.fatigue = limit(e.fatigue + (day ? (busy ? 0 : -1) : (1.6 * 80) / p.resistance));
    l.mental = limit(
      l.mental +
        (rest
          ? l.pause
            ? -12
            : -2
          : busy
            ? 0.6 + switches*.95 + Math.min(1, pending.length * 0.25) + (day ? 0 : 1.5)
            : -0.5),
    );
    l.stress = limit(
      l.stress +
        (rest
          ? -1.6
          : Math.min(2, pending.length * 0.5) +
            (e.fatigue > 65 ? 1 : 0) +
            (e.morale < 40 ? 0.7 : 0) -
            0.35),
    );
    l.health = limit(l.health + (rest ? 0.15 : Math.max(e.fatigue, l.stress) > 85 ? -0.45 : 0));
    l.motivation = limit(
      e.morale * 0.7 +
        30 -
        0.25 * l.stress -
        0.1 * l.mental -
        (p.ambition > 90 && e.wage < roleModel(e.role).baseWage ? 8 : 0),
    );
    if (!working) continue;
    attend(e,hour);
    l.hours++;
    if (!day && !rest) {
      l.night++;
      if (l.night % 4 === 0) remember(e, hour, 'Jornada noturna prolongada');
    } else if (day && hour % 24 === 17) l.night = 0;
    const training = l.training > 0 && !rest && day;
    if (training) l.training--;
    if (!rest && (busy || training)) {
      l.practice++;
      for (const task of m.done.filter((t) => t.employeeId === e.id))
        l.experience[task.job] = (l.experience[task.job] ?? 0) + 1;
      l.xp += ((training ? 9 : 1) * (p.memory + p.intellect)) / 150;
      if (l.xp >= 100 && e.skill < p.potential) {
        e.skill = Math.min(p.potential, e.skill + 1);
        l.xp -= 100;
        remember(e, hour, 'Aprendi uma técnica nova.');
      }
      l.xp = Math.min(100, l.xp);
    }
    if (hour - l.lastSpeech < 2 && !l.pause) continue;
    const roll = seed(e.name + ':' + hour) % 100;
    function say(priority: number, symbol: string, gesture: Speech['gesture'], ...texts: string[]) {
      const choices = texts.filter((t) => t !== l.lastText);
      if (!choices.length && hour - l.lastSpeech < 6) return;
      events.push([
        { speaker: e.id, text: choices[roll % choices.length] ?? texts[0], priority, symbol, gesture },
      ]);
    }
    const memory = l.memory.find((m) => /^(Aprendi|Sinto|Fui|Recebi)/.test(m.text));
    if (l.pause) say(10, '💤', 'tired', 'Preciso parar um pouco.', 'Cheguei no meu limite.');
    else if (switches>=2 && Math.max(e.fatigue,l.mental)>45)
      say(9,'😓','tired','Preciso de apoio na bancada!', 'Não consigo cuidar de tudo sozinho.')
    else if (Math.max(e.fatigue, l.mental) > 65)
      say(9, '💤', 'tired', 'Preciso respirar um pouco…', 'Que turno puxado!');
    else if (day && !training && climate && roll<climate*30)
      available.push(e);
    else if (e.morale < 40)
      say(
        8,
        '😞',
        'think',
        e.wage < roleModel(e.role).baseWage ? 'Meu salário podia melhorar…' : 'Não tô feliz aqui.',
        'Será que fico por aqui?',
      );
    else if (l.stress > 65 || pending.length >= 3)
      say(7, '😤', 'argue', 'Preciso de ajuda!', 'Não dou conta sozinho.');
    else if (memory && hour - memory.hour < 16 && /^(Aprendi|Sinto|Fui|Recebi)/.test(memory.text))
      say(6, '💭', 'wave', memory.text);
    else if (e.station && s.equipment.some((q) => q.id === e.station && q.integrity < 35))
      say(6, '⚠️', 'point', 'Essa máquina precisa de revisão.');
    else if (pending.length && roll < 40)
      say(
        4,
        '⏳',
        'wait',
        pending[0].job === 'material' ? 'Falta abastecer a máquina.' : 'Tem pedido na fila.',
      );
    else if (!day && roll < 30)
      say(3, '🌙', 'think', l.night > 5 ? 'Mais uma noite por aqui…' : 'Vai ser uma noite longa.');
    else if (day && (!busy || (e.role === 'supervisor' && !minutes)) && !training) available.push(e);
    else if (roll < p.social / 14)
      say(
        1,
        '💭',
        'think',
        p.ambition > 90 ? 'Será que vem promoção?' : 'Peguei o ritmo!',
        'Tá rendendo hoje.',
      );
  }
  // One exchange per hour, only between available coworkers.
  const a = available.length ? available[hour % available.length] : undefined;
  const b =
    a &&
    available.find(
      (v) =>
        v !== a &&
        (climate>0 || v.role === a.role ||
          v.role === 'supervisor' || v.role==='gestorRH'||a.role==='gestorRH'||
          a.role === 'supervisor' ||
          (v.role === 'manutencao' && a.role === 'operador') ||
          (a.role === 'manutencao' && v.role === 'operador')),
    );
  const roll = seed(hour + 'social' + a?.name) % 100;
  const lines: Speech[] = [];
  for (const group of events.sort((a, b) => b[0].priority - a[0].priority))
    if (lines.length < 3) lines.push(...group);
  if (a && b && lines.length <= 1 && roll < profile(a.name).social * 0.7) {
    const [u, v] = b.role === 'supervisor' ||b.role==='gestorRH'|| (a.role === b.role && b.skill > a.skill) ? [b, a] : [a, b];
    lines.push(...interact(u, v, hour, roll, climate));
  } else if (a && lines.length < 3 && roll < 14)
    lines.push({
      speaker: a.id,
      text: 'Tem algo pra fazer?',
      symbol: '❓',
      priority: 1,
      gesture: 'wait',
    });
  for (const line of lines) {
    const l = ensure(s.employees.find((e) => e.id === line.speaker)!);
    l.lastSpeech = hour;
    l.lastText = line.text;
  }
  people.lines = lines;
}
