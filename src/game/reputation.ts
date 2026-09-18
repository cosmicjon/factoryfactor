// Reputação da fábrica na praça.
//
// Antes a reputação era quase uma variável decorativa: convergia para um alvo
// feito de sustentabilidade e acabamento, e o resto do jogo mal a consultava.
// Quem entregava tudo no prazo e quem pagava multa toda semana terminavam no
// mesmo lugar.
//
// Agora ela é o placar da fábrica como fornecedora, com cinco componentes
// visíveis. Cada um pode ser lido, entendido e consertado — e a interface mostra
// exatamente qual deles está segurando o número para baixo.
//
// A reputação abre a base de clientes, os tipos de contrato, as linhas de
// crédito, os mercados externos e a mesa de investidores. É o eixo de progresso
// da partida inteira.

import { clamp, plantQuality } from './selectors';
import type { GameState } from './types';

export interface ReputationFactor {
  id: string;
  label: string;
  /** O que este fator está somando ao alvo, em pontos. */
  points: number;
  /** Máximo que ele poderia somar. */
  max: number;
  /** Como melhorar, em uma linha de chão de fábrica. */
  advice: string;
}

export interface ReputationReport {
  /** Para onde a reputação está caminhando. */
  target: number;
  /** Onde ela está agora. */
  current: number;
  factors: ReputationFactor[];
  /** Faixa em que a fábrica se encontra, para leitura rápida. */
  tier: string;
  tierHint: string;
}

/** Faixas de reputação, em ordem crescente. */
const TIERS: { from: number; name: string; hint: string }[] = [
  {
    from: 0,
    name: 'Desconhecida',
    hint: 'Ninguém no setor sabe que esta fábrica existe. Só os compradores de balcão atendem.',
  },
  {
    from: 35,
    name: 'Fornecedora local',
    hint: 'Já aparece na lista de cotação de distribuidor pequeno e de obra da região.',
  },
  {
    from: 50,
    name: 'Fornecedora homologada',
    hint: 'Passou na homologação de indústria média. Contrato recorrente e crédito bancário abrem aqui.',
  },
  {
    from: 65,
    name: 'Fornecedora preferencial',
    hint: 'Comprador industrial liga antes de abrir cotação. Exclusividade e consignação ficam disponíveis.',
  },
  {
    from: 80,
    name: 'Referência do setor',
    hint: 'A fábrica é citada como padrão de qualidade. Todo cliente e todo investidor atendem o telefone.',
  },
];

export function reputationTier(value: number): { name: string; hint: string } {
  let found = TIERS[0];
  for (const tier of TIERS) if (value >= tier.from) found = tier;
  return { name: found.name, hint: found.hint };
}

/** Peso do "benefício da dúvida" inicial, em entregas equivalentes. */
const PRIOR_DELIVERIES = 4;
const PRIOR_RATE = 0.7;

/**
 * Pontualidade acumulada, de 0 a 1. Sem entrega nenhuma o valor é neutro (0,7):
 * uma fábrica que nunca entregou não é pontual nem atrasada.
 *
 * O número é suavizado por um histórico fictício de quatro entregas neutras. Sem
 * isso, a primeira entrega atrasada da partida zerava o fator que vale 32 dos
 * 100 pontos de reputação — e como o motor ainda cobra uma penalidade direta por
 * atraso, um tropeço no dia 12 derrubava a fábrica a reputação 1 e fechava a
 * carteira inteira de clientes. Com a suavização, um atraso pesa; uma sequência
 * de atrasos é que afunda.
 */
export function punctuality(state: GameState): number {
  const record = state.deliveryRecord;
  if (!record) return PRIOR_RATE;
  const total = record.onTime + record.late;
  return (record.onTime + PRIOR_DELIVERIES * PRIOR_RATE) / (total + PRIOR_DELIVERIES);
}

/** Fração das entregas que saiu abaixo do acabamento combinado. */
export function qualityFailRate(state: GameState): number {
  const record = state.deliveryRecord;
  if (!record) return 0;
  const total = record.onTime + record.late;
  if (total === 0) return 0;
  return Math.min(1, record.belowQuality / total);
}

/**
 * Alvo de reputação e de onde ele vem.
 *
 * A soma dos máximos é 100. A reputação real caminha devagar em direção a este
 * alvo no fechamento de cada dia — subir custa semanas, cair custa uma entrega
 * perdida.
 */
export function reputationReport(state: GameState): ReputationReport {
  const quality = plantQuality(state);
  const onTime = punctuality(state);
  const failRate = qualityFailRate(state);

  // 1) Pontualidade — o que um comprador industrial pergunta primeiro.
  const pontualidade = clamp(onTime * 32, 0, 32);

  // 2) Acabamento entregue, descontado o que voltou fora de especificação.
  const acabamentoBruto = quality > 0 ? clamp((quality - 55) / 40, 0, 1) * 24 : 6;
  const acabamento = clamp(acabamentoBruto * (1 - failRate * 0.6), 0, 24);

  // 3) Histórico: contratos levados até o fim, menos os rompidos.
  const rompidos = state.deliveryRecord?.broken ?? 0;
  const historico = clamp(
    Math.min(16, state.contractsCompleted * 2.2) - Math.min(12, rompidos * 3),
    -12,
    16,
  );

  // 4) Sustentabilidade e iniciativas sociais: o que a fábrica mostra para fora.
  const sustentabilidade = clamp((state.sustainability / 100) * 16, 0, 16);

  // 5) Presença de mercado: campanha no ar, representante comercial e expansão.
  const campanhas = Math.min(2, state.activeCampaigns.length) * 2.5;
  const comercial = Math.min(2, state.employees.filter((e) => e.role === 'vendedor').length) * 1.75;
  const externo = Math.min(2, state.activeMarkets.length) * 2.25;
  const presenca = clamp(campanhas + comercial + externo, 0, 12);

  const target = clamp(
    pontualidade + acabamento + historico + sustentabilidade + presenca,
    0,
    100,
  );
  const tier = reputationTier(state.reputation);

  return {
    target,
    current: state.reputation,
    tier: tier.name,
    tierHint: tier.hint,
    factors: [
      {
        id: 'pontualidade',
        label: 'Entrega no prazo',
        points: pontualidade,
        max: 32,
        advice:
          state.deliveryRecord && state.deliveryRecord.late > 0
            ? `${state.deliveryRecord.late} entrega(s) atrasada(s) no histórico. Só sai da conta entregando no prazo daqui para a frente.`
            : 'Mantenha peça pronta em estoque antes da data combinada — é o fator que mais pesa.',
      },
      {
        id: 'acabamento',
        label: 'Acabamento entregue',
        points: acabamento,
        max: 24,
        advice:
          failRate > 0.05
            ? 'Carga saindo abaixo do acabamento combinado. Baixe o ritmo da máquina ou revise antes de despachar.'
            : 'Acabamento acima de 90 satura este fator. Ferramenta de precisão e operador experiente levam para lá.',
      },
      {
        id: 'historico',
        label: 'Histórico de contratos',
        points: historico,
        max: 16,
        advice:
          rompidos > 0
            ? `${rompidos} contrato(s) rompido(s) pesam contra. Cada contrato cumprido inteiro devolve parte disso.`
            : 'Cada contrato levado até a última entrega soma. Sete contratos cumpridos saturam o fator.',
      },
      {
        id: 'sustentabilidade',
        label: 'Sustentabilidade',
        points: sustentabilidade,
        max: 16,
        advice: 'Iniciativas ambientais e sociais no painel Sustentabilidade sobem este número.',
      },
      {
        id: 'presenca',
        label: 'Presença de mercado',
        points: presenca,
        max: 12,
        advice:
          'Campanha de marketing no ar, representante comercial na equipe e operação em mercado ' +
          'externo mantêm o nome da fábrica circulando.',
      },
    ],
  };
}

/**
 * Velocidade com que a reputação caminha para o alvo no fechamento do dia.
 * Subir é lento, cair é rápido — é assim que reputação funciona.
 */
export function reputationStep(current: number, target: number): number {
  const gap = target - current;
  const speed = gap >= 0 ? 0.08 : 0.16;
  return current + gap * speed;
}
