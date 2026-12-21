import {needsDispatch,contractStock} from './finished-goods';
// Caixa de entrada.
//
// "Coisas que chegaram e esperam por você" estavam espalhadas por cinco telas:
// proposta de contrato em Logística, currículo em Equipe, linha de crédito e
// fundo em Finanças, carga na estrada em Logística de novo, e o log de eventos
// numa coluna que ninguém lia porque não pedia nada. O jogador precisava abrir
// as estações uma a uma para descobrir se havia algo a decidir.
//
// Este arquivo não guarda estado nem muda nada: é derivação pura, do mesmo tipo
// que `goals.ts` e `advisory.ts`. Ele lê o estado e devolve a correspondência do
// dia, ordenada por urgência, com o destino de cada item. O motor não sabe que
// existe uma caixa de entrada — e não precisa saber.

import { blueprint } from './blueprints';
import { recruitmentChannel } from './candidates';
import { clientModel } from './clients';
import { equipmentModel, itemModel } from './content';
import { contractKind, proposalFit } from './contracts';
import {
  INVESTORS,
  LENDERS,
  creditLimit,
  investorOffer,
  missingForInvestor,
  missingForLender,
} from './finance';
import { QUIT_PATIENCE } from './morale';
import { machineSlots } from './properties';
import {
  buildableUnits,
  dayOf,
  formatInt,
  formatMoney,
  isUnlocked,
  shiftCapacity,
  storageCapacity,
  storageUsed,
} from './selectors';
import type { GameState, ViewId } from './types';

/** Assunto do item, para agrupar e colorir. */
export type InboxKind =
  | 'proposta'
  | 'pessoas'
  | 'capital'
  | 'producao'
  | 'estoque'
  | 'entrega'
  | 'pesquisa';

export type InboxPriority = 'alta' | 'media' | 'baixa';

export interface InboxItem {
  id: string;
  kind: InboxKind;
  /** Quem mandou: um cliente, um banco, o chão de fábrica. */
  from: string;
  subject: string;
  body: string;
  /** Dia do jogo a que o item se refere. */
  day: number;
  priority: InboxPriority;
  /** Para onde o botão leva. */
  view: ViewId;
  cta: string;
}

const ORDER: Record<InboxPriority, number> = { alta: 0, media: 1, baixa: 2 };

export const KIND_LABEL: Record<InboxKind, string> = {
  proposta: 'Comercial',
  pessoas: 'Pessoas',
  capital: 'Capital',
  producao: 'Produção',
  estoque: 'Estoque',
  entrega: 'Entregas',
  pesquisa: 'P&D',
};

export const KIND_ICON: Record<InboxKind, string> = {
  proposta: '📄',
  pessoas: '👷',
  capital: '🏦',
  producao: '🏭',
  estoque: '📦',
  entrega: '🚚',
  pesquisa: '🔬',
};

/**
 * A correspondência de hoje: tudo que espera uma decisão, de quem cobra mais
 * cedo para quem cobra mais tarde.
 */
export function inbox(state: GameState): InboxItem[] {
  const items: InboxItem[] = [];
  const today = dayOf(state.hour);

  // ------------------------------------------------------------ Comercial
  if (isUnlocked(state, 'contratos')) {
    for (const contract of state.contracts.filter((c) => c.status === 'aberto')) {
      const fit = proposalFit(state, contract);
      const client = clientModel(contract.clientId);
      const model = contractKind(contract.kind);
      const total = contract.unitsPerDelivery * contract.pricePerUnit * contract.deliveriesTotal;

      items.push({
        id: `prop-${contract.id}`,
        kind: 'proposta',
        from: contract.client,
        subject: `${model.name} — ${formatInt(contract.unitsPerDelivery)} peças a cada ${contract.intervalDays} dia(s)`,
        body: fit.viable
          ? `${client.description} Valor total de ${formatMoney(total)}, com nota ${fit.score.toFixed(0)} de 100 ` +
            `na régua da fábrica. Consome ${fit.needPerDay.toFixed(0)} peças por dia das ` +
            `${fit.availablePerDay.toFixed(0)} que você reserva para contratos.`
          : `Proposta que não fecha hoje: ${fit.reason}.`,
        day: today,
        priority: fit.viable && fit.score >= 65 ? 'media' : 'baixa',
        view: 'logistica',
        cta: 'Ver proposta',
      });
    }
  }

  // ------------------------------------------------------------- Entregas
  for (const contract of state.contracts.filter(c=>needsDispatch(state,c))) {
    const emCasa = contractStock(state,contract.productId,contract.id);
    const faltam = contract.unitsPerDelivery - emCasa;
    const dias = contract.nextDueDay - today;
    if (faltam <= 0 || dias > 2) continue;

    items.push({
      id: `entrega-${contract.id}`,
      kind: 'entrega',
      from: contract.client,
      subject:
        dias <= 0
          ? `Entrega vencida — faltam ${formatInt(faltam)} peças`
          : `Entrega em ${dias} dia(s) — faltam ${formatInt(faltam)} peças`,
      body:
        `Precisa despachar ${formatInt(contract.unitsPerDelivery)} peças e há ${formatInt(emCasa)} ` +
        `reservadas para este pedido. Sem elas, multa de ${formatMoney(contract.penalty)} e mais um dia no ` +
        `contador de atraso — ${contractKind(contract.kind).lateTolerance} dias rompem o contrato.`,
      day: contract.nextDueDay,
      priority: dias <= 1 ? 'alta' : 'media',
      view: 'producao',
      cta: 'Ver a linha',
    });
  }

  if (contractsLate(state) > 0) {
    items.push({
      id: 'entrega-atrasos',
      kind: 'entrega',
      from: 'Carteira de clientes',
      subject: `${contractsLate(state)} contrato(s) com atraso acumulado`,
      body:
        'Cada dia de atraso cobra multa e derruba a pontualidade, que é o fator de maior peso na ' +
        'reputação. Recuperar exige entregar no prazo por várias semanas.',
      day: today,
      priority: 'alta',
      view: 'logistica',
      cta: 'Ver contratos',
    });
  }

  // -------------------------------------------------------------- Pessoas
  if (isUnlocked(state, 'contratacao')) {
    if (state.candidates.length > 0) {
      const canal = state.recruitment?.lastChannel;
      items.push({
        id: 'rh-curriculos',
        kind: 'pessoas',
        from: canal ? recruitmentChannel(canal).name : 'Recrutamento',
        subject: `${state.candidates.length} currículo(s) aguardando resposta`,
        body:
          state.candidates
            .map((c) => `${c.name} (${c.skill} de experiência, pede ${formatMoney(c.expectedWage)}/h)`)
            .join(' · ') +
          '. Quem você não contratar continua na praça — até outra fábrica levar.',
        day: today,
        priority: 'baixa',
        view: 'rh',
        cta: 'Ver currículos',
      });
    }

    const vagas = state.equipment.reduce(
      (sum, eq) =>
        sum + Math.max(0, equipmentModel(eq.modelId).operatorsRequired - eq.operators.length),
      0,
    );
    if (vagas > 0) {
      items.push({
        id: 'rh-vagas',
        kind: 'pessoas',
        from: 'Chão de fábrica',
        subject: `${vagas} posto(s) de operação sem gente`,
        body: 'Máquina sem operador não produz e o galpão custa igual. Aloque quem está livre ou contrate.',
        day: today,
        priority: 'alta',
        view: 'rh',
        cta: 'Ver equipe',
      });
    }
  }

  for (const employee of state.employees) {
    const dias = employee.lowMoraleDays ?? 0;
    if (dias <= 0) continue;
    const restam = Math.max(0, QUIT_PATIENCE - dias);
    items.push({
      id: `rh-saindo-${employee.id}`,
      kind: 'pessoas',
      from: employee.name,
      subject: `Pedido de demissão em ${restam} dia(s)`,
      body:
        `Satisfação em ${employee.morale.toFixed(0)}% há ${dias} dia(s) seguidos. Se sair, leva ` +
        `${employee.skill} pontos de experiência junto e a vaga volta a ficar aberta.`,
      day: today,
      priority: restam <= 2 ? 'alta' : 'media',
      view: 'rh',
      cta: 'Ver ficha',
    });
  }

  // ------------------------------------------------------------- Produção
  const paradas = state.equipment.filter((e) => e.status === 'parado').length;
  const quebradas = state.equipment.filter((e) => e.status === 'quebrado').length;
  if (quebradas > 0) {
    items.push({
      id: 'prod-quebradas',
      kind: 'producao',
      from: 'Manutenção',
      subject: `${quebradas} máquina(s) quebrada(s)`,
      body: 'Só volta a produzir depois do conserto, que custa o dobro de uma revisão feita a tempo.',
      day: today,
      priority: 'alta',
      view: 'producao',
      cta: 'Ver máquinas',
    });
  }
  if (paradas > 0 && state.employees.length > 0) {
    items.push({
      id: 'prod-paradas',
      kind: 'producao',
      from: 'Chão de fábrica',
      subject: `${paradas} máquina(s) desligada(s)`,
      body: 'Máquina parada não produz e o custo do galpão continua correndo.',
      day: today,
      priority: 'media',
      view: 'producao',
      cta: 'Ver máquinas',
    });
  }

  const desgastadas = state.equipment.filter(
    (e) => e.integrity < 30 && e.status !== 'manutencao',
  ).length;
  if (desgastadas > 0) {
    items.push({
      id: 'prod-desgaste',
      kind: 'producao',
      from: 'Manutenção',
      subject: `${desgastadas} máquina(s) abaixo de 30% de estado`,
      body: 'Abaixo de 20% o risco de quebra dispara e o acabamento cai junto. Revisar antes custa metade.',
      day: today,
      priority: 'media',
      view: 'producao',
      cta: 'Mandar revisar',
    });
  }

  const gastas = state.tools.filter((t) => t.durability <= 0 && t.installedOn).length;
  if (gastas > 0) {
    items.push({
      id: 'prod-ferramentas',
      kind: 'producao',
      from: 'Ferramental',
      subject: `${gastas} ferramenta(s) gasta(s) instalada(s)`,
      body: 'Ocupam slot e não rendem mais nada. Trocar devolve o bônus de capacidade e acabamento.',
      day: today,
      priority: 'baixa',
      view: 'producao',
      cta: 'Trocar ferramenta',
    });
  }

  // -------------------------------------------------------------- Estoque
  const ritmo = shiftCapacity(state);
  for (const product of state.products.filter((p) => p.unlocked && p.active)) {
    const horas = ritmo > 0 ? buildableUnits(state, product) / ritmo : Infinity;
    if (horas >= 8) continue;
    const faltando = product.bom
      .filter((l) => (state.stock.find((x) => x.itemId === l.itemId)?.qty ?? 0) < l.qty * 40)
      .map((l) => itemModel(l.itemId).name);

    items.push({
      id: `estoque-${product.id}`,
      kind: 'estoque',
      from: 'Almoxarifado',
      subject: `Material do ${product.name} acabando`,
      body:
        `Dá para cerca de ${Math.max(0, horas).toFixed(0)}h de produção` +
        (faltando.length > 0 ? ` — falta ${faltando.join(', ')}.` : '.') +
        ' Faça o pedido ou ligue a reposição automática antes de a linha parar.',
      day: today,
      priority: horas < 3 ? 'alta' : 'media',
      view: 'estoque',
      cta: 'Comprar material',
    });
  }

  const ocupacao = (storageUsed(state) / Math.max(1, storageCapacity(state))) * 100;
  if (ocupacao > 88) {
    const temImoveis = isUnlocked(state, 'imoveis');
    items.push({
      id: 'estoque-galpao',
      kind: 'estoque',
      from: 'Almoxarifado',
      subject: `Depósito ${ocupacao.toFixed(0)}% ocupado`,
      body:
        'Perto de 100% a produção trava por falta de onde guardar peça pronta. Venda o estoque, ' +
        (temImoveis
          ? 'faça uma ampliação interna no Estoque ou ocupe outra unidade no painel Imóveis.'
          : 'ou amplie o depósito na estação Estoque.'),
      day: today,
      priority: ocupacao > 95 ? 'alta' : 'media',
      view: temImoveis ? 'imoveis' : 'estoque',
      cta: temImoveis ? 'Ver imóveis' : 'Ampliar depósito',
    });
  }

  // Chão de fábrica lotado: não adianta ter caixa para máquina sem vaga onde pôr.
  if (isUnlocked(state, 'imoveis') && state.equipment.length >= machineSlots(state)) {
    items.push({
      id: 'imoveis-vagas',
      kind: 'estoque',
      from: 'Chão de fábrica',
      subject: `Todas as ${machineSlots(state)} vagas de máquina ocupadas`,
      body:
        'A fábrica não comporta mais equipamento nas unidades que ocupa hoje. Alugar é o caminho ' +
        'mais rápido; financiar dilui o custo; comprar sai caro agora e barato depois.',
      day: today,
      priority: 'baixa',
      view: 'imoveis',
      cta: 'Ver imóveis',
    });
  }

  // --------------------------------------------------------------- Vendas
  const prontosSemLinha = state.products.filter((p) => p.unlocked && !p.active);
  if (prontosSemLinha.length > 0 && state.products.some((p) => p.active)) {
    items.push({
      id: 'vendas-catalogo',
      kind: 'proposta',
      from: 'Catálogo',
      subject: `${prontosSemLinha.length} produto(s) liberado(s) fora de linha`,
      body:
        prontosSemLinha.map((p) => `${p.name} (${p.sku})`).join(' · ') +
        '. Estão desbloqueados mas não entram na produção até você colocá-los em linha.',
      day: today,
      priority: 'baixa',
      view: 'vendas',
      cta: 'Ver catálogo',
    });
  }

  // ------------------------------------------------------------------ P&D
  if (isUnlocked(state, 'pd')) {
    if (state.laboratories > 0 && !state.research && state.researchPoints >= 60) {
      items.push({
        id: 'pd-ocioso',
        kind: 'pesquisa',
        from: 'Laboratório',
        subject: `${state.researchPoints.toFixed(0)} pontos de pesquisa parados`,
        body:
          'O laboratório está sem projeto. Os pontos não rendem nada guardados — escolha uma ' +
          'tecnologia ou um projeto de produto novo.',
        day: today,
        priority: 'baixa',
        view: 'pd',
        cta: 'Escolher projeto',
      });
    }
    if (state.research) {
      const bp = state.research.kind === 'produto' ? blueprint(state.research.techId) : null;
      const total = bp ? bp.researchDays : 0;
      if (bp && total - state.research.daysDone <= 1) {
        items.push({
          id: 'pd-quase',
          kind: 'pesquisa',
          from: 'Laboratório',
          subject: `Projeto do ${bp.name} entrega amanhã`,
          body: `${bp.pitch} Assim que sair, o produto entra no catálogo e você decide se coloca em linha.`,
          day: today,
          priority: 'baixa',
          view: 'pd',
          cta: 'Acompanhar',
        });
      }
    }
  }

  // -------------------------------------------------------------- Capital
  for (const loan of state.loans.filter((l) => l.status !== 'quitado')) {
    const dias = loan.nextPaymentDay - today;
    if (dias > 3) continue;
    const semCaixa = state.cash < loan.installment;
    items.push({
      id: `capital-parcela-${loan.id}`,
      kind: 'capital',
      from: loan.lender,
      subject: `Parcela de ${formatMoney(loan.installment)} vence em ${Math.max(0, dias)} dia(s)`,
      body: semCaixa
        ? `O caixa tem ${formatMoney(state.cash)} e a parcela é debitada de qualquer forma: ` +
          'com o caixa curto, entra encargo de 4% e a reputação cai na praça.'
        : `Vence em ${shortDay(loan.nextPaymentDay)}. Saldo devedor de ${formatMoney(loan.outstanding)} ` +
          `em ${loan.termMonths - loan.installmentsPaid} parcela(s).`,
      day: loan.nextPaymentDay,
      priority: semCaixa ? 'alta' : 'baixa',
      view: 'financas',
      cta: 'Ver financiamento',
    });
  }

  if (isUnlocked(state, 'financiamento')) {
    for (const lender of LENDERS) {
      if (missingForLender(state, lender).length > 0) continue;
      const limite = creditLimit(state, lender);
      if (limite < 1000) continue;
      if (state.loans.some((l) => l.lenderId === lender.lenderId && l.status !== 'quitado')) continue;

      items.push({
        id: `capital-credito-${lender.lenderId}`,
        kind: 'capital',
        from: lender.name,
        subject: `Linha de crédito aprovada — até ${formatMoney(limite)}`,
        body:
          `${lender.summary} Juro de ${(lender.monthlyRate * 100).toFixed(1)}% ao mês em ` +
          `${lender.terms.join(' ou ')} meses. Dinheiro de terceiro entra de uma vez e sai em ` +
          'parcela fixa todo mês, tenha a fábrica vendido ou não.',
        day: today,
        priority: 'baixa',
        view: 'financas',
        cta: 'Ver condições',
      });
    }
  }

  if (isUnlocked(state, 'acionistas')) {
    for (const investor of INVESTORS) {
      if (missingForInvestor(state, investor).length > 0) continue;
      const offer = investorOffer(state, investor);
      if (offer.amount <= 0) continue;

      items.push({
        id: `capital-fundo-${investor.investorId}`,
        kind: 'capital',
        from: investor.name,
        subject: `Proposta de aporte — ${formatMoney(offer.amount)} por ${(offer.equity * 100).toFixed(0)}%`,
        body:
          `${investor.thesis} Avalia a empresa em ${formatMoney(offer.pricedValuation)}. ` +
          `Em troca: ${investor.demands} Aporte não se paga de volta — a fatia vendida é para sempre.`,
        day: today,
        priority: 'media',
        view: 'financas',
        cta: 'Avaliar oferta',
      });
    }
  }

  const vencendo = state.receivables.filter((r) => r.dueDay - today <= 2);
  if (vencendo.length > 0) {
    const valor = vencendo.reduce((sum, r) => sum + r.amount, 0);
    items.push({
      id: 'capital-consignacao',
      kind: 'capital',
      from: 'Consignação',
      subject: `${formatMoney(valor)} entram nos próximos 2 dias`,
      body: vencendo.map((r) => `${r.client}: ${formatMoney(r.amount)} em ${shortDay(r.dueDay)}`).join(' · '),
      day: today,
      priority: 'baixa',
      view: 'financas',
      cta: 'Ver a receber',
    });
  }

  if (state.cash < 5000) {
    items.push({
      id: 'capital-caixa',
      kind: 'capital',
      from: 'Financeiro',
      subject: `Caixa em ${formatMoney(state.cash)}`,
      body:
        'Abaixo de R$ 5.000 qualquer imprevisto vira parada de linha. Antes de comprar qualquer ' +
        'coisa nova, faça dinheiro entrar.',
      day: today,
      priority: state.cash < 0 ? 'alta' : 'media',
      view: 'financas',
      cta: 'Ver finanças',
    });
  }

  return items.sort((a, b) => ORDER[a.priority] - ORDER[b.priority] || a.day - b.day);
}

const shortDay = (day: number): string => `d${day}`;

const contractsLate = (state: GameState): number =>
  state.contracts.filter((c) => c.status === 'ativo' && c.lateDays > 0).length;

/** Contagem por urgência, para o distintivo do cabeçalho. */
export function inboxCounts(items: InboxItem[]): Record<InboxPriority, number> {
  return items.reduce(
    (acc, item) => ({ ...acc, [item.priority]: acc[item.priority] + 1 }),
    { alta: 0, media: 0, baixa: 0 } as Record<InboxPriority, number>,
  );
}
