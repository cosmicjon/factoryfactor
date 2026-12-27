import {shortDate} from './calendar'
// Diagnóstico da operação.
//
// Este arquivo substitui o antigo "o que os sócios estão dizendo". Aquela tela
// tinha três personagens fixos — Helena Braga, Ricardo Petri, Marina Duarte —
// que davam palpite sobre a fábrica desde o dia 1 sem nunca terem entrado no
// jogo: não apareciam em lugar nenhum, não podiam ser consultados, não mudavam
// e não tinham dinheiro em risco. Eram uma voz sem corpo dizendo o que os
// próprios números já diziam.
//
// O lugar de gente com participação na empresa agora é o sistema de acionistas,
// onde o investidor entra de verdade, com cheque, fatia e exigência — e só
// depois de um ano de operação. O que sobra aqui é o que sempre foi útil: uma
// leitura honesta dos números, assinada pela área que responde por eles.

import { debtPressure, monthlyDebtService, totalDebt, valuation } from './finance';
import { teamClimate } from './morale';
import { reputationReport } from './reputation';
import { dre, formatMoney, kpis, plantQuality, expectedCounterSales, dailyOutputEstimate, finishedTotal } from './selectors';
import type { GameState } from './types';

export interface Diagnosis {
  /** Área que assina a leitura: Produção, Comercial, Financeiro, Pessoas. */
  area: string;
  tone: 'positivo' | 'neutro' | 'negativo';
  /** O que está acontecendo. */
  message: string;
  /** O que fazer a respeito, quando há o que fazer. */
  action?: string;
}

/**
 * Leitura do momento da fábrica, por área. Toda frase sai de um número real do
 * estado — nenhuma delas é decorativa, e nenhuma aparece quando não há motivo.
 */
import {storageAreas} from './warehouse'
export function operationalDiagnosis(state: GameState): Diagnosis[] {
  const notes: Diagnosis[] = [];
  const week = dre(state, 7);
  const indicators = kpis(state);
  const quality = plantQuality(state);
  const climate = teamClimate(state);
  const reputation = reputationReport(state);

  // ------------------------------------------------------------ Financeiro
  if (state.cash < 5000) {
    notes.push({
      area: 'Financeiro',
      tone: 'negativo',
      message: `O caixa está em ${formatMoney(state.cash)}.`,
      action:
        'Antes de qualquer compra nova, faça dinheiro entrar: feche um contrato ou venda o que ' +
        'já está pronto no depósito.',
    });
  } else if (state.cash > 90000 && state.loans.length === 0) {
    notes.push({
      area: 'Financeiro',
      tone: 'neutro',
      message: 'Dinheiro parado em caixa não rende nada.',
      action: 'Compre máquina, contrate gente ou amplie o galpão — a fábrica está subutilizando o próprio capital.',
    });
  }

  if (week.totalRevenue > 0) {
    if (week.margin < 0) {
      notes.push({
        area: 'Financeiro',
        tone: 'negativo',
        message:
          'A operação está no vermelho: nos últimos 7 dias as despesas do resultado superaram as receitas.',
        action:
          'Ou o preço está abaixo do custo de fazer a peça, ou a linha ficou parada pagando ' +
          'salário. Confira o resultado do período acima.',
      });
    } else if (week.margin > 0.18) {
      notes.push({
        area: 'Financeiro',
        tone: 'positivo',
        message: `De cada R$ 100 vendidos sobram R$ ${(week.margin * 100).toFixed(0)}.`,
        action: 'A operação se paga sozinha — dá para pensar em crescer.',
      });
    }
  } else {
    notes.push({
      area: 'Financeiro',
      tone: 'neutro',
      message: 'Nenhuma venda registrada ainda.',
      action: 'O primeiro relatório sai quando a primeira peça for vendida.',
    });
  }

  // -------------------------------------------------------------- Dívida
  const debt = totalDebt(state);
  if (debt > 0) {
    const pressure = debtPressure(state);
    notes.push({
      area: 'Financeiro',
      tone: pressure > 0.35 ? 'negativo' : pressure > 0.2 ? 'neutro' : 'positivo',
      message:
        `A fábrica deve ${formatMoney(debt)} e paga ${formatMoney(monthlyDebtService(state))} ` +
        `por mês em parcela — ${(pressure * 100).toFixed(0)}% do faturamento mensal.`,
      action:
        pressure > 0.35
          ? 'Comprometimento acima de 35% é zona de risco: uma semana ruim vira parcela atrasada. ' +
            'Aumente o faturamento antes de tomar mais crédito.'
          : 'A dívida cabe no faturamento atual.',
    });
  }

  const inadimplente = state.loans.some((l) => l.status === 'inadimplente');
  if (inadimplente) {
    notes.push({
      area: 'Financeiro',
      tone: 'negativo',
      message: 'Há parcela de financiamento paga com o caixa negativo.',
      action: 'Cada atraso soma encargo e derruba a reputação na praça. Recomponha o caixa com urgência.',
    });
  }

  // ------------------------------------------------------------ Produção
  const capacity=dailyOutputEstimate(state),counterDemand=expectedCounterSales(state);
  const committed=state.contracts.filter(c=>c.status==='ativo').reduce((n,c)=>n+c.unitsPerDelivery/Math.max(1,c.intervalDays),0);
  const demand=counterDemand+committed;
  if(demand>0&&capacity>demand*1.3)notes.unshift({area:'Produção',tone:'negativo',message:`Capacidade de ${Math.round(capacity)} peças/dia para uma saída estimada de ${Math.round(demand)} peças/dia (${(capacity/demand).toFixed(1)}×).`,action:'Há capacidade excedente. Use ordens com quantidade definida antes de comprar outra máquina; estoque parado paga armazenagem.'});
  const recentDays=state.history.slice(-3),made=recentDays.reduce((n,d)=>n+d.produced,0),sold=recentDays.reduce((n,d)=>n+d.sold,0);
  if(recentDays.length>=2&&made>sold*1.3&&made>0)notes.unshift({area:'Produção',tone:'negativo',message:`Nos últimos ${recentDays.length} dias você produziu ${Math.round(made)} peças e vendeu ${Math.round(sold)}${sold>0?` (${(made/sold).toFixed(1)}×)`:'; nenhuma venda'}. Há ${Math.floor(finishedTotal(state))} peças no estoque.`,action:'Confira os contratos antes de fabricar mais. Reduza o lote ou desligue capacidade ociosa para diminuir energia e armazenagem.'});
  const idle = state.equipment.filter((e) => e.status !== 'operando').length;
  if (idle > 0 && state.employees.length > 0) {
    notes.push({
      area: 'Produção',
      tone: 'neutro',
      message: `${idle} máquina(s) desligada(s).`,
      action: 'Máquina parada não produz e o galpão custa igual. Veja o que está travando na estação Produção.',
    });
  }

  if (quality > 0 && quality < 70) {
    notes.push({
      area: 'Produção',
      tone: 'negativo',
      message: `O acabamento médio está em ${quality.toFixed(0)} de 100.`,
      action:
        'Cliente industrial não perdoa: baixe o ritmo da máquina, mande revisar ou instale uma ' +
        'ferramenta de precisão.',
    });
  }

  const {positions,warehouse}=storageAreas(state)
  if(positions.free<=positions.slots*.12)notes.push({
    area:'Produção',tone:'negativo',
    message:`Porta-paletes · ${positions.free} posições disponíveis de ${positions.slots}.`,
    action:'Para abrir novos pallets, venda, despache ou instale outro porta-paletes.',
  })
  if(warehouse.load>.88)notes.push({
    area:'Produção',tone:'negativo',
    message:`Almoxarifado · ${Math.round(warehouse.load*100)}% comprometido com insumos e reservas.`,
    action:'Confira as compras a caminho antes de instalar outro rack de insumos.',
  })

  // -------------------------------------------------------------- Pessoas
  if (state.employees.length > 0) {
    if (climate.leaving.length > 0) {
      const primeiro = climate.leaving[0];
      notes.push({
        area: 'Pessoas',
        tone: 'negativo',
        message: `${primeiro.employee.name} pode pedir demissão em ${shortDate(Math.floor(state.hour/24)+1+primeiro.daysLeft)}.`,
        action:
          climate.topIssues[0]?.advice ??
          'Ajuste o salário na ficha da pessoa antes de perder a experiência dela.',
      });
    } else if (climate.average < 55) {
      notes.push({
        area: 'Pessoas',
        tone: 'negativo',
        message: `A equipe está em ${climate.average.toFixed(0)}% de satisfação.`,
        action: climate.topIssues[0]?.advice ?? 'Veja o clima da equipe na estação Equipe.',
      });
    } else if (climate.average > 78) {
      notes.push({
        area: 'Pessoas',
        tone: 'positivo',
        message: `Equipe em ${climate.average.toFixed(0)}% de satisfação.`,
        action: 'Gente satisfeita produz mais e com melhor acabamento. Mantenha assim.',
      });
    }
  }

  // ------------------------------------------------------------ Comercial
  const fraco = reputation.factors
    .filter((f) => f.max > 0)
    .sort((a, b) => a.points / a.max - b.points / b.max)[0];
  if (fraco && fraco.points / fraco.max < 0.5) {
    notes.push({
      area: 'Comercial',
      tone: 'neutro',
      message:
        `A reputação está em ${state.reputation.toFixed(0)} e caminha para ` +
        `${reputation.target.toFixed(0)}. O fator mais fraco é "${fraco.label}" ` +
        `(${fraco.points.toFixed(0)} de ${fraco.max}).`,
      action: fraco.advice,
    });
  }

  if (state.contracts.every((c) => c.status !== 'ativo') && state.employees.length > 0) {
    notes.push({
      area: 'Comercial',
      tone: 'neutro',
      message: 'Nenhum cliente fixo: toda a receita depende do balcão.',
      action: 'Veja as propostas na estação Logística. Contrato é receita com data marcada.',
    });
  }

  // ----------------------------------------------------------- Acionistas
  if (state.shareholders.length > 0) {
    const fatia = state.shareholders.reduce((sum, h) => sum + h.equity, 0);
    const pagos = state.shareholders.reduce((sum, h) => sum + h.dividendsPaid, 0);
    notes.push({
      area: 'Acionistas',
      tone: 'neutro',
      message:
        `${state.shareholders.length} investidor(es) detêm ${(fatia * 100).toFixed(0)}% da empresa ` +
        `e já receberam ${formatMoney(pagos)} em dividendos. Você fica com ` +
        `${((state.founderEquity ?? 1) * 100).toFixed(0)}%.`,
      action:
        `A empresa vale hoje ${formatMoney(valuation(state).value)}. Cada dia no azul distribui ` +
        'uma fatia do resultado antes de sobrar para reinvestimento.',
    });
  }

  if (notes.length === 0) {
    notes.push({
      area: 'Operação',
      tone: 'positivo',
      message: 'Nada fora do lugar neste ciclo.',
      action: 'Caixa, acabamento, equipe e carteira estão dentro do esperado.',
    });
  }

  return notes;
}
