import {stage} from './licensing'
import {DELEGATION_AREAS,canDelegate} from './delegation'
import {roleModel} from './content'
import {scheduled} from './schedule'
import {counterDelay} from './counter-delay'
import {DAYS_PER_MONTH} from './calendar'
import {scheduleOf} from './closing'
import {shortDate as shortDay} from './calendar'
import {forecast,atHour} from './engine';
import {storageAreas} from './warehouse'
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
  dayOf,
  formatInt,
  formatMoney,
  isUnlocked,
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
  tab?: string;
  focus?: string;
}

const ORDER: Record<InboxPriority, number> = { alta: 0, media: 1, baixa: 2 };

export const KIND_LABEL: Record<InboxKind, string> = {
  proposta: 'Comercial',
  pessoas: 'Pessoas',
  capital: 'Capital',
  producao: 'Produção',
  estoque: 'Estoque',
  entrega: 'Entregas',
  pesquisa: 'Engenharia',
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
  const inspection=stage(state)
  if(inspection)items.push({
    id:'license-'+inspection.day,kind:'capital',from:'Fiscalização',day:inspection.day,
    subject:inspection.title,body:inspection.detail,priority:inspection.day>=60?'alta':'media',
    view:'financas',tab:'Licenças e Certificados',cta:'Consultar licenças'
  })
  const today = dayOf(state.hour);
  const delay=counterDelay(state);
  if(delay) items.push({
    id:'balcao-fila-'+delay.key,kind:'entrega',from:'Doca 3 · Balcão',
    subject:delay.reason+' · há estoque para atender',body:delay.detail,
    priority:delay.urgent?'alta':'media',day:today,view:'logistica',focus:'dock-3',cta:'Ver fila e prazo'
  });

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
        cta: 'Ver proposta', tab:'Contratos', focus:'offer-'+contract.id,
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
          : `Entrega em ${shortDay(contract.nextDueDay)} — faltam ${formatInt(faltam)} peças`,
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
        subject: `${state.candidates.length} ${state.candidates.length===1?'currículo':'currículos'} aguardando resposta`,
        body:
          state.candidates
            .map((c) => `${c.name} (pede ${formatMoney(c.expectedWage)}/h)`)
            .join(' · ') +
          '. Quem você não contratar continua na praça — até outra fábrica levar.',
        day: today,
        priority: 'baixa',
        view: 'rh',
        cta: 'Ver currículos', tab:'Contratação',
      });
    }

    const vacancy = state.equipment.find(eq => eq.operators.length < equipmentModel(eq.modelId).operatorsRequired);
    if (vacancy) {
      const free = state.employees.find(e => e.role === 'operador' && !e.station && scheduled(e,state.hour)&&!e.life?.pause&&!e.life?.training);
      const machine = equipmentModel(vacancy.modelId).name;
      items.push({
        id: free ? 'rh-alocar' : 'rh-vagas', kind: 'pessoas', from: 'Chão de fábrica',
        subject: free ? `${free.name} está disponível para operar` : 'Falta operador para a produção',
        body: free ? `Em “Quem opera”, selecione um operador para ${machine}.` : `Contrate um operador de máquina para ${machine}.`,
        day: today, priority:'alta', view:free?'producao':'rh',
        cta:free?'Alocar operador':'Contratar operador', tab:free?'Máquinas':'Contratação',
        focus:free?'assign-'+vacancy.id:'operador',
      });
    }
  }

  if(isUnlocked(state,'contratacao')){
    const missing=DELEGATION_AREAS.filter(a=>state.delegation?.[a.id]&&!canDelegate(state,a.id));
    for(const role of new Set(missing.map(a=>a.role))){
      const names=missing.filter(a=>a.role===role).map(a=>a.name);
      items.push({id:'delegacao-vaga-'+role,kind:'pessoas',from:'Equipe · Delegação',
        subject:'Vaga aberta · '+roleModel(role).name,
        body:names.join(' e ')+'. A delegação será retomada quando houver alguém disponível no cargo.',
        day:today,priority:'media',view:'rh',tab:'Contratação',focus:role,cta:'Procurar candidatos'});
    }
  }

  for (const employee of state.employees) {
    const dias = employee.lowMoraleDays ?? 0;
    const r=employee.retention;
    const tired=(r?.fatigueDays??0)>=2;
    const streak=(r?.streak??0)>=DAYS_PER_MONTH-3 && !employee.daysOff?.length;
    if(r?.notice || r?.request || (!dias && (tired || streak))){
      const schedule=r?.request ? r.request.includes('folga') : tired||streak;
      const signal=r?.request || (tired?'Cansaço elevado em turnos consecutivos':'Quase um mês de trabalho sem folga');
      const remaining=r?.notice!==undefined?r.notice-today:undefined;
      items.push({
        id:'rh-sinal-'+employee.id,kind:'pessoas',from:employee.name,
        subject:remaining!==undefined?'Avisou que pretende sair · '+(r?.reason??'insatisfação'):signal,
        body:[remaining!==undefined?'Saída prevista em '+shortDay(today+remaining)+'.':'',signal,
          dias?'Satisfação crítica há '+dias+' dia(s).':'',
          schedule?'Confira a próxima folga e os intervalos.':'Revise o salário na ficha.'].filter(Boolean).join(' '),
        day:today,priority:remaining!==undefined||dias>=QUIT_PATIENCE-2?'alta':'media',
        view:'rh',tab:schedule?'Jornada':'Funcionários',cta:schedule?'Rever escala':'Rever salário',
        focus:(schedule?'schedule-':'staff-')+employee.id
      });
      continue;
    }
    if (dias <= 0) continue;
    const restam = Math.max(0, QUIT_PATIENCE - dias);
    items.push({
      id: `rh-saindo-${employee.id}`,
      kind: 'pessoas',
      from: employee.name,
      subject: `Pedido de demissão previsto para ${shortDay(today+restam)}`,
      body:
        `Satisfação crítica há ${dias} dia(s) seguidos. Se sair, leva ` +
        `a experiência junto e a vaga volta a ficar aberta.`,
      day: today,
      priority: restam <= 2 ? 'alta' : 'media',
      view: 'rh',
      cta: 'Ver ficha', tab:'Funcionários', focus:'staff-'+employee.id,
    });
  }

  // ------------------------------------------------------------- Produção
  const ready = state.equipment.filter(e => e.status === 'parado' && e.operators.length >= equipmentModel(e.modelId).operatorsRequired);
  const paradas = ready.length;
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
      subject: paradas === 1 ? 'Máquina pronta para ligar' : `${paradas} máquinas prontas para ligar`,
      body: `${equipmentModel(ready[0].modelId).name} já tem equipe. Selecione “Colocar em operação” para iniciar.`,
      day: today, priority: 'media', view: 'producao', cta: 'Ver máquina', tab:'Máquinas', focus:'start-'+ready[0].id,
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
  // A mesma simulação de 24 horas do estoque considera escala, consumo e recebimentos.
  if (state.equipment.some(eq => eq.status === 'operando')) {
    const plan = forecast(state);
    const seen = new Set<string>();
    for (const risk of [...plan.risks].sort((a,b)=>a.hour-b.hour)) {
      if (seen.has(risk.itemId)) continue;
      seen.add(risk.itemId);
      const model = itemModel(risk.itemId);
      const loads = plan.incoming.filter(s => s.itemId === risk.itemId);
      const ordered = loads.reduce((sum,s)=>sum+s.qty,0);
      const stock = state.stock.find(s=>s.itemId===risk.itemId)?.qty ?? 0;
      const missing = Math.max(0,Math.ceil((plan.usage[risk.itemId]??0)-stock-ordered-1e-6));
      const tracking = loads.length>0 && missing===0;
      const details = loads.map(s => `${formatInt(s.qty)} ${model.unit} · ${s.arrivesAtHour<=state.hour?'aguarda recebimento':atHour(s.arrivesAtHour)}`).join(', ');
      items.push({
        id: 'estoque-'+risk.itemId+'-'+(tracking?'acompanhar':loads.length?'parcial':'comprar'),
        kind:'estoque',from:'Almoxarifado',
        subject: model.name + (tracking?' · risco antes do recebimento':loads.length?' · pedido parcial':' · risco de falta'),
        body: `${risk.product} pode parar em ${atHour(risk.hour)}. ` +
          (details ? `Já pedido — ${details}. ` : '') +
          (tracking ? 'Acompanhe a entrega e reveja o ritmo da produção.' :
           missing ? `Faltam cerca de ${missing} ${model.unit} para as próximas 24 h.` : 'Confira o saldo e o consumo previsto.'),
        day:today,priority:risk.hour-state.hour<=3?'alta':'media',view:'estoque',
        cta:tracking?'Acompanhar entrega':loads.length?'Rever quantidade':'Comprar material',
        tab:tracking?'Entregas':'Materiais',focus:tracking?undefined:'stock-'+risk.itemId,
      });
    }
  }

  const areas=storageAreas(state)
  for(const zone of [areas.warehouse,areas.production]){
    const ocupacao=zone.load*100
    if(ocupacao<=88)continue
    const temImoveis = isUnlocked(state, 'imoveis');
    items.push({
      id: 'estoque-'+zone.name,
      kind: 'estoque',
      from: 'Almoxarifado',
      subject: zone===areas.production?`Porta-paletes · ${areas.positions.free} posições livres`:`${zone.name} · ${ocupacao.toFixed(0)}% comprometido`,
      body:
        zone===areas.warehouse?'Consuma os insumos ou instale um rack de almoxarifado para receber mais material.':'Venda ou despache as peças prontas ou instale um porta-pallets para continuar produzindo.',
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

  // ------------------------------------------------------------------ Engenharia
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
      subject: `Parcela de ${formatMoney(loan.installment)} vence em ${shortDay(loan.nextPaymentDay)}`,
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

  if(isUnlocked(state,'financas')){
    let balance=state.cash
    for(const r of scheduleOf(state)){
      balance+=r.income-r.expenses
      if((!r.income&&!r.expenses)||(r.date-today>1&&balance>=0))continue
      items.push({id:'fechamento-'+r.date,kind:'capital',from:'Financeiro',day:r.date,
        subject:(balance<0?'Falta de caixa prevista em ':'Fechamento em ')+shortDay(r.date),
        body:r.names.join(' · ')+'. A receber '+formatMoney(r.income)+'. A pagar '+formatMoney(r.expenses)+'. Saldo projetado '+formatMoney(balance)+'.',
        priority:balance<0?'alta':'media',view:'financas',tab:'Fechamentos',cta:'Ver fechamentos'})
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



const contractsLate = (state: GameState): number =>
  state.contracts.filter((c) => c.status === 'ativo' && c.lateDays > 0).length;

/** Contagem por urgência, para o distintivo do cabeçalho. */
export function inboxCounts(items: InboxItem[]): Record<InboxPriority, number> {
  return items.reduce(
    (acc, item) => ({ ...acc, [item.priority]: acc[item.priority] + 1 }),
    { alta: 0, media: 0, baixa: 0 } as Record<InboxPriority, number>,
  );
}
