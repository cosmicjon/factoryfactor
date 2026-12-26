import type { GameState, Employee } from './types';
import { effective } from './attributes';
import { initiative } from './content';
import { delegateFor, delegationArea } from './delegation';
import { activity, onDuty } from './movement';
import { dayOf } from './selectors';
export const desks = ['rh', 'marketing', 'sustentabilidade', 'pesquisa'] as const;
export type Desk = (typeof desks)[number];
type Work = {
  area: Desk;
  title: string;
  employee: string;
  name: string;
  hour: number;
  day: number;
  done: boolean;
  report: string;
};
export type Administration = { work: Work[]; reach?: { day: number; boost: number } };
export function requirement(s: GameState, id: Desk) {
  if (id === 'pesquisa' && !s.laboratories) return 'Monte um laboratório';
  if (id === 'pesquisa' && !s.research) return 'Selecione um projeto';
  if (id === 'marketing' && !s.activeCampaigns.length && !s.marketingBudget)
    return 'Defina a verba ou inicie uma campanha';
  if (
    id === 'sustentabilidade' &&
    !s.activeInitiatives.some((a) => a.progress < 100 && initiative(a.initiativeId))
  )
    return 'Inicie uma ação ambiental';
  return '';
}
export function administer(
  s: GameState,
  hire: (e: Employee) => void,
  notify: (message: string) => void,
) {
  if (!s.movement || !desks.some((id) => s.delegation?.[id])) return;
  const day = dayOf(s.hour);
  const admin = (s.administration ??= { work: [] } as Administration);
  const busy = new Set(activity(s.movement).map((t) => t.employeeId));
  for (const id of desks) {
    if (!s.delegation[id] || requirement(s, id)) continue;
    const lead = delegateFor(s, id);
    const e =
      lead && !busy.has(lead.id) && !lead.life?.training
        ? lead
        : s.employees
            .filter(
              (p) =>
                p.role === delegationArea(id).role &&
                !p.life?.training &&
                !p.life?.pause &&
                !busy.has(p.id) &&
                onDuty(s, p),
            )
            .sort((a, b) => effective(b) - effective(a))[0];
    if (!e || !onDuty(s, e) || busy.has(e.id) || e.life?.training || e.life?.pause) continue;
    const last = admin.work.find((w) => w.area === id && w.day === day);
    if (last?.done || last?.hour === s.hour) continue;
    const skill = effective(e);
    const hours = skill >= 70 ? 1 : skill >= 45 ? 2 : 3;
    const spent =
      admin.work.filter((w) => w.area === id && w.day === day && w.employee === e.id).length + 1;
    const done = spent >= hours;
    const title = delegationArea(id).name;
    const record = {
      area: id,
      employee: e.id,
      name: e.name,
      day,
      hour: s.hour,
      title,
      done,
      report: 'Em andamento',
    };
    admin.work.unshift(record);
    admin.work.length = Math.min(admin.work.length, 64);
    busy.add(e.id);
    if (!done) continue;
    const precise = skill >= 70;
    let report = '';
    if (id === 'rh') {
      const previous = s.employees.length;
      const wages = s.employees.map((p) => p.wage);
      hire(e);
      const hires = s.employees.length - previous;
      const raises = wages.filter((w, i) => s.employees[i].wage > w).length;
      const risk = s.employees.filter((p) => p.morale < 45 || p.fatigue >= 70);
      report =
        hires || raises
          ? ['Admissões · ' + hires, 'Reajustes · ' + raises].join(' · ')
          : 'Quadro revisado sem alterações';
      if (risk.length)
        report += precise
          ? ' · Acompanhar ' + risk.map((p) => p.name).join(', ')
          : ' · Equipe requer atenção';
    } else if (id === 'marketing') {
      const boost =
        (0.03 + skill * 0.0012) * Math.min(1, s.activeCampaigns.length + s.marketingBudget / 3000);
      admin.reach = { day, boost };
      report = precise
        ? 'Divulgação ajustada · +' +
          (boost * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) +
          '% na demanda local até o fim do dia'
        : 'Divulgação ajustada para hoje';
    } else if (id === 'pesquisa') {
      const points = 1 + Math.floor(skill / 35);
      s.researchPoints += points;
      report = precise
        ? 'Ensaio concluído · +' + points + ' pontos de pesquisa'
        : 'Ensaio concluído no laboratório';
    } else {
      const a = s.activeInitiatives.find((a) => a.progress < 100 && initiative(a.initiativeId))!;
      const model = initiative(a.initiativeId)!;
      a.progress = Math.min(100, a.progress + ((0.1 + 0.004 * skill) * 100) / model.implementationDays);
      report =
        model.name +
        (a.progress === 100
          ? ' · implantação concluída'
          : precise
            ? ' · ' + Math.floor(a.progress) + '% implantado'
            : ' · implantação avançou');
    }
    record.report = report;
    if (skill >= 45 || id === 'rh') notify(e.name + ' · ' + title + ' · ' + report);
  }
}
