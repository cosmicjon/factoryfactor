import {inTransit,needsDispatch} from './finished-goods';
// Contratos: catálogo de tipos, geração das propostas e a conta da negociação.
//
// Regra de desenho: cada tipo muda uma REGRA do jogo, não só os números.
// A ordem abaixo é a ordem de risco — e é assim que eles vão sendo liberados,
// pelo histórico de entregas cumpridas e pela reputação.
//
//   avulso      → uma entrega só. Erra e acaba ali.
//   recorrente  → cadência. Você precisa manter ritmo, não só ter um bom dia.
//   exclusivo   → concentração. Paga muito bem e fecha o balcão daquele produto.
//   consignado  → caixa. Você produz e paga tudo antes de receber.

import { availableClients, clientModel, clientTrust } from './clients';
import { itemModel } from './content';
import { wholeUnits, finishedLots } from './finished-goods';
import { orderNeed } from './workforce';
import { clamp, equipmentReport, dayOf, plantQuality, roleCount } from './selectors';
import { intBetween, makeRng, uid } from './rng';
import type {
  ClientModel,
  Contract,
  ContractKind,
  ContractKindModel,
  GameState,
  NegotiableTerms,
  Product,
} from './types';

export const CONTRACT_KINDS: ContractKindModel[] = [
  {
    kind: 'avulso',
    name: 'Pedido avulso',
    summary: 'Uma entrega só, prazo curto, sem compromisso depois.',
    howItWorks:
      'O cliente compra um lote e vai embora. Você entrega na data combinada e o contrato termina ali mesmo.',
    risk: 'Se atrasar, paga multa uma vez e perde um pouco de reputação. É o jeito mais barato de errar.',
    deliveries: [1, 1],
    intervalDays: [2, 4],
    volumeShare: [15, 35],
    pricePremium: 1,
    penaltyRate: 0.1,
    qualityShift: [-15, -4],
    lateTolerance: 2,
    requiresReputation: 0,
    requiresCompleted: 0,
  },
  {
    kind: 'recorrente',
    name: 'Fornecimento recorrente',
    summary: 'Entregas repetidas em intervalo fixo. Receita previsível.',
    howItWorks:
      'Você se compromete com várias entregas do mesmo tamanho, uma a cada tantos dias, a preço travado até o fim.',
    risk:
      'Cobra cadência, não um bom dia isolado: cada entrega perdida é uma multa nova, e o cliente rompe se você ' +
      'atrasar dias seguidos.',
    deliveries: [3, 8],
    intervalDays: [2, 5],
    volumeShare: [25, 55],
    pricePremium: 1.06,
    penaltyRate: 0.12,
    qualityShift: [-10, 2],
    lateTolerance: 3,
    requiresReputation: 42,
    requiresCompleted: 1,
  },
  {
    kind: 'exclusivo',
    name: 'Exclusividade',
    summary: 'Paga muito acima do mercado e fecha o balcão daquele produto.',
    howItWorks:
      'Enquanto o contrato estiver de pé, esse produto não pode ser vendido no balcão: toda a produção dele é do cliente.',
    risk:
      'Você troca sua carteira inteira por um comprador só. Se ele romper, a linha fica sem para quem vender ' +
      'no dia seguinte.',
    deliveries: [4, 8],
    intervalDays: [2, 4],
    volumeShare: [40, 70],
    pricePremium: 1.28,
    penaltyRate: 0.18,
    qualityShift: [-6, 4],
    lateTolerance: 2,
    requiresReputation: 58,
    requiresCompleted: 3,
    blocksCounterSales: true,
  },
  {
    kind: 'consignado',
    name: 'Consignação',
    summary: 'A melhor margem do jogo — e o dinheiro demora a entrar.',
    howItWorks:
      'O cliente só paga depois de revender o lote. A carga sai, a nota fica em aberto e o dinheiro cai alguns dias mais tarde.',
    risk:
      'Você banca material, salário e frete de tudo antes de receber qualquer coisa. Sem caixa de sobra, ' +
      'esse contrato quebra a fábrica mesmo dando lucro no papel.',
    deliveries: [4, 10],
    intervalDays: [2, 4],
    volumeShare: [45, 80],
    pricePremium: 1.45,
    penaltyRate: 0.1,
    qualityShift: [-8, 2],
    lateTolerance: 3,
    requiresReputation: 68,
    requiresCompleted: 5,
    settlementDays: 6,
  },
];

export const contractKind = (kind: ContractKind): ContractKindModel =>
  CONTRACT_KINDS.find((k) => k.kind === kind) ?? CONTRACT_KINDS[0];

/** Tipos que a fábrica já tem histórico para receber. */
export const availableKinds = (state: GameState): ContractKindModel[] =>
  CONTRACT_KINDS.filter(
    (k) =>
      state.reputation >= k.requiresReputation &&
      state.contractsCompleted >= k.requiresCompleted,
  );

/** O que falta para o tipo aparecer na mesa. */
export function missingForKind(state: GameState, model: ContractKindModel): string[] {
  const missing: string[] = [];
  if (state.reputation < model.requiresReputation) {
    missing.push(
      `reputação ${model.requiresReputation} (hoje ${state.reputation.toFixed(0)})`,
    );
  }
  if (state.contractsCompleted < model.requiresCompleted) {
    missing.push(
      `${model.requiresCompleted - state.contractsCompleted} contrato(s) concluído(s) a mais`,
    );
  }
  return missing;
}

/**
 * Pressão do mercado. Quanto mais contratos você cumpriu e maior a reputação,
 * maiores e mais exigentes ficam os pedidos — e melhor eles pagam. É daqui que
 * vem o aumento gradativo de dificuldade.
 */
export function marketPressure(state: GameState): number {
  const track = Math.min(0.32, state.contractsCompleted * 0.04);
  const standing = Math.max(0, state.reputation - 50) / 150;
  return 1 + track + Math.min(0.2, standing);
}

// ------------------------------------------------------------------ Preço

/**
 * Preço por peça de um conjunto de termos. Exigência de acabamento e pressa
 * pagam prêmio; volume grande ganha desconto de escala. É a mesma conta usada
 * na geração da proposta e na renegociação, para o jogador ver a causa.
 */
export function priceForTerms(
  state: GameState,
  product: Product,
  kind: ContractKind,
  terms: NegotiableTerms,
  reference: NegotiableTerms,
  clientId?: string,
): number {
  const model = contractKind(kind);
  const qualityPremium = (terms.qualityRequired - 70) / 180;
  const hurryPremium = (5 - terms.intervalDays) / 40;
  // Lote maior sai mais barato por peça; lote menor, mais caro.
  const scale = reference.unitsPerDelivery > 0
    ? terms.unitsPerDelivery / reference.unitsPerDelivery
    : 1;
  const volumeDiscount = clamp((scale - 1) * 0.08, -0.06, 0.06);

  // Porte e histórico do comprador. Cliente grande paga acima do mercado;
  // cliente com quem a fábrica já tem estrada paga um pouco melhor ainda.
  const client = clientId ? clientModel(clientId) : null;
  const clientFactor = client ? client.priceFactor : 1;
  const trustFactor = clientId ? 1 + clientTrust(state, clientId) * 0.1 : 1;

  const premium =
    (1 + qualityPremium + hurryPremium - volumeDiscount) *
    model.pricePremium *
    clientFactor *
    trustFactor *
    marketPressure(state);

  return Math.round(product.referencePrice * premium * 100) / 100;
}

export const contractPenalty = (
  kind: ContractKind,
  units: number,
  pricePerUnit: number,
): number => Math.round(units * pricePerUnit * contractKind(kind).penaltyRate);

// ------------------------------------------------------------------ Negociação

export interface NegotiationState {
  /** Quanto de poder de barganha a fábrica tem hoje, 0-100. */
  power: number;
  /** Quanto os termos pedidos consomem desse poder. */
  used: number;
  accepted: boolean;
  /** Explicação de onde vem o poder, para a interface mostrar. */
  sources: { label: string; value: number }[];
}

/**
 * Poder de negociação: o que dá à fábrica o direito de pedir termos melhores.
 * Reputação (o cliente quer você), um representante comercial (alguém que sabe
 * negociar) e folga de produção (você pode dizer não).
 */
export function negotiationPower(state: GameState): NegotiationState['sources'] {
  const rep = clamp((state.reputation - 40) * 0.9, 0, 45);

  const reps = state.employees.filter((e) => e.role === 'vendedor');
  const bestRep = reps.reduce((best, e) => Math.max(best, e.skill), 0);
  const sales = reps.length > 0 ? clamp(8 + bestRep * 0.32, 0, 40) : 0;

  const perDay = contractDailyCapacity(state);
  const committed = state.contracts
    .filter((c) => c.status === 'ativo')
    .reduce((sum, c) => sum + c.unitsPerDelivery * (state.products.find(p=>p.id===c.productId)?.machineLoad??1) / Math.max(1, c.intervalDays), 0);
  const slack = perDay > 0 ? clamp((1 - committed / perDay) * 25, 0, 25) : 0;

  return [
    { label: 'Reputação da fábrica', value: Math.round(rep) },
    { label: 'Representante comercial', value: Math.round(sales) },
    { label: 'Folga de produção', value: Math.round(slack) },
  ];
}

/**
 * Custo dos termos pedidos. Só o que favorece a fábrica gasta poder; o que
 * favorece o cliente devolve — pedir mais volume ou aceitar prazo mais curto
 * abre espaço para exigir outra coisa.
 */
export function negotiationCost(
  proposed: NegotiableTerms,
  wanted: NegotiableTerms,
): number {
  // Menos peças por entrega é mais fácil para você.
  const volumeRelief = proposed.unitsPerDelivery > 0
    ? (proposed.unitsPerDelivery - wanted.unitsPerDelivery) / proposed.unitsPerDelivery
    : 0;
  // Intervalo maior é mais folga.
  const timeRelief = wanted.intervalDays - proposed.intervalDays;
  // Exigência de acabamento menor é menos risco de desconto na nota.
  const qualityRelief = proposed.qualityRequired - wanted.qualityRequired;

  return volumeRelief * 55 + timeRelief * 9 + qualityRelief * 1.8;
}

export function negotiate(
  state: GameState,
  proposed: NegotiableTerms,
  wanted: NegotiableTerms,
): NegotiationState {
  const sources = negotiationPower(state);
  const power = Math.min(100, sources.reduce((sum, s) => sum + s.value, 0));
  const used = negotiationCost(proposed, wanted);
  const bounded = Number.isInteger(wanted.unitsPerDelivery) && Number.isInteger(wanted.intervalDays) && Number.isInteger(wanted.qualityRequired)
    && wanted.unitsPerDelivery >= Math.max(1, Math.round(proposed.unitsPerDelivery * 0.55))
    && wanted.unitsPerDelivery <= Math.round(proposed.unitsPerDelivery * 1.5)
    && wanted.intervalDays >= Math.max(1, proposed.intervalDays - 2) && wanted.intervalDays <= proposed.intervalDays + 3
    && wanted.qualityRequired >= Math.max(40, proposed.qualityRequired - 12) && wanted.qualityRequired <= Math.min(99, proposed.qualityRequired + 6);
  return { power, used, accepted: bounded && used <= power, sources };
}

/** Limites dos controles de negociação. Fora disso o cliente nem escuta. */
export const NEGOTIATION_BOUNDS = {
  volume: [0.55, 1.5] as [number, number],
  interval: [-2, 3] as [number, number],
  quality: [-12, 6] as [number, number],
};

// ------------------------------------------------------------------ Geração

/**
 * Monta a rodada de propostas do dia.
 *
 * A mesa não é mais um sorteio de nomes: é a carteira de clientes que a
 * reputação da fábrica alcança hoje. Cada comprador manda uma proposta com o
 * porte, o preço e a exigência DELE, no tipo de contrato que ele trabalha.
 * Crescer em reputação muda quem senta à mesa, não só os números.
 */
export function generateProposals(state: GameState): void {
  const day = dayOf(state.hour);
  const rng = makeRng(day * 104729 + Math.round(state.reputation) * 17);

  // A mesa do dia anterior sai primeiro, antes de qualquer desistência abaixo.
  // Se ninguém tem proposta hoje — porque toda a carteira já está sendo
  // atendida, por exemplo —, a resposta certa é uma mesa vazia, não a de ontem.
  state.contracts = state.contracts.filter((c) => c.status !== 'aberto');
  const quality = plantQuality(state);
  const kinds = availableKinds(state);
  if (kinds.length === 0) return;

  // Produtos que a fábrica realmente vende hoje. Antes a proposta era sempre do
  // primeiro produto desbloqueado, então Gabinete e Redutor nunca tinham cliente fixo.
  const sellable = state.products.filter((p) => p.unlocked && p.active);
  const catalog = sellable.length > 0 ? sellable : state.products.filter((p) => p.unlocked);
  if (catalog.length === 0) return;

  // Comprador com contrato em andamento não manda proposta nova: ele já está
  // sendo atendido. Sem este filtro, assinar dispensava a mesa, a estação
  // regerava a mesma rodada do dia — o cliente incluído — e dava para fechar o
  // MESMO contrato quantas vezes o jogador clicasse.
  const emAndamento = new Set(
    state.contracts.filter((c) => c.status === 'ativo').map((c) => c.clientId),
  );
  const carteira = availableClients(state).filter((c) => !emAndamento.has(c.clientId));
  if (carteira.length === 0) return;

  const liberados = new Set(kinds.map((k) => k.kind));
  const pressure = marketPressure(state);
  // O comprador dimensiona o pedido pelo que a fábrica reserva para contratos,
  // não pela produção inteira: o balcão continua consumindo o resto.
  const reservado = clamp(state.strategy.contractShare, 0, 1);
  const perDay = Math.max(12, contractDailyCapacity(state) * reservado);

  // Um representante comercial na equipe traz mais compradores à mesa.
  const salesTeam = roleCount(state, 'vendedor');
  const vagas = Math.min(carteira.length, 2 + Math.min(salesTeam, 2));

  // Quem manda proposta hoje: os compradores mais exigentes primeiro, para que
  // destravar um cliente novo apareça na mesa em vez de sumir no sorteio. O
  // resto da lista roda com o dia, para a mesa não ficar idêntica toda manhã.
  const ordenada = [...carteira].sort((a, b) => b.requiresReputation - a.requiresReputation);
  const rotacao = day % Math.max(1, ordenada.length);
  const mesa: ClientModel[] = [];
  for (let i = 0; i < vagas; i += 1) {
    mesa.push(ordenada[(i + (i === 0 ? 0 : rotacao)) % ordenada.length]);
  }

  const usados = new Set<string>();
  for (const client of mesa) {
    if (usados.has(client.clientId)) continue;
    usados.add(client.clientId);

    // O comprador só propõe tipo de contrato que ele trabalha E que a fábrica
    // já destravou pelo histórico.
    const possiveis = client.kinds.filter((k) => liberados.has(k));
    if (possiveis.length === 0) continue;
    const model = contractKind(possiveis[day % possiveis.length]);

    // Produto: o que o cliente quer, se ele tiver preferência.
    const querem = client.wants.length > 0
      ? catalog.filter((p) => client.wants.includes(p.id))
      : catalog;
    const product = (querem.length > 0 ? querem : catalog)[day % (querem.length > 0 ? querem.length : catalog.length)];

    const trust = clientTrust(state, client.clientId);
    const deliveries = intBetween(rng, model.deliveries[0], model.deliveries[1]);
    const interval = intBetween(rng, model.intervalDays[0], model.intervalDays[1]);

    const qualityRequired = clamp(
      Math.round(
        (quality > 0 ? quality : 70) +
          intBetween(rng, model.qualityShift[0], model.qualityShift[1]) * pressure +
          client.qualityBias,
      ),
      50,
      95,
    );

    // A pressão de mercado e o porte do cliente apertam o volume, mas nunca
    // além de 85% do que a fábrica produz no período: proposta impossível de
    // origem não é dificuldade, é armadilha.
    const share = intBetween(rng, model.volumeShare[0], model.volumeShare[1]) / 100;
    const alvo = share * pressure * client.sizeFactor * (1 + trust * 0.3);
    const units = Math.max(
      10,
      Math.round((perDay * interval * Math.min(0.85, alvo)) / product.machineLoad),
    );

    const terms: NegotiableTerms = {
      unitsPerDelivery: units,
      intervalDays: interval,
      qualityRequired,
    };
    const pricePerUnit = priceForTerms(state, product, model.kind, terms, terms, client.clientId);

    state.contracts.push({
      id: uid('ctr'),
      kind: model.kind,
      clientId: client.clientId,
      client: client.name,
      productId: product.id,
      unitsPerDelivery: units,
      deliveriesTotal: deliveries,
      deliveriesDone: 0,
      pricePerUnit,
      qualityRequired,
      intervalDays: interval,
      nextDueDay: day + interval,
      penalty: contractPenalty(model.kind, units, pricePerUnit),
      lateDays: 0,
      status: 'aberto',
      proposed: { ...terms },
      signedDay: null,
      signedBy: null,
    });
  }
}

// ------------------------------------------------------------- Avaliação

/** Machine work per normal scheduled day; only staffed, operating equipment.
 * Observed sales/output are not capacity: a quiet week must not erase a new press. */
export function contractDailyCapacity(state:GameState):number {
  return state.equipment.filter(e=>e.status==='operando').reduce((n,e)=>{
    const r=equipmentReport(state,e);
    return n+(r.blocker?0:r.capacity*(e.nightShift?24:10));
  },0);
}
const dayHoursThrough=(hour:number)=>Math.floor(hour/24)*10+clamp(hour%24-7,0,10);
function reservedWorkUntil(state:GameState,day:number):number {
  const end=Math.max(state.hour,(day-1)*24);
  return state.equipment.filter(e=>e.status==='operando').reduce((n,e)=>{
    const r=equipmentReport(state,e);
    const hours=e.nightShift?end-state.hour:dayHoursThrough(end)-dayHoursThrough(state.hour);
    return n+(r.blocker?0:r.capacity*hours);
  },0)*clamp(state.strategy.contractShare,0,1);
}
export interface ProposalFit {
  needPerDay:number;
  duplicated:boolean;
  impossible:boolean;
  availablePerDay:number;
  committedPerDay:number;
  share:number;
  qualityOk:number;
  marginPerUnit:number;
  score:number;
  viable:boolean;
  reason:string|null;
  blockingReason:string|null;
  warnings:string[];
  firstDueDay:number;
  stockAvailable:number;
  bottleneckDay:number|null;
}

/** A single deadline schedule for the card and signature. Stock is consumed once;
 * products charge their own machine load, and a one-off can be covered by stock.
 * This is a capacity projection, not a promise of supplies or future uptime. */
export function proposalFit(state:GameState,contract:Contract):ProposalFit {
  const product=state.products.find(p=>p.id===contract.productId);
  const load=product?.machineLoad??1, today=dayOf(state.hour);
  const active=state.contracts.filter(c=>c.status==='ativo'&&c.id!==contract.id);
  const duplicated=active.some(c=>c.clientId===contract.clientId);
  const exclusivityConflict=active.some(c=>c.productId===contract.productId&&(c.kind==='exclusivo'||contract.kind==='exclusivo'));
  const needPerDay=contract.unitsPerDelivery/Math.max(1,contract.intervalDays);
  const availablePerDay=contractDailyCapacity(state)*clamp(state.strategy.contractShare,0,1)/load;
  const committedPerDay=active.filter(c=>needsDispatch(state,c)).reduce((n,c)=>n+c.unitsPerDelivery*(state.products.find(p=>p.id===c.productId)?.machineLoad??1)/Math.max(1,c.intervalDays),0)/load;
  const firstDueDay=contract.status==='ativo'?contract.nextDueDay:today+Math.max(1,contract.intervalDays);
  const candidate={...contract,nextDueDay:firstDueDay};
  const deadlineEnd=firstDueDay+Math.max(0,(contract.deliveriesTotal??1)-(contract.deliveriesDone??0)-1)*Math.max(1,contract.intervalDays);
  const deliveries:{day:number;id:string;productId:string;qty:number}[]=[];
  for(const c of [...active,candidate]){
    const count=Math.max(0,(c.deliveriesTotal??1)-(c.deliveriesDone??0)-inTransit(state,c.id).length);
    for(let i=0;i<count;i++){
      const day=Math.max(today,c.nextDueDay)+i*Math.max(1,c.intervalDays);
      if(day>deadlineEnd)break;
      deliveries.push({day,id:c.id,productId:c.productId,qty:Math.ceil(c.unitsPerDelivery)});
    }
  }
  deliveries.sort((a,b)=>a.day-b.day||(a.id===candidate.id?1:b.id===candidate.id?-1:a.id.localeCompare(b.id)));
  const stock=Object.fromEntries(Object.entries(state.finishedGoods).map(([id,q])=>[id,wholeUnits(q)]));
  const qualityLots=finishedLots(state);
  let projectedQuality=Infinity;
  const orders=Object.fromEntries(state.products.map(p=>[p.id,orderNeed(state,p.id)]));
  let usedWork=0,share=0,stockAvailable=0,bottleneckDay:number|null=null,productionBlocked=false;
  let first=true;
  for(const delivery of deliveries){
    const held=Math.min(delivery.qty,stock[delivery.productId]??0);
    stock[delivery.productId]=(stock[delivery.productId]??0)-held;
    if(delivery.id===candidate.id&&first){stockAvailable=held;first=false;}
    let fromStock=held,qualitySum=0;
    for(const lot of qualityLots){if(lot.productId!==delivery.productId||fromStock<=0)continue;const qty=Math.min(fromStock,lot.qty);qualitySum+=qty*lot.quality;lot.qty-=qty;fromStock-=qty;}
    const missing=delivery.qty-held;
    if(delivery.id===candidate.id&&delivery.qty>0)projectedQuality=Math.min(projectedQuality,(qualitySum+missing*plantQuality(state))/delivery.qty);
    const p=state.products.find(p=>p.id===delivery.productId);
    if(missing>0&&(!p?.unlocked||(state.workforce?.mode!=='ordens'&&!p.active)))productionBlocked=true;
    if(state.workforce?.mode==='ordens'){
      if(missing>(orders[delivery.productId]??0))productionBlocked=true;
      orders[delivery.productId]=Math.max(0,(orders[delivery.productId]??0)-missing);
    }
    usedWork+=missing*(p?.machineLoad??1);
    const capacity=reservedWorkUntil(state,delivery.day);
    share=Math.max(share,usedWork<=1e-8?0:capacity>0?usedWork/capacity:Infinity);
    if((usedWork>capacity+1e-8||productionBlocked)&&bottleneckDay===null)bottleneckDay=delivery.day;
  }
  const impossible=bottleneckDay!==null;
  if(!Number.isFinite(projectedQuality))projectedQuality=plantQuality(state);
  const qualityOk=projectedQuality-contract.qualityRequired;
  const material=product?.bom.reduce((n,line)=>{
    const held=state.stock.find(l=>l.itemId===line.itemId);
    return n+line.qty*(held&&held.qty>0?held.avgCost:itemModel(line.itemId).unitCost);
  },0)??0;
  const marginPerUnit=contract.pricePerUnit-material;
  let blockingReason:string|null=null;
  if(!product)blockingReason='Produto fora do catálogo.';
  else if(duplicated)blockingReason='Este cliente já tem um contrato em andamento.';
  else if(exclusivityConflict)blockingReason='A exclusividade deste produto conflita com outro contrato ativo. Conclua-o antes de assinar.';
  else if(productionBlocked)blockingReason=state.workforce?.mode==='ordens'
    ?'As ordens abertas e o estoque não cobrem as entregas. Abra ordens para as peças que faltam ou ative a produção automática.'
    :'Ative a produção dos produtos que faltam para cobrir as entregas.';
  else if(impossible)blockingReason=`Falta capacidade reservada até o dia ${bottleneckDay}, considerando estoque, turnos e contratos assinados. Reduza o volume, aumente o prazo ou a reserva em Vendas.`;
  const warnings:string[]=[];
  if(qualityOk<0)warnings.push(`Acabamento projetado dos lotes ${projectedQuality.toFixed(0)}; exigido ${contract.qualityRequired}. Há risco de desconto no pagamento.`);
  if(marginPerUnit<=0)warnings.push('O preço não cobre o material da peça.');
  const reason=blockingReason??warnings[0]??null;
  const score=clamp(45+(marginPerUnit/Math.max(1,contract.pricePerUnit))*55+clamp(qualityOk,-20,12)*.9+(share<.7?12:share<=1?4:-25),0,100);
  return {needPerDay,duplicated,impossible,availablePerDay,committedPerDay,share,qualityOk,marginPerUnit,score,viable:reason===null,reason,blockingReason,warnings,firstDueDay,stockAvailable,bottleneckDay};
}
export function evaluateNegotiatedContract(state:GameState,contract:Contract,terms:NegotiableTerms){
  const product=state.products.find(p=>p.id===contract.productId);
  const price=product?priceForTerms(state,product,contract.kind,terms,contract.proposed,contract.clientId):0;
  const deal=negotiate(state,contract.proposed,terms);
  const fit=proposalFit(state,{...contract,...terms,pricePerUnit:price});
  const blockingReason=!deal.accepted?'O cliente não aceita estes ajustes. Confira os limites e o custo de negociação.':fit.blockingReason;
  return {price,deal,fit,blockingReason};
}

/** Produtos travados no balcão por um contrato de exclusividade ativo. */
export function exclusiveProductIds(state: GameState): string[] {
  return state.contracts
    .filter((c) => needsDispatch(state,c) && contractKind(c.kind).blocksCounterSales)
    .map((c) => c.productId);
}
