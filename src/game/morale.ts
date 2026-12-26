// Satisfação da equipe.
//
// A fórmula antiga era uma linha só e tinha um erro escondido: usava o salário
// de operador (R$ 18/h) como referência para TODO MUNDO. Um pesquisador, cujo
// piso é R$ 30, começava com +19 de satisfação de graça, e um supervisor
// insatisfeito era matematicamente impossível. Trocar de cargo alterava a moral
// sem que ninguém tivesse mexido em nada.
//
// Aqui a satisfação de cada pessoa é montada por fatores nomeados, sempre
// comparando o salário dela com o piso DO CARGO DELA. A mesma lista de fatores
// alimenta o motor e a tela — o jogador vê o que está derrubando a equipe e o
// que fazer a respeito, em vez de uma barra que sobe e desce sozinha.
//
// Satisfação baixa não é só um número feio: gente insatisfeita produz menos, e
// quem passa dias seguidos no fundo do poço pede demissão e leva a experiência
// embora.

import { initiative as initiativeById, roleModel } from './content';
import { clamp, dayOf, roleCount, stockQty } from './selectors';
import type { Employee, GameState } from './types';

export interface MoraleFactor {
  label: string;
  /** Pontos somados (ou subtraídos) do alvo de satisfação. */
  points: number;
  /** O que fazer a respeito. */
  advice: string;
}

export interface MoraleReport {
  /** Para onde a satisfação desta pessoa está caminhando. */
  target: number;
  factors: MoraleFactor[];
}

/** Satisfação abaixo disso por dias seguidos leva ao pedido de demissão. */
export const QUIT_THRESHOLD = 28;

/** Dias seguidos no fundo do poço até a pessoa ir embora. */
export const QUIT_PATIENCE = 6;

/** Bônus de satisfação vindo das iniciativas de sustentabilidade implantadas. */
export function initiativeMoraleBonus(state: GameState): number {
  return state.activeInitiatives.reduce((sum, active) => {
    const model = initiativeById(active.initiativeId);
    if (!model) return sum;
    return sum + model.moraleBonus * (active.progress / 100);
  }, 0);
}

/**
 * Alvo de satisfação de uma pessoa, fator a fator.
 *
 * O ponto de partida é 58 — nem satisfeito, nem insatisfeito. Tudo o que vem
 * depois é consequência de decisão do jogador.
 */
export function moraleReport(state: GameState, employee: Employee): MoraleReport {
  const role = roleModel(employee.role);
  const factors: MoraleFactor[] = [];
  const r=employee.retention;
  if(r?.request) factors.push({label:'Solicitação pendente · '+r.reason,points:r.notice?-18:-8,advice:r.request});

  // 1) Salário, sempre comparado ao piso do cargo da pessoa.
  const wageRatio = role.baseWage > 0 ? employee.wage / role.baseWage : 1;
  const salario = clamp((wageRatio - 1) * 46, -22, 26);
  factors.push({
    label: 'Salário em relação ao piso do cargo',
    points: salario,
    advice:
      salario < 0
        ? `Está ganhando ${(100 - wageRatio * 100).toFixed(0)}% abaixo do piso de ${role.name}. Ajuste na ficha dela.`
        : `Ganha ${((wageRatio - 1) * 100).toFixed(0)}% acima do piso de ${role.name}.`,
  });

  // 2) Cansaço. Inclui a carga mental e o estresse persistente.
  const cansaco = -employee.fatigue * 0.36 - (employee.life?.mental??0)*0.08 - (employee.life?.stress??0)*0.1;
  if (cansaco < -1) {
    factors.push({
      label: 'Cansaço acumulado',
      points: cansaco,
      advice: 'Desligue o turno da noite da máquina dela ou contrate gente para revezar.',
    });
  }

  // 3) EPI: um kit por pessoa. Faltou, a fábrica inteira sente.
  const epiShortfall = state.employees.length - stockQty(state, 'epi');
  if (epiShortfall > 0) {
    factors.push({
      label: 'Falta de EPI',
      points: -14,
      advice: `Faltam ${Math.ceil(epiShortfall)} kit(s) de segurança. Peça EPI na estação Estoque.`,
    });
  }

  // 4) Supervisão: quem tem alguém coordenando trabalha melhor. Um supervisor
  //    dá conta de seis pessoas; acima disso a cobertura se dilui.
  const supervisors = roleCount(state, 'supervisor');
  if (supervisors > 0) {
    const covered = Math.min(state.employees.length, supervisors * 6);
    const share = state.employees.length > 0 ? covered / state.employees.length : 1;
    factors.push({
      label: 'Supervisão no chão de fábrica',
      points: 9 * share,
      advice:
        share < 0.99
          ? 'A equipe cresceu além do que a supervisão cobre. Um supervisor coordena até 6 pessoas.'
          : 'Equipe inteira coberta por supervisão.',
    });
  } else if (state.employees.length >= 3) {
    factors.push({
      label: 'Ninguém coordenando',
      points: -8,
      advice: 'A partir de três pessoas, a falta de um supervisor começa a pesar. Contrate um.',
    });
  }

  // 5) Iniciativas sociais e ambientais implantadas.
  const iniciativas = initiativeMoraleBonus(state);
  if (iniciativas > 0.5) {
    factors.push({
      label: 'Iniciativas de sustentabilidade',
      points: iniciativas,
      advice: 'Programas sociais implantados melhoram o clima da fábrica.',
    });
  }

  // 6) Tempo de casa: quem fica ganha vínculo.
  const tenure = Math.max(0, dayOf(state.hour) - employee.hiredDay);
  const vinculo = Math.min(7, (tenure / 30) * 7);
  if (vinculo > 0.5) {
    factors.push({
      label: 'Tempo de casa',
      points: vinculo,
      advice: `${tenure} dia(s) na fábrica. Vínculo cresce até 30 dias.`,
    });
  }

  // 7) Fábrica no vermelho: salário atrasado é o boato que corre mais rápido.
  if (state.cash < 0) {
    factors.push({
      label: 'Caixa negativo',
      points: -12,
      advice: 'A equipe sabe quando a fábrica está no vermelho. Recomponha o caixa.',
    });
  }

  // 8) Operador sem posto: ficar parado ganhando salário desmotiva.
  if (employee.role === 'operador' && !employee.station) {
    factors.push({
      label: 'Sem máquina para operar',
      points: -6,
      advice: 'Aloque esta pessoa em um equipamento na estação Produção.',
    });
  }

  const target = clamp(
    58 + factors.reduce((sum, f) => sum + f.points, 0),
    0,
    100,
  );
  return { target, factors };
}

/** Resumo do clima da fábrica, para o cartão da estação Equipe. */
export interface TeamClimate {
  average: number;
  /** Quem está abaixo do limiar de permanência. */
  atRisk: Employee[];
  /** Quem já está contando os dias para sair. */
  leaving: { employee: Employee; daysLeft: number }[];
  /** Os três fatores que mais derrubam a equipe hoje. */
  topIssues: MoraleFactor[];
}

export function teamClimate(state: GameState): TeamClimate {
  if (state.employees.length === 0) {
    return { average: 0, atRisk: [], leaving: [], topIssues: [] };
  }

  const average =
    state.employees.reduce((sum, e) => sum + e.morale, 0) / state.employees.length;

  const atRisk = state.employees.filter((e) => e.morale < QUIT_THRESHOLD + 12);
  const leaving = state.employees
    .filter((e) => e.retention?.notice || (e.lowMoraleDays ?? 0) > 0)
    .map((e) => ({ employee: e, daysLeft: Math.max(0, Math.min((e.retention?.notice??Infinity)-dayOf(state.hour), QUIT_PATIENCE - (e.lowMoraleDays ?? 0))) }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  // Junta os fatores negativos de todo mundo e mostra os que mais pesam.
  const totals = new Map<string, MoraleFactor>();
  for (const employee of state.employees) {
    for (const factor of moraleReport(state, employee).factors) {
      if (factor.points >= 0) continue;
      const found = totals.get(factor.label);
      if (found) found.points += factor.points;
      else totals.set(factor.label, { ...factor });
    }
  }
  const topIssues = [...totals.values()].sort((a, b) => a.points - b.points).slice(0, 3);

  return { average, atRisk, leaving, topIssues };
}
