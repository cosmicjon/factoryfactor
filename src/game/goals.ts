import {shortDate} from './calendar'
// Metas de curto prazo. O roteiro de abertura ensina os controles; as metas
// dizem para onde ir depois que ele acaba — que era exatamente o que faltava.
//
// Nenhuma meta dá prêmio em dinheiro: elas apontam o próximo gargalo real da
// fábrica e ficam marcadas como cumpridas quando o jogador chega lá.

import { CLIENTS, availableClients } from './clients';
import { PRODUCTS } from './content';
import { CONTRACT_KINDS, availableKinds } from './contracts';
import { DELEGATION_AREAS, isDelegated } from './delegation';
import { CREDIT_UNLOCK_DAY, EQUITY_UNLOCK_DAY } from './finance';
import { reputationTier } from './reputation';
import { dailyOutputEstimate, dayOf, dre, finishedTotal, plantQuality } from './selectors';
import type { GameState } from './types';

export interface GoalView {
  id: string;
  title: string;
  why: string;
  current: number;
  target: number;
  display: string;
  done: boolean;
}

function pct(current: number, target: number): number {
  if (target <= 0) return 1;
  return Math.max(0, Math.min(1, current / target));
}

/**
 * "x de y" sem deixar o numerador passar do alvo.
 *
 * Um contador em "3280 de 400 peças" parece defeito: a parte já cumprida vira
 * ruído e esconde a condição que de fato trava a meta.
 */
function contagem(atual: number, alvo: number, sufixo: string): string {
  return `${Math.floor(Math.min(atual, alvo))} de ${alvo} ${sufixo}`;
}

/** Uma das exigências de uma meta que cobra mais de uma coisa ao mesmo tempo. */
interface Condicao {
  atual: number;
  alvo: number;
  pendente: string;
  cumprida: string;
}

/**
 * Junta as condições numa linha e aponta a barra para a MAIS ATRASADA — é ela
 * que decide quando a meta cai. Antes a barra seguia só a primeira condição e
 * chegava a 100% com a meta ainda pendente.
 */
function combinar(condicoes: Condicao[]): Pick<GoalView, 'current' | 'target' | 'display'> {
  const display = condicoes
    .map((c) => (c.atual >= c.alvo ? c.cumprida : c.pendente))
    .join(' · ');
  const pior = condicoes.reduce((a, b) => (pct(a.atual, a.alvo) <= pct(b.atual, b.alvo) ? a : b));
  return { display, current: pior.atual, target: pior.alvo };
}

/** As metas são avaliadas do estado atual — não há progresso guardado à parte. */
export function goals(state: GameState): GoalView[] {
  const week = dre(state, 7);
  const perDay = dailyOutputEstimate(state);
  const quality = plantQuality(state);
  const gabinete = state.products.find((p) => p.id === 'gab-200') ?? PRODUCTS[1];
  const redutor = state.products.find((p) => p.id === 'red-300') ?? PRODUCTS[2];

  const delegadas = DELEGATION_AREAS.filter((a) => isDelegated(state, a.id)).length;
  const liberados = availableKinds(state).map((k) => k.kind);
  const proximoTipo = CONTRACT_KINDS.find((k) => !liberados.includes(k.kind));

  const list: GoalView[] = [
    {
      id: 'primeira-entrega',
      title: 'Entregue um contrato inteiro',
      why: 'Cliente fixo é receita com data marcada — e reputação, que abre contratos melhores.',
      current: state.contractsCompleted,
      target: 1,
      display: contagem(state.contractsCompleted, 1, 'contrato'),
      done: state.contractsCompleted >= 1,
    },
    {
      id: 'semana-no-azul',
      title: 'Feche a semana no azul',
      why: 'O resultado de 7 dias precisa ficar positivo: é o sinal de que a fábrica se paga sozinha.',
      current: Math.max(0, week.result),
      target: 1,
      display:
        state.history.length < 3
          ? `aguardando fechamento de ${shortDate(state.history.length + 1)}`
          : week.result > 0
            ? 'no azul'
            : `faltam R$ ${Math.abs(week.result).toFixed(0)}`,
      done: week.result > 0 && state.history.length >= 3,
    },
    {
      id: 'cem-por-dia',
      title: 'Chegue a 100 peças por dia',
      why: 'Volume é o que sustenta contrato grande. Vem de mais máquina, mais gente ou turno da noite.',
      current: perDay,
      target: 100,
      display: contagem(perDay, 100, 'peças/dia'),
      done: perDay >= 100,
    },
    {
      id: 'libera-gabinete',
      title: `Libere o ${gabinete.name}`,
      why: gabinete.unlockHint ?? 'Produto novo abre uma faixa de preço maior.',
      ...(gabinete.unlocked
        ? { current: 1, target: 1, display: 'liberado' }
        : combinar([
            {
              atual: state.totalProduced,
              alvo: gabinete.requiresTotalProduced ?? 400,
              pendente: contagem(state.totalProduced, gabinete.requiresTotalProduced ?? 400, 'peças'),
              cumprida: `✓ ${gabinete.requiresTotalProduced ?? 400} peças`,
            },
            {
              atual: quality,
              alvo: gabinete.requiresQuality ?? 78,
              pendente: `acabamento ${quality.toFixed(0)}/${gabinete.requiresQuality ?? 78}`,
              cumprida: `✓ acabamento ${gabinete.requiresQuality ?? 78}`,
            },
          ])),
      done: gabinete.unlocked,
    },
    {
      id: 'libera-redutor',
      title: `Libere o ${redutor.name}`,
      why: redutor.unlockHint ?? 'O produto mais caro do catálogo.',
      current: quality,
      target: redutor.requiresQuality ?? 85,
      display: redutor.unlocked ? 'liberado' : 'torno + Engenharia + acabamento 85',
      done: redutor.unlocked,
    },
    {
      id: 'estoque-saudavel',
      title: 'Nunca mais parar por falta de material',
      why: 'Ligue a reposição automática dos itens que a sua linha consome todo dia.',
      current: state.stock.filter((l) => l.autoReorder).length,
      target: 2,
      display: contagem(state.stock.filter((l) => l.autoReorder).length, 2, 'itens no automático'),
      done: state.stock.filter((l) => l.autoReorder).length >= 2,
    },
    {
      id: 'delegar',
      title: 'Tire duas áreas das suas mãos',
      why:
        'Contrate almoxarife, técnico, supervisor ou representante comercial e delegue compras, ' +
        'manutenção, escalas, contratação ou a mesa de contratos. A experiência de quem assume ' +
        'é que define o resultado.',
      current: delegadas,
      target: 2,
      // O alvo é 2, não o total de áreas: denominadores diferentes confundiam.
      display: contagem(delegadas, 2, 'áreas no automático'),
      done: delegadas >= 2,
    },
    {
      id: 'contrato-avancado',
      title: `Chegue ao contrato de ${proximoTipo?.name.toLowerCase() ?? 'consignação'}`,
      why:
        proximoTipo
          ? `${proximoTipo.summary} Libera com ${proximoTipo.requiresCompleted} contrato(s) cumprido(s) ` +
            `e reputação ${proximoTipo.requiresReputation}.`
          : 'Todos os tipos de contrato já estão na sua mesa.',
      ...(proximoTipo
        ? combinar([
            {
              atual: state.contractsCompleted,
              alvo: proximoTipo.requiresCompleted,
              pendente: contagem(state.contractsCompleted, proximoTipo.requiresCompleted, 'contratos'),
              cumprida: `✓ ${proximoTipo.requiresCompleted} contratos`,
            },
            {
              atual: state.reputation,
              alvo: proximoTipo.requiresReputation,
              pendente: `reputação ${state.reputation.toFixed(0)}/${proximoTipo.requiresReputation}`,
              cumprida: `✓ reputação ${proximoTipo.requiresReputation}`,
            },
          ])
        : { current: 1, target: 1, display: 'todos liberados' }),
      done: !proximoTipo,
    },
  ];

  // --- Metas dos sistemas de progressão longa.
  const day = dayOf(state.hour);
  const carteira = availableClients(state).length;
  const proximoCliente = CLIENTS.find((c) => !availableClients(state).includes(c));

  list.push({
    id: 'reputacao-homologada',
    title: 'Chegue à reputação 50',
    why:
      'Na faixa "fornecedora homologada" a indústria média passa a atender o seu telefone, ' +
      'o contrato recorrente aparece na mesa e o banco regional abre a linha de crédito. ' +
      `Hoje a fábrica é "${reputationTier(state.reputation).name.toLowerCase()}".`,
    current: state.reputation,
    target: 50,
    display: `${state.reputation.toFixed(0)} de 50`,
    done: state.reputation >= 50,
  });

  list.push({
    id: 'carteira',
    title: 'Abra a carteira de clientes',
    why: proximoCliente
      ? `Cada comprador novo é volume maior e preço melhor. O próximo é ${proximoCliente.name}, ` +
        `que exige reputação ${proximoCliente.requiresReputation} e ` +
        `${proximoCliente.requiresCompleted} contrato(s) cumprido(s).`
      : 'A carteira inteira já atende esta fábrica.',
    current: carteira,
    target: CLIENTS.length,
    display: contagem(carteira, CLIENTS.length, 'compradores atendem você'),
    done: carteira >= CLIENTS.length,
  });

  list.push({
    id: 'projeto-produto',
    title: 'Projete um produto na Engenharia',
    why:
      'O laboratório não serve só para bônus percentual: ele desenha peça nova para o catálogo. ' +
      'Monte um laboratório, contrate um pesquisador e escolha uma família de produto.',
    current: state.completedBlueprints.length,
    target: 1,
    // Basta 1 projeto para cumprir; mostrar "de 12" fazia a meta parecer distante.
    display: contagem(state.completedBlueprints.length, 1, 'projeto desenvolvido'),
    done: state.completedBlueprints.length >= 1,
  });

  list.push({
    id: 'noventa-dias',
    title: 'Primeira semana de operação',
    why:
      'O capital de giro inicial abre em 07/jan/A1, com limite de R$ 5 mil. A fábrica ' +
      'pode tomar dinheiro para crescer — e passa a pagar parcela todo mês, tenha vendido ou não.',
    current: Math.min(day, CREDIT_UNLOCK_DAY),
    target: CREDIT_UNLOCK_DAY,
    display: `Abertura em ${shortDate(CREDIT_UNLOCK_DAY)}`,
    done: day >= CREDIT_UNLOCK_DAY,
  });

  if (day >= CREDIT_UNLOCK_DAY) {
    list.push({
      id: 'um-ano',
      title: 'Complete 1 ano de operação',
      why:
        'Com um ano de estrada, fundos de participação passam a avaliar a empresa. Aporte não ' +
        'cobra parcela — cobra uma fatia da empresa e do resultado de todo dia no azul.',
      current: Math.min(day, EQUITY_UNLOCK_DAY),
      target: EQUITY_UNLOCK_DAY,
      display: `Abertura em ${shortDate(EQUITY_UNLOCK_DAY)}`,
      done: day >= EQUITY_UNLOCK_DAY,
    });
  }

  // Ordena as pendentes primeiro, mantendo a ordem natural de dificuldade.
  return list.sort((a, b) => Number(a.done) - Number(b.done));
}

/** Progresso 0-1 usado pela barra do painel de metas. */
export const goalProgress = (goal: GoalView): number =>
  goal.done ? 1 : pct(goal.current, goal.target);

/** Quantas peças acabadas estão paradas no depósito — atalho para o painel. */
export const finishedOnHand = (state: GameState): number => finishedTotal(state);
