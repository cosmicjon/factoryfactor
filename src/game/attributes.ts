import type { Employee, GameState, RoleId } from './types';
type Profile = [number, number, number, string];
// The recruitment pool has unique, fixed names. Legacy employees use the neutral profile.
const profiles: Record<string, Profile> = {
  'Marina Campos':[74,68,77,'Atenta'],
  'Raul Mendes':[80,84,73,'Organizado'],
  'Célia Tavares':[92,90,81,'Conciliadora'],
  'Elaine Ferraz': [72, 80, 55, 'Dedicada'],
  'Wesley Tavares': [85, 65, 48, 'Impaciente'],
  'Tainá Moraes': [68, 70, 75, 'Cautelosa'],
  'Jorge Nakamura': [62, 76, 81, 'Metódico'],
  'Renata Pacheco': [78, 88, 65, 'Disciplinada'],
  'Heitor Bandeira': [75, 85, 74, 'Proativo'],
  'Olívia Sampaio': [88, 72, 89, 'Perfeccionista'],
  'Caio Bertoldo': [82, 90, 92, 'Competitivo'],
  'Diego Ramalho': [82, 91, 48, 'Enérgico'],
  'Marta Siqueira': [70, 75, 78, 'Organizada'],
  'Nelson Iglesias': [65, 82, 85, 'Metódico'],
  'Yara Bonfim': [88, 76, 93, 'Estratégica'],
  'Fábio Queiroz': [78, 80, 65, 'Curioso'],
  'Sérgio Klein': [65, 83, 78, 'Prudente'],
  'Ivone Carvalho': [80, 68, 92, 'Analítica'],
  'Augusto Rebelo': [72, 88, 96, 'Resolutivo'],
  'Bruno Esteves': [85, 78, 65, 'Ambicioso'],
  'Carla Monteiro': [72, 82, 84, 'Disciplinada'],
  'Paulo Aragão': [68, 90, 88, 'Exigente'],
  'Helena Vasques': [78, 85, 98, 'Estrategista'],
  'Lucas Andrade': [88, 68, 62, 'Comunicativo'],
  'Gisele Portela': [82, 72, 78, 'Persuasiva'],
  'Otávio Bezerra': [75, 85, 88, 'Competitivo'],
  'Beatriz Lorenzo': [90, 78, 95, 'Ambiciosa'],
  'Karina Duarte': [75, 65, 86, 'Curiosa'],
  'Vitor Assunção': [68, 72, 93, 'Criativo'],
  'Amália Rocha': [60, 80, 99, 'Visionária'],
};
export const limit = (n: number) => Math.min(100, Math.max(0, n));
export function seed(key: string) {
  let n = 17;
  for (const c of key) n = (31 * n + c.charCodeAt(0)) >>> 0;
  return n;
}
export function profile(name: string) {
  const [agility, resistance, intellect, trait] = Object.prototype.hasOwnProperty.call(profiles, name)
    ? profiles[name]
    : [70, 70, 70, 'Versátil'];
  const n = seed(name),
    delta = (n % 11) - 5;
  const careful = /Prudente|Cautelosa|Perfeccionista|Metódico|Organizada|Disciplinada/.test(trait);
  return {
    agility,
    resistance,
    intellect,
    trait,
    coordination: limit(agility + delta),
    reflex: limit(agility - delta),
    strength: limit(resistance + delta),
    recovery: limit(resistance - delta),
    memory: limit(intellect + delta),
    creativity: limit(intellect - delta),
    precision: careful ? 95 : 65 + (n % 21),
    initiative: /Proativo|Resolutivo|Enérgico/.test(trait) ? 95 : 50 + (n % 30),
    social: /Comunicativo|Persuasiva/.test(trait) ? 95 : 40 + (n % 40),
    ambition: /Ambicios|Competitivo|Exigente/.test(trait) ? 95 : 45 + (n % 30),
    potential: Math.min(100, 72 + Math.floor(intellect / 5) + (n % 11)),
  };
}
export type Bond = {
  affinity: number;
  trust: number;
  respect: number;
  rivalry: number;
  familiarity: number;
};
export type Life = {
  mental: number;
  stress: number;
  health: number;
  motivation: number;
  hours: number;
  practice: number;
  xp: number;
  training: number;
  pause: boolean;
  lastSpeech: number;
  lastText?: string;
  relations: Record<string, Bond>;
  memory: { hour: number; text: string }[];
  skills: Partial<Record<RoleId, number>>;
  experience: Record<string, number>;
  night: number;
  resting?: boolean;
};
export function ensure(e: Employee): Life {
  return (e.life ??= {
    mental: e.fatigue * 0.4,
    stress: 0,
    health: 100,
    motivation: e.morale,
    hours: 0,
    practice: 0,
    xp: 0,
    training: 0,
    pause: false,
    lastSpeech: -99,
    relations: {},
    memory: [],
    skills: {},
    experience: {},
    night: 0,
  });
}
export function remember(e: Employee, hour: number, text: string) {
  const l = ensure(e);
  if (l.memory[0]?.text === text) return;
  l.memory.unshift({ hour, text });
  l.memory.length = Math.min(l.memory.length, 12);
}
export function pace(e: Employee, job: string) {
  const p = profile(e.name),
    l = e.life;
  if (p.trait === 'Versátil' && !l) return 1;
  return (
    1 +
    (70 - p.reflex) * 0.002 +
    (70 - p.strength) * 0.0006 +
    (p.precision > 90 ? 0.02 : 0) +
    (l?.mental ?? 0) * 0.001 +
    (70 - (l?.motivation ?? 70)) * 0.001 -
    Math.min(0.08, (l?.experience[job] ?? 0) / 2500)
  );
}
export function effective(e: Employee) {
  const penalty=(e.retention?.delay??0)*40;
  if (!e.life) return limit(e.skill-penalty);
  const p = profile(e.name),
    l = e.life;
  return limit(
    e.skill - penalty +
      (p.precision + p.coordination - 150) * 0.07 +
      (l.motivation - 70) * 0.08 -
      l.mental * 0.09 -
      l.stress * 0.04 -
      (100 - l.health) * 0.15,
  );
}
export type Speech = {
  speaker: string;
  other?: string;
  text: string;
  symbol: string;
  priority: number;
  gesture: 'tired' | 'wave' | 'point' | 'argue' | 'wait' | 'think' | 'talk';
  reply?: boolean;
};
export type People = {
  mode?: 'auto' | 'icons' | 'off';
  lines?: Speech[];
  assessed?: Record<string, number>;
};
export function assessment(s: GameState, e: Employee) {
  const p = profile(e.name),
    l = e.life;
  const supervisor = Math.max(
    0,
    ...s.employees.filter((x) => (x.role === 'supervisor'||x.role==='gestorRH') && !x.life?.pause && x.id !== e.id).map((x) => effective(x)),
  );
  const hours = l?.hours ?? 0;
  const error = ((seed(e.name) % 25) - 12) * (1 - supervisor / 100) * Math.max(0, 1 - hours / 160);
  return [e.skill, p.agility, p.resistance, p.intellect].map((n, i) =>
    hours < [0, 8, 25, 50][i] ? '?' : stars(n + error),
  );
}
export function stars(n: number) {
  const k = Math.max(1, Math.ceil(limit(n) / 20));
  return '★'.repeat(k) + '☆'.repeat(5 - k);
}
