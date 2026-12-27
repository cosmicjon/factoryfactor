import {shortDate} from './calendar'
import {outlook,book} from './closing'
// Financiamento, avaliação da empresa e entrada de acionistas.
//
// Três coisas que só fazem sentido depois que a fábrica prova que existe:
//
//   • empréstimo — abre aos 90 dias de operação. É dinheiro de terceiro: entra
//     inteiro no caixa e sai em parcela fixa todo mês, com juros, tenha a
//     fábrica vendido ou não. É a alavanca que resolve caixa curto e a corda
//     que enforca quem alavancou sem receita;
//
//   • avaliação — quanto o negócio vale hoje, a partir dos números reais:
//     patrimônio, resultado dos últimos 30 dias, reputação e dívida;
//
//   • acionista — abre com 1 ano de operação. Diferente do empréstimo, não se
//     paga de volta: troca-se uma fatia da empresa por dinheiro. Sai mais caro
//     no longo prazo e não aperta o caixa no curto.
//
// Nenhuma dessas coisas é sorteada: as instituições e os fundos são fixos, com
// exigências visíveis, e o jogador enxerga desde cedo o que falta para alcançar
// cada um.

import { DAYS_PER_MONTH, DAYS_PER_YEAR } from './calendar';
import { equipmentModel } from './content';
import { clamp, dayOf, dre, finishedTotal, stockValue } from './selectors';
import type { GameState, InvestorModel, LenderModel, Loan } from './types';

/** Dias de operação exigidos antes de qualquer linha de crédito abrir. */
export const CREDIT_UNLOCK_DAY = 7;

/** Dias de operação exigidos antes de a mesa de investidores abrir. */
export const EQUITY_UNLOCK_DAY = DAYS_PER_YEAR;

// ------------------------------------------------------------------ Crédito

export const LENDERS: LenderModel[] = [
  {lenderId:'giro-inicial',name:'Capital de giro inicial',summary:'Até R$ 5 mil para o início da operação.',requiresDays:7,requiresReputation:0,requiresDailyRevenue:0,maxMultiple:1,maxPrincipal:5000,monthlyRate:0.015,terms:[3,6],openingFee:0,description:'Uma linha pequena para reposição e folha. Parcelas mensais, juros de 1,5% ao mês; a contratação é opcional.'},
  {
    lenderId: 'cooperativa',
    name: 'Cooperativa de Crédito Local',
    summary: 'Pouco dinheiro, juro baixo, prazo curto. A porta de entrada.',
    requiresDays: 90,
    requiresReputation: 0,
    requiresDailyRevenue: 400,
    maxMultiple: 1.2,
    maxPrincipal: 60000,
    monthlyRate: 0.018,
    terms: [6, 12],
    openingFee: 0.01,
    description:
      'A cooperativa do bairro industrial. Empresta pouco e cobra pouco: serve para comprar uma ' +
      'máquina ou atravessar um mês ruim, não para dobrar de tamanho.',
  },
  {
    lenderId: 'banco-regional',
    name: 'Banco Regional de Fomento',
    summary: 'Valor médio e prazo longo, contra histórico de faturamento.',
    requiresDays: 120,
    requiresReputation: 48,
    requiresDailyRevenue: 1800,
    maxMultiple: 2.4,
    maxPrincipal: 260000,
    monthlyRate: 0.026,
    terms: [12, 18, 24],
    openingFee: 0.018,
    description:
      'Linha de capital de giro para indústria pequena. Olha o faturamento dos últimos 30 dias e ' +
      'a reputação da fábrica na praça antes de liberar.',
  },
  {
    lenderId: 'fomento-industrial',
    name: 'Agência de Fomento Industrial',
    summary: 'O maior valor do jogo. Exige operação madura e limpa.',
    requiresDays: 240,
    requiresReputation: 62,
    requiresDailyRevenue: 5200,
    maxMultiple: 3.6,
    maxPrincipal: 900000,
    monthlyRate: 0.021,
    terms: [24, 36],
    openingFee: 0.025,
    description:
      'Crédito subsidiado para expansão de parque fabril. Juro menor que o do banco comercial, ' +
      'mas só entra em fábrica que já roda com reputação e faturamento constantes.',
  },
];

/** Faturamento médio por dia nos últimos `days` dias. Base de tudo no crédito. */
export function averageDailyRevenue(state: GameState, days = 30): number {
  const report = dre(state, days);
  const span = Math.max(1, Math.min(days, dayOf(state.hour)));
  return report.totalRevenue / span;
}

/** Parcela mensal pelo sistema Price: valor fixo até o fim do contrato. */
export function installmentFor(
  principal: number,
  monthlyRate: number,
  termMonths: number,
): number {
  if (termMonths <= 0) return principal;
  if (monthlyRate <= 0) return principal / termMonths;
  const factor = Math.pow(1 + monthlyRate, termMonths);
  return (principal * monthlyRate * factor) / (factor - 1);
}

/** Soma de tudo que a fábrica ainda deve de principal. */
export const totalDebt = (state: GameState): number =>
  (state.loans ?? [])
    .filter((l) => l.status !== 'quitado')
    .reduce((sum, l) => sum + l.outstanding, 0);

/** Quanto sai do caixa por mês só para pagar financiamento. */
export const monthlyDebtService = (state: GameState): number =>
  (state.loans ?? [])
    .filter((l) => l.status !== 'quitado')
    .reduce((sum, l) => sum + l.installment, 0);

/**
 * Teto que a instituição libera hoje. É o menor entre o múltiplo do faturamento
 * mensal e o teto absoluto da linha — descontado o que a fábrica já deve.
 */
export function creditLimit(state: GameState, lender: LenderModel): number {
  const monthlyRevenue = averageDailyRevenue(state) * DAYS_PER_MONTH;
  const byRevenue = monthlyRevenue * lender.maxMultiple;
  const gross = Math.min(byRevenue, lender.maxPrincipal);
  const available = (lender.lenderId==='giro-inicial'?5000:gross) - totalDebt(state);
  return Math.max(0, Math.floor(available / 1000) * 1000);
}

/** O que falta para a instituição abrir a linha. Lista vazia = liberada. */
export function missingForLender(state: GameState, lender: LenderModel): string[] {
  const missing: string[] = [];
  const day = dayOf(state.hour);

  if (day < lender.requiresDays) {
    missing.push(`Disponível em ${shortDate(lender.requiresDays)}`);
  }
  if (state.reputation < lender.requiresReputation) {
    missing.push(`reputação ${lender.requiresReputation} (hoje ${state.reputation.toFixed(0)})`);
  }
  const revenue = averageDailyRevenue(state);
  if (revenue < lender.requiresDailyRevenue) {
    missing.push(
      `faturamento médio de R$ ${lender.requiresDailyRevenue.toLocaleString('pt-BR')}/dia ` +
        `(hoje R$ ${revenue.toFixed(0)})`,
    );
  }
  return missing;
}

/**
 * Comprometimento da receita com dívida. Acima de 0,35 a fábrica está no limite:
 * qualquer semana ruim vira parcela atrasada.
 */
export function debtPressure(state: GameState): number {
  const monthlyRevenue = averageDailyRevenue(state) * DAYS_PER_MONTH;
  if (monthlyRevenue <= 0) return monthlyDebtService(state) > 0 ? 1 : 0;
  return monthlyDebtService(state) / monthlyRevenue;
}

// ------------------------------------------------------------- Avaliação

export interface Valuation {
  /** Valor final da empresa. */
  value: number;
  /** Caixa, estoque, peça pronta e máquina, a valor de mercado. */
  assets: number;
  /** Dívida de financiamento em aberto. */
  debt: number;
  /** Resultado dos últimos 30 dias projetado para 12 meses. */
  annualEarnings: number;
  /** Múltiplo aplicado sobre o resultado, derivado de reputação e sustentabilidade. */
  multiple: number;
  /** Explicação linha a linha, para a interface mostrar de onde vem o número. */
  lines: { label: string; amount: number; hint: string }[];
}

/**
 * Quanto a fábrica vale hoje.
 *
 * A conta é a que qualquer comprador faria: o que existe de patrimônio, menos a
 * dívida, mais o resultado recorrente multiplicado por um fator que a reputação
 * e a sustentabilidade empurram para cima. Fábrica que não dá lucro vale o
 * patrimônio e nada mais.
 */
export function valuation(state: GameState): Valuation {
  const equipmentValue = state.equipment.reduce((sum, eq) => {
    const model = equipmentModel(eq.modelId);
    // Máquina usada vale menos: metade fixa mais a metade que a conservação sustenta.
    return sum + model.price * (0.45 + 0.45 * (eq.integrity / 100));
  }, 0);

  const finishedValue = state.products.reduce(
    (sum, p) => sum + (state.finishedGoods[p.id] ?? 0) * p.referencePrice * 0.7,
    0,
  );
  const fleetValue = state.vehicles.reduce((sum, v) => sum + 38000 * (v.condition / 100) * 0.7, 0);
  const materials = stockValue(state);

  const receivable=book(state).cycles.salario.sales
  const payable=outlook(state).totalCosts
  const assets = state.cash + receivable + materials + finishedValue + equipmentValue + fleetValue;
  const debt = totalDebt(state);

  const month = dre(state, DAYS_PER_MONTH);
  const span = Math.max(1, Math.min(DAYS_PER_MONTH, dayOf(state.hour)));
  const dailyResult = month.result / span;
  const annualEarnings = dailyResult * DAYS_PER_YEAR;

  const multiple = clamp(2.5 + state.reputation / 22 + state.sustainability / 45, 2.5, 9);
  const earningsValue = Math.max(0, annualEarnings) * multiple;

  const value = Math.max(0, assets - debt - payable + earningsValue);

  return {
    value,
    assets,
    debt,
    annualEarnings,
    multiple,
    lines: [
      {
        label: 'Caixa',
        amount: state.cash,
        hint: 'dinheiro disponível hoje',
      },
      {
        label: 'Balcão a receber',amount:receivable,hint:'retiradas concluídas até o fechamento da folha'
      },
      {
        label: 'Despesas a pagar',amount:-payable,hint:'custos registrados e ainda não pagos'
      },
      {
        label: 'Material no depósito',
        amount: materials,
        hint: 'insumo já comprado, a custo médio',
      },
      {
        label: 'Peça pronta',
        amount: finishedValue,
        hint: `${finishedTotal(state).toFixed(0)} un. a 70% do preço de referência`,
      },
      {
        label: 'Máquinas e frota',
        amount: equipmentValue + fleetValue,
        hint: 'valor de segunda mão, corrigido pela conservação',
      },
      {
        label: 'Dívida de financiamento',
        amount: -debt,
        hint: debt > 0 ? 'saldo devedor em aberto' : 'nenhum financiamento em aberto',
      },
      {
        label: 'Resultado recorrente',
        amount: earningsValue,
        hint:
          annualEarnings > 0
            ? `resultado de 30 dias projetado para o ano × ${multiple.toFixed(1)}`
            : 'operação sem lucro nos últimos 30 dias: não soma nada',
      },
    ],
  };
}

// ------------------------------------------------------------ Acionistas

export const INVESTORS: InvestorModel[] = [
  {
    investorId: 'anjo-regional',
    name: 'Investidor-anjo regional',
    thesis: 'Dinheiro pequeno, exigência pequena. Quer só ver a fábrica crescer.',
    requiresValuation: 180000,
    requiresReputation: 50,
    requiresSustainability: 0,
    equity: 0.12,
    valuationFactor: 0.85,
    dividendShare: 0.05,
    demands: 'Nada além do dividendo. Não se mete na operação.',
    description:
      'Empresário local que já vendeu a própria indústria. Entra com pouco, aceita avaliação ' +
      'com desconto e some do caminho depois de assinar.',
  },
  {
    investorId: 'fundo-industrial',
    name: 'Fundo Indústria Brasil',
    thesis: 'Cheque médio contra fatia relevante. Cobra resultado todo mês.',
    requiresValuation: 750000,
    requiresReputation: 60,
    requiresSustainability: 35,
    equity: 0.25,
    valuationFactor: 1,
    dividendShare: 0.12,
    demands: 'Dividendo mensal firme e pressão constante por margem.',
    description:
      'Fundo de participação em manufatura. Paga a avaliação cheia e, a partir daí, cada real ' +
      'que sobra no dia tem dono antes de virar reinvestimento.',
  },
  {
    investorId: 'fundo-esg',
    name: 'Verde Capital ESG',
    thesis: 'Paga ágio por operação limpa. Só entra se a fábrica for sustentável.',
    requiresValuation: 900000,
    requiresReputation: 66,
    requiresSustainability: 62,
    equity: 0.2,
    valuationFactor: 1.25,
    dividendShare: 0.08,
    demands: 'Sustentabilidade acima de 60 enquanto for sócio. Cair disso custa reputação.',
    description:
      'Gestora com mandato ambiental. Paga 25% acima da avaliação, mas o selo verde vira ' +
      'obrigação contratual — e cobrança pública quando a fábrica deixa cair.',
  },
  {
    investorId: 'holding-metalurgica',
    name: 'Holding Metalúrgica Andrade',
    thesis: 'O maior cheque do jogo em troca do maior pedaço da empresa.',
    requiresValuation: 2400000,
    requiresReputation: 72,
    requiresSustainability: 45,
    equity: 0.4,
    valuationFactor: 1.1,
    dividendShare: 0.18,
    demands: 'Quase metade da empresa e do resultado. Em troca, capital para dobrar de tamanho.',
    description:
      'Grupo industrial consolidando fornecedores. Compra participação de controle compartilhado: ' +
      'depois dele, a fábrica cresce rápido e o dono decide menos.',
  },
];

export const investorModel = (investorId: string): InvestorModel =>
  INVESTORS.find((i) => i.investorId === investorId) ?? INVESTORS[0];

export interface InvestorOffer {
  investor: InvestorModel;
  /** Avaliação usada pelo fundo, já com ágio ou deságio. */
  pricedValuation: number;
  /** Dinheiro que entra no caixa. */
  amount: number;
  /** Fatia da empresa que sai das mãos do jogador. */
  equity: number;
  /** Participação do jogador depois do negócio. */
  founderAfter: number;
}

/** Fatia ainda disponível para venda: o jogador nunca fica abaixo de 25%. */
export const MIN_FOUNDER_EQUITY = 0.25;

/** Preço e tamanho do cheque deste fundo, com os números de hoje. */
export function investorOffer(state: GameState, investor: InvestorModel): InvestorOffer {
  const priced = valuation(state).value * investor.valuationFactor;
  const founder = state.founderEquity ?? 1;
  // O fundo compra a fatia que quer, limitada pelo que ainda resta para vender.
  const equity = Math.min(investor.equity, Math.max(0, founder - MIN_FOUNDER_EQUITY));
  return {
    investor,
    pricedValuation: priced,
    amount: Math.round(priced * equity),
    equity,
    founderAfter: founder - equity,
  };
}

/** O que falta para o fundo sentar à mesa. Lista vazia = pode negociar. */
export function missingForInvestor(state: GameState, investor: InvestorModel): string[] {
  const missing: string[] = [];
  const day = dayOf(state.hour);

  if (day < EQUITY_UNLOCK_DAY) {
    missing.push(`Disponível em ${shortDate(EQUITY_UNLOCK_DAY)}`);
  }
  const value = valuation(state).value;
  if (value < investor.requiresValuation) {
    missing.push(
      `avaliação de R$ ${investor.requiresValuation.toLocaleString('pt-BR')} ` +
        `(hoje R$ ${Math.round(value).toLocaleString('pt-BR')})`,
    );
  }
  if (state.reputation < investor.requiresReputation) {
    missing.push(`reputação ${investor.requiresReputation} (hoje ${state.reputation.toFixed(0)})`);
  }
  if (state.sustainability < investor.requiresSustainability) {
    missing.push(
      `sustentabilidade ${investor.requiresSustainability} (hoje ${state.sustainability.toFixed(0)})`,
    );
  }
  if (state.shareholders?.some((s) => s.investorId === investor.investorId)) {
    missing.push('este fundo já é sócio');
  }
  if ((state.founderEquity ?? 1) - MIN_FOUNDER_EQUITY <= 0.01) {
    missing.push(`você já vendeu o máximo (não é possível cair abaixo de ${MIN_FOUNDER_EQUITY * 100}%)`);
  }
  return missing;
}

/** Fatia total nas mãos de terceiros. */
export const investorEquity = (state: GameState): number =>
  (state.shareholders ?? []).reduce((sum, s) => sum + s.equity, 0);

/** Resumo de uma parcela para a interface: quanto é juro e quanto é principal. */
export function installmentBreakdown(loan: Loan): { interest: number; principal: number } {
  const interest = loan.outstanding * loan.monthlyRate;
  return { interest, principal: Math.max(0, loan.installment - interest) };
}
