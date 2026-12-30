import {inspectBatch, pending, recordBatch} from './engineering'
import {initCareer,recordCareer} from './achievements'
import { scheduled, dayOff,commercial, regularHours, onPost } from './schedule';
import {reconcileAssignments,restorePosts} from './assignments'
import {administer} from './administration'
import {fits,outputRoom,billableStorage} from './warehouse'
import {refill,stored,withdraw,reconcile} from './kanban'
import {preparePeople,finishPeople,departure} from './people'
import {review,adjustPay,climateRisk} from './retention'
import {ensure, effective, seed} from './attributes'
import {availableCash} from './selectors';
import {handlingCycles,beginMoves,finishMoves,schedule,waitFor,manifest,staged} from './movement';
// Motor da simulação. Uma chamada de `tick` = uma hora de jogo.
// Função pura: recebe o estado, devolve um estado novo. Nada de DOM aqui.

import { allocateFinishedLots, needsDispatch, migrateDispatches, receiveFinished, withdrawFinished, counterStock, contractStock, syncFinishedLots } from './finished-goods';
import { overtimeActive, openOrders, orderNeed, creditOrders, requestOvertime } from './workforce';
import { blueprint, productFromBlueprint } from './blueprints';
import { DAYS_PER_MONTH, dateLabel } from './calendar';
import { recordClientEvent } from './clients';
import {
  ITEM_MODELS,
  HOURS_PER_DAY,
  NIGHT_WAGE_MULTIPLIER,
  SPOT_FREIGHT_PER_UNIT,
  STORAGE_COST_PER_POINT,
  equipmentModel,
  initiative as initiativeById,
  itemModel,
  market as marketById,
  roleModel,
  technology,
  toolModel,
} from './content';
import {
  contractKind,
  contractPenalty,
  generateProposals,
  negotiate,
  evaluateNegotiatedContract,
  priceForTerms,
  proposalFit,
} from './contracts';
import {
  NEGOTIATES_FROM,
  commitCeiling,
  delegateFor,
  fatigueCeiling,
  isDelegated,
  maintenanceThreshold,
  proposalStandard,
  purchaseCoverDays,
  slipChance,
  toolSwapThreshold,
} from './delegation';
import {
  CREDIT_UNLOCK_DAY,
  EQUITY_UNLOCK_DAY,
  INVESTORS,
  LENDERS,
  creditLimit,
  installmentBreakdown,
  installmentFor,
  investorModel,
  investorOffer,
  missingForInvestor,
  missingForLender,
} from './finance';
import { QUIT_PATIENCE, QUIT_THRESHOLD, moraleReport } from './morale';
import {
  DOWN_PAYMENT,
  PROPERTY_RATE,
  PROPERTY_TERMS,
  dailyRent,
  downPaymentFor,
  effectiveLeadTime,
  financedAmount,
  logisticsProfile,
  missingForPropertyCredit,
  occupies,
  propertyModel,
  rentDeposit,
} from './properties';
import { regionModel } from './regions';
import { receptionPool } from './candidates';
import { reputationReport, reputationStep, reputationTier } from './reputation';
import { uid,draw } from './rng';
import {
  activeProducts,
  averageMorale,
  canRelease,
  clamp,
  dailyOutputEstimate,
  dayOf,
  demandFor, counterPrice,
  equipmentReport,
  finishedTotal,
  clockLabel, isDayShift, isRunningNow,
  plantQuality,
  techEffects,
  unitMaterialCost,
} from './selectors';
import type {
  Equipment,
  GameEvent,
  GameState,
  LedgerCategory,
  LedgerFlow,
  EventTone,
  NegotiableTerms,
  Product,
  Shipment,
} from './types';

// Os ids do motor passam pelo mesmo gerador do resto do jogo. Antes havia um
// contador de módulo próprio que reiniciava em 1 a cada recarga da página: um
// save carregado voltava a emitir `ev-1`, `led-1`, e as chaves do React
// colidiam com o histórico que já estava na tela.
const nextId = uid;

// -------------------------------------------------------------- Utilitários

type Shortage = {itemId:string;product:string;hour:number;arrival?:number};
type Projection = {usage:Record<string,number>; risks:Shortage[]};
const simulations=new WeakMap<GameState,Projection>();
export const atHour=(hour:number)=>closingDate(dayOf(hour))+' · '+clockLabel(hour);

// Run the same scheduling, fractional work and sales on a disposable copy.
// Assume sufficient inputs for planned demand, but track real receipts separately.
export function forecast(state:GameState){
  const plan:Projection={usage:{},risks:[]};
  const incoming=state.shipments.filter(s=>s.kind==='recebimento'&&s.status==='em_transito')
    .sort((a,b)=>a.arrivesAtHour-b.arrivesAtHour);
  const sim=structuredClone({...state,ledger:[],events:[],shipments:state.shipments.filter(s=>s.status==="em_transito"),history:[]});
  simulations.set(sim,plan);
  for(let i=1;i<=24;i++){
    sim.hour++;
    preparePeople(sim);beginMoves(sim);
    for(const s of sim.shipments){
      if(s.status!=='em_transito'||s.arrivesAtHour>sim.hour)continue;
      if(s.kind==='recebimento'&&!unload(sim,s))continue;
      s.status='concluido';
      if(s.kind==='entrega'){
        const c=sim.contracts.find(c=>c.id===s.contractId);
        if(c&&++c.deliveriesDone===c.deliveriesTotal)c.status='concluido';
      }
    }
    processProduction(sim);
    processSpotSales(sim);
    finishMoves(sim);finishPeople(sim);applyStockLoss(sim);
  }
  return {...plan,incoming};
}

export function checkSupply(state:GameState){
  const team=state.employees.filter(e=>e.role==='almoxarife'||e.role==='supervisor'||(e.role==='operador'&&e.station))
    .map(e=>({name:e.name,score:e.skill*(1-e.fatigue/250)*(.8+e.morale/500)+Math.min(15,(dayOf(state.hour)-e.hiredDay)/3)}))
    .sort((a,b)=>b.score-a.score)[0];
  state.supplyNotices=[];
  if(!team){state.supplyAlerts=[];return;}
  const horizon=Math.min(24,4+Math.round(team.score/5));
  const {risks}=forecast(state);
  const previous=state.supplyAlerts??[];
  state.supplyAlerts=[];
  for(const r of risks){
    const key=r.product+'/'+r.itemId;
    if(!previous.includes(key)&&r.hour-state.hour>horizon)continue;
    state.supplyAlerts.push(key);
    const item=itemModel(r.itemId);
    const timing=state.blockedInputs?.includes(item.name)
      ? 'está com a linha bloqueada'
      : `pode ter produção reduzida ou parar em ${atHour(r.hour)}`;
    const message=`${team.name} · ${r.product} ${timing} por falta de ${item.name}. ${r.arrival?'Reposição em '+atHour(r.arrival):'Sem compra em trânsito'}.`;
    state.supplyNotices.push(message);
    if(!previous.includes(key))pushEvent(state,message,'alerta');
  }
}

export function pushEvent(
  state: GameState,
  message: string,
  tone: EventTone = 'info',
): void {
  if(simulations.has(state))return;
  const event: GameEvent = {
    id: nextId('ev'),
    day: dayOf(state.hour),
    hour: state.hour % HOURS_PER_DAY,
    tone,
    message,
  };
  state.events = [event, ...state.events].slice(0, 60);
}

import {stage,losses} from './licensing'
import {accrue,book,closeDue,range,outlook,type Group} from './closing'
import {shortDate as closingDate} from './calendar'
// The hourly simulation ending at midnight belongs to the day just completed.
// Cash paid at that boundary is dated 00h of the new calendar day.
const endingDay=new WeakSet<GameState>()
export function provision(state:GameState,category:Group|'venda',description:string,amount:number){
  if(simulations.has(state)||Math.abs(amount)<.005)return
  accrue(state,category,amount)
  post(state,category,description,amount,'resultado')
}
function settle(state:GameState){
  const rows=closeDue(state)
  if(!rows.length)return
  let income=0,cost=0
  for(const row of rows){
    const detail=range(row)+' · '+row.owner
    if(row.sales)post(state,'venda','Balcão · '+detail,row.sales,'caixa')
    if(row.cost)post(state,row.group,detail,-row.cost,'caixa')
    income+=row.sales;cost+=row.cost
  }
  const manager=rows.find(r=>r.owner!=='Direção')
  pushEvent(state,`Fechamento de ${closingDate(dayOf(state.hour))} · Entradas ${formatBRL(income)} · Saídas ${formatBRL(cost)}.`+(manager?' Conferência de despesas por '+manager.owner+'.':''),state.cash<0?'alerta':'info')
}
export function post(
  state: GameState,
  category: LedgerCategory,
  description: string,
  amount: number,
  flow: LedgerFlow = 'ambos',
): void {
  if(simulations.has(state))return;
  if (Math.abs(amount) < 0.005) return;
  // Lançamentos de resultado podem ser custos já pagos ou valores a liquidar.
  if (flow !== 'resultado') state.cash += amount;
  const entryHour=endingDay.has(state)&&flow==='resultado'?state.hour-1:state.hour
  state.ledger.push({
    id: nextId('led'),
    day: dayOf(entryHour),
    hour: entryHour % HOURS_PER_DAY,
    category,
    description,
    amount,
    flow,
  });
  // O razão cresce sem limite ao longo da partida; mantemos 30 dias de detalhe.
  const cutoff = dayOf(state.hour) - 30;
  if (state.ledger.length > 4000) {
    state.ledger = state.ledger.filter((e) => e.day >= cutoff);
  }
  // Comprar material é troca de dinheiro por estoque, não despesa do dia:
  // fica de fora do resultado até a peça ser realmente produzida.
  if (flow === 'caixa') return;
  if (amount > 0) state.today.revenue += amount;
  else state.today.expenses += -amount;
}

function consumeStock(state: GameState, itemId: string, qty: number): void {
  const line = state.stock.find((s) => s.itemId === itemId);
  if (!line) return;
  line.qty = Math.max(0, line.qty - qty);
}

export function receiveStock(
  state: GameState,
  itemId: string,
  qty: number,
  unitCost: number,
): void {
  const line = state.stock.find((s) => s.itemId === itemId);
  if (line) {
    const total = line.qty + qty;
    line.avgCost = total > 0 ? (line.qty * line.avgCost + qty * unitCost) / total : unitCost;
    line.qty = total;
  } else {
    state.stock.push({
      itemId,
      qty,
      avgCost: unitCost,
      reorderPoint: 0,
      autoReorder: false,
      autoReorderQty: itemModel(itemId).suggestedOrder,
    });
  }
}

function releaseBatch(state: GameState, id: string, units: number, quality: number) {
  if (!units) return;
  const before = finishedTotal(state);
  state.finishedQuality = (before * state.finishedQuality + units * quality) / (before + units);
  receiveFinished(state, id, units, quality);
  creditOrders(state, id, units);
  if (!state.totalProduced)
    pushEvent(state, 'Primeira produção concluída! ' + units + (units === 1 ? ' peça aprovada.' : ' peças aprovadas.'), 'sucesso');
  state.today.produced += units;
  state.totalProduced += units;
}

/** Frete por peça da transportadora, corrigido pela distância da operação. */
export const spotFreight = (state: GameState): number =>
  SPOT_FREIGHT_PER_UNIT * logisticsProfile(state).freightFactor;

/**
 * A máquina só roda nesta hora se estiver ligada e se a hora couber no turno
 * escolhido. Fora do horário comercial, só roda quem tem turno da noite ligado.
 */
export const runningNow = isRunningNow;

/** Quantidade do item já paga e ainda a caminho. */
export const incomingQty = (state: GameState, itemId: string): number =>
  state.shipments
    .filter((s) => s.kind === 'recebimento' && s.itemId === itemId && s.status === 'em_transito')
    .reduce((sum, s) => sum + s.qty, 0);

/**
 * Emite um pedido de compra. Usado tanto pelo botão da estação Estoque quanto
 * pela reposição automática, para que as duas sigam exatamente as mesmas regras.
 */
export function orderStock(
  state: GameState,
  itemId: string,
  qty: number,
  auto = false,
): boolean {
  const model = itemModel(itemId);
  if(!ITEM_MODELS.some(item=>item.itemId===itemId))return false;
  const units = Math.max(1, Math.round(qty));
  const cost = units * model.unitCost;

  if (!Number.isFinite(qty) || qty <= 0) return false;
  if (auto && availableCash(state) - cost < (state.autoReorderCashFloor ?? 5000)) {
    if (!state.events.some(e=>e.hour===state.hour&&e.message.includes(`Reserva de caixa: ${model.name}`)))
      pushEvent(state, `Reserva de caixa: ${model.name} não foi reposto. O pedido custa ${formatBRL(cost)} e deve restar ${formatBRL(state.autoReorderCashFloor ?? 5000)}.`, 'alerta');
    return false;
  }
  if (availableCash(state) < cost) {
    pushEvent(
      state,
      auto
        ? `Reposição automática de ${model.name} não saiu: faltam ${(cost - availableCash(state)).toFixed(2)} no caixa.`
        : `Caixa insuficiente para pedir ${model.name}: faltam ${(cost - availableCash(state)).toFixed(2)}.`,
      'erro',
    );
    return false;
  }

  // O espaço precisa contar o que já foi comprado e ainda está na estrada:
  // sem isso dava para emitir cinco pedidos seguidos que, juntos, não cabiam
  // no galpão — e a carga chegava para um depósito lotado.
  if (!fits(state,itemId,units)) {
    pushEvent(
      state,
      `Pedido de ${model.name} recusado: não cabe no almoxarifado somando o que já está a caminho. ` +
        'Amplie o espaço ou espere consumir o que já está lá.',
      'erro',
    );
    return false;
  }

  // O prazo do fornecedor depende de onde a fábrica está: material demora mais
  // para chegar a uma estrada vicinal do que a um condomínio logístico.
  const prazo = effectiveLeadTime(state, model.leadTimeDays);

  post(state, 'insumo', `Compra — ${units} ${model.unit} de ${model.name}`, -cost, 'caixa');
  state.shipments.push({
    id: nextId('shp'),
    kind: 'recebimento',
    description: `${units} ${model.unit} de ${model.name}`,
    itemId: model.itemId,
    qty: units,
    arrivesAtHour: state.hour + prazo * HOURS_PER_DAY,
    departedAtHour: state.hour,
    contractId: null,
    vehicleId: null,
    value: cost,
    status: 'em_transito',
  });
  pushEvent(
    state,
    `${auto ? 'Reposição automática' : 'Pedido'} de ${units} ${model.unit} de ${model.name}. ` +
      `Previsão de chegada em ${atHour(state.hour + prazo * HOURS_PER_DAY)}.`,
    auto ? 'info' : 'sucesso',
  );
  return true;
}

// -------------------------------------------------------------- Operações
//
// Tudo o que o jogador manda fazer e o piloto automático também: as duas vias
// chamam estas funções, para que delegar não afrouxe nenhuma regra. `actor`
// é o nome de quem tomou a decisão, quando não foi o jogador.

const by = (actor?: string) => (actor ? `${actor}: ` : '');

const formatBRL = (value: number) =>
  `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function startEquipment(state: GameState, equipmentId: string, actor?: string): boolean {
  const eq = state.equipment.find((e) => e.id === equipmentId);
  if (!eq) return false;
  const report = equipmentReport(state, eq);
  if (report.blocker) {
    if (!actor) {
      pushEvent(state, `Não foi possível ligar: ${report.blocker.toLowerCase()}.`, 'erro');
    }
    return false;
  }
  eq.status = 'operando';
  state.paused = false;
  pushEvent(state, `${by(actor)}${report.model.name} entrou em operação.`, 'sucesso');
  return true;
}

export function assignOperator(
  state: GameState,
  employeeId: string,
  equipmentId: string | null,
): boolean {
  const employee = state.employees.find((e) => e.id === employeeId);
  if (!employee || employee.role!=='operador') return false;
  const eq=state.equipment.find(q=>q.id===equipmentId);
  if(equipmentId!==null&&!eq)return false;
  if(eq){
    const model=equipmentModel(eq.modelId);
    if(!eq.operators.includes(employeeId)&&eq.operators.length>=model.operatorsRequired){
      pushEvent(state, model.name+' já tem a equipe completa.', 'alerta');
      return false;
    }
  }
  if(eq?.operators.includes(employeeId))return true;
  for(const machine of state.equipment){
    if(!machine.operators.includes(employeeId))continue;
    machine.operators=machine.operators.filter(id=>id!==employeeId);
    if(machine.operators.length<equipmentModel(machine.modelId).operatorsRequired&&machine.status==='operando')machine.status='parado';
  }
  if(state.postCovers)state.postCovers=state.postCovers.filter(c=>c.owner!==employeeId&&c.cover!==employeeId);
  employee.station=equipmentId;
  if(!eq)return true;
  eq.operators.push(employee.id);
  return true;
}

export function serviceEquipment(state: GameState, equipmentId: string, actor?: string): boolean {
  const eq = state.equipment.find((e) => e.id === equipmentId);
  if (!eq || eq.status === 'manutencao') return false;

  const model = equipmentModel(eq.modelId);
  const corrective = eq.status === 'quebrado';
  const lubricant = state.stock.find((s) => s.itemId === 'lubrificante');
  const hasLubricant = (lubricant?.qty ?? 0) >= 2;
  // Conserto custa o dobro; sem lubrificante no depósito há sobretaxa.
  const cost = model.maintenanceCost * (corrective ? 2 : 1) * (hasLubricant ? 1 : 1.35);

  if (availableCash(state) < cost) {
    pushEvent(
      state,
      actor
        ? `${actor} queria revisar ${model.name}, mas faltam ${(cost - availableCash(state)).toFixed(2)} no caixa.`
        : `Caixa insuficiente para a revisão: faltam ${(cost - availableCash(state)).toFixed(2)}.`,
      'erro',
    );
    return false;
  }

  const techFactor = !losses(state).maintenance ? 0.6 : 1;
  const hours = Math.max(2, Math.round((corrective ? 10 : 6) * techFactor));

  provision(state, 'manutencao', `${corrective ? 'Conserto' : 'Revisão'} — ${model.name}`, -cost);
  if (hasLubricant && lubricant) lubricant.qty -= 2;
  // Guardamos se estava produzindo, para religar sozinha ao terminar.
  eq.resumeAfterMaintenance = eq.status === 'operando';
  eq.status = 'manutencao';
  eq.maintenanceUntil = state.hour + hours;
  pushEvent(
    state,
    `${by(actor)}${model.name} entrou na oficina por ${hours}h. Volta zerada` +
      (eq.resumeAfterMaintenance ? ' e religa sozinha.' : '.') +
      (hasLubricant ? '' : ' Sem lubrificante no depósito, o serviço saiu 35% mais caro.'),
    'info',
  );
  return true;
}

export function replaceTool(state: GameState, toolId: string, actor?: string): boolean {
  const old = state.tools.find((t) => t.id === toolId);
  if (!old) return false;
  const model = toolModel(old.modelId);
  if (availableCash(state) < model.price) {
    if (!actor) {
      pushEvent(
        state,
        `Caixa insuficiente para repor ${model.name}: faltam ${(model.price - availableCash(state)).toFixed(2)}.`,
        'erro',
      );
    }
    return false;
  }

  post(state, 'investimento', `Ferramenta nova — ${model.name}`, -model.price);
  const host = old.installedOn;
  if (host) {
    const eq = state.equipment.find((e) => e.id === host);
    if (eq) eq.tools = eq.tools.filter((id) => id !== old.id);
  }
  state.tools = state.tools.filter((t) => t.id !== old.id);

  const fresh = { id: nextId('tool'), modelId: model.modelId, durability: 100, installedOn: host };
  state.tools.push(fresh);
  if (host) {
    const eq = state.equipment.find((e) => e.id === host);
    if (eq) eq.tools.push(fresh.id);
  }
  pushEvent(state, `${by(actor)}${model.name} trocada por uma nova.`, 'sucesso');
  return true;
}

export function hireCandidate(state: GameState, candidateId: string, actor?: string): boolean {
  const candidate = state.candidates.find((c) => c.id === candidateId);
  if (!candidate) return false;
  const role = roleModel(candidate.role);
  if (availableCash(state) < role.hiringCost) {
    if (!actor) {
      pushEvent(
        state,
        `Caixa insuficiente para contratar ${candidate.name}: faltam ${(role.hiringCost - availableCash(state)).toFixed(2)}.`,
        'erro',
      );
    }
    return false;
  }

  // Reputação abaixo do que a pessoa exige: ela ouve a proposta e recusa.
  if (state.reputation < candidate.requiresReputation) {
    pushEvent(
      state,
      `${candidate.name} recusou a proposta: só troca de emprego por fábrica com reputação ` +
        `${candidate.requiresReputation} ou mais (a sua é ${state.reputation.toFixed(0)}).`,
      'alerta',
    );
    return false;
  }

  provision(state, 'recrutamento', `Custo de admissão — ${candidate.name}`, -role.hiringCost);
  state.employees.push({
    id: nextId('emp'),
    name: candidate.name,
    role: candidate.role,
    skill: candidate.skill,
    morale: 70,
    fatigue: 0,
    wage: candidate.expectedWage,
    hiredDay: dayOf(state.hour),
    station: null,
    lowMoraleDays: 0,
  });
  ensure(state.employees[state.employees.length-1]);
  // A base de candidatos é finita: quem foi contratado sai da praça para sempre.
  state.hiredCandidateIds ??= [];
  if (!state.hiredCandidateIds.includes(candidate.id)) {
    state.hiredCandidateIds.push(candidate.id);
  }
  state.candidates = state.candidates.filter((c) => c.id !== candidate.id);
  pushEvent(
    state,
    `${by(actor)}Admissão de ${candidate.name} para ${role.name}.`,
    'sucesso',
  );
  return true;
}

/**
 * Assina uma proposta. É a mesma porta para o jogador e para o representante
 * comercial quando a mesa está delegada: mesma conta de preço, mesmo poder de
 * barganha, mesma multa. Delegar não afrouxa nenhuma regra.
 */
export function signContract(
  state: GameState,
  contractId: string,
  terms?: NegotiableTerms,
  actor?: string,
): boolean {
  const contract = state.contracts.find((c) => c.id === contractId);
  if (!contract || contract.status !== 'aberto') return false;
  const product = state.products.find((p) => p.id === contract.productId);
  if (!product) return false;

  // Um comprador por vez. Antes nada impedia assinar o mesmo cliente duas,
  // três vezes seguidas — a mesa era regenerada e ele reaparecia idêntico.
  if (state.contracts.some((c) => c.status === 'ativo' && c.clientId === contract.clientId)) {
    pushEvent(
      state,
      `${contract.client} já tem um contrato em andamento com a fábrica. ` +
        'Cumpra as entregas combinadas antes de fechar outro com o mesmo comprador.',
      'erro',
    );
    return false;
  }

  const wanted = terms ?? contract.proposed;

  const evaluation=evaluateNegotiatedContract(state,contract,wanted);
  if(evaluation.blockingReason){
    pushEvent(state,`${contract.client}: ${evaluation.blockingReason}`,'erro');
    return false;
  }

  contract.unitsPerDelivery = Math.max(1, Math.round(wanted.unitsPerDelivery));
  contract.intervalDays = Math.max(1, Math.round(wanted.intervalDays));
  contract.qualityRequired = clamp(Math.round(wanted.qualityRequired), 40, 99);
  contract.pricePerUnit = priceForTerms(
    state,
    product,
    contract.kind,
    {
      unitsPerDelivery: contract.unitsPerDelivery,
      intervalDays: contract.intervalDays,
      qualityRequired: contract.qualityRequired,
    },
    contract.proposed,
    contract.clientId,
  );
  contract.penalty = contractPenalty(
    contract.kind,
    contract.unitsPerDelivery,
    contract.pricePerUnit,
  );

  syncFinishedLots(state);
  contract.status = 'ativo';
  contract.lateDays = 0;
  contract.nextDueDay = dayOf(state.hour) + contract.intervalDays;
  contract.signedDay = dayOf(state.hour);
  contract.signedBy = actor ?? null;
  syncFinishedLots(state);

  // Fechar com um comprador dispensa os outros da rodada.
  state.contracts = state.contracts.filter((c) => c.status !== 'aberto' || c.id === contract.id);

  const mexeu =
    contract.unitsPerDelivery !== contract.proposed.unitsPerDelivery ||
    contract.intervalDays !== contract.proposed.intervalDays ||
    contract.qualityRequired !== contract.proposed.qualityRequired;

  pushEvent(
    state,
    `${by(actor)}Contrato ${mexeu ? 'renegociado e ' : ''}assinado com ${contract.client}: ` +
      `${contract.deliveriesTotal} entregas de ${contract.unitsPerDelivery} peças ` +
      `a ${formatBRL(contract.pricePerUnit)}/peça, uma a cada ${contract.intervalDays} dia(s).`,
    'sucesso',
  );
  return true;
}

/**
 * Contrata um financiamento. O dinheiro entra inteiro no caixa (não é receita:
 * é dívida) e a taxa de abertura vence no ciclo de taxas. A partir daí, parcela fixa todo
 * mês até quitar — tenha a fábrica vendido ou não.
 */
export function takeLoan(
  state: GameState,
  lenderId: string,
  principal: number,
  termMonths: number,
): boolean {
  const lender = LENDERS.find((l) => l.lenderId === lenderId);
  if (!lender) return false;

  const missing = missingForLender(state, lender);
  if (missing.length > 0) {
    pushEvent(state, `${lender.name} não libera a linha: falta ${missing.join(' · ')}.`, 'erro');
    return false;
  }

  const limit = creditLimit(state, lender);
  const amount = Math.round(principal);
  if (!Number.isFinite(limit) || !Number.isFinite(principal) || principal < 1000 || principal > limit || amount > limit) {
    pushEvent(state, `${lender.name} exige um valor a partir de R$ 1.000 dentro do limite disponível.`, 'erro');
    return false;
  }
  if (!lender.terms.includes(termMonths)) {
    pushEvent(state, `${lender.name} não trabalha com prazo de ${termMonths} meses.`, 'erro');
    return false;
  }

  const fee = amount * lender.openingFee;
  const installment = installmentFor(amount, lender.monthlyRate, termMonths);

  post(state, 'emprestimo', `Crédito liberado — ${lender.name}`, amount, 'caixa');
  provision(state, 'taxas', `Taxa de abertura — ${lender.name}`, -fee);

  state.loans.push({
    id: nextId('loan'),
    lenderId: lender.lenderId,
    lender: lender.name,
    principal: amount,
    outstanding: amount,
    monthlyRate: lender.monthlyRate,
    termMonths,
    installmentsPaid: 0,
    installment,
    nextPaymentDay: dayOf(state.hour) + DAYS_PER_MONTH,
    startDay: dayOf(state.hour),
    lateInstallments: 0,
    status: 'ativo',
  });

  pushEvent(
    state,
    `${lender.name} liberou ${formatBRL(amount)}. Serão ${termMonths} parcelas de ` +
      `${formatBRL(installment)}, a primeira em ${closingDate(dayOf(state.hour)+DAYS_PER_MONTH)}. ` +
      `Taxa de abertura de ${formatBRL(fee)} no próximo fechamento de taxas.`,
    'sucesso',
  );
  return true;
}

/** Quita um financiamento antes do prazo, pagando o saldo devedor à vista. */
export function settleLoan(state: GameState, loanId: string): boolean {
  const loan = state.loans.find((l) => l.id === loanId);
  if (!loan || loan.status === 'quitado') return false;

  const payoff = loan.outstanding;
  if (availableCash(state) < payoff) {
    pushEvent(
      state,
      `Quitar ${loan.lender} custa ${formatBRL(payoff)} à vista e faltam ` +
        `${formatBRL(payoff - availableCash(state))} no caixa.`,
      'erro',
    );
    return false;
  }

  post(state, 'emprestimo', `Quitação antecipada — ${loan.lender}`, -payoff, 'caixa');
  loan.outstanding = 0;
  loan.status = 'quitado';
  state.loans = state.loans.filter((l) => l.id !== loan.id);
  pushEvent(
    state,
    `${loan.lender} quitado por ${formatBRL(payoff)}. Sem mais parcelas e sem mais juros.`,
    'sucesso',
  );
  return true;
}

/**
 * Aceita a entrada de um investidor. Diferente do empréstimo, isto não se paga
 * de volta: o dinheiro entra e uma fatia da empresa sai — junto com uma fatia
 * do resultado de todo dia que fechar no azul, daqui até o fim da partida.
 */
export function acceptInvestor(state: GameState, investorId: string): boolean {
  const investor = INVESTORS.find((i) => i.investorId === investorId);
  if (!investor) return false;

  const missing = missingForInvestor(state, investor);
  if (missing.length > 0) {
    pushEvent(state, `${investor.name} não avança: falta ${missing.join(' · ')}.`, 'erro');
    return false;
  }

  const offer = investorOffer(state, investor);
  if (offer.amount <= 0 || offer.equity <= 0) {
    pushEvent(state, `${investor.name} não fez oferta: não há fatia disponível para vender.`, 'erro');
    return false;
  }

  post(state, 'aporte', `Aporte de capital — ${investor.name}`, offer.amount, 'caixa');
  state.shareholders.push({
    investorId: investor.investorId,
    name: investor.name,
    equity: offer.equity,
    invested: offer.amount,
    enteredDay: dayOf(state.hour),
    dividendsPaid: 0,
  });
  state.founderEquity = offer.founderAfter;
  state.reputation = clamp(state.reputation + 2.5, 0, 100);

  pushEvent(
    state,
    `${investor.name} entrou no capital: ${formatBRL(offer.amount)} por ` +
      `${(offer.equity * 100).toFixed(0)}% da empresa, avaliada em ` +
      `${formatBRL(offer.pricedValuation)}. Você fica com ` +
      `${(offer.founderAfter * 100).toFixed(0)}%. ${investor.demands}`,
    'sucesso',
  );
  return true;
}

// ------------------------------------------------------------------ Imóveis

/** Registra a unidade no estado e conta ao jogador o que mudou na operação. */
function occupy(
  state: GameState,
  propertyId: string,
  tenure: 'alugado' | 'financiado' | 'proprio',
  loanId: string | null,
  resumo: string,
): void {
  const model = propertyModel(propertyId);
  const region = regionModel(model.region);

  state.properties.push({
    id: nextId('imv'),
    propertyId,
    tenure,
    acquiredDay: dayOf(state.hour),
    loanId,
  });

  pushEvent(
    state,
    propertyId.startsWith("lote-") ? model.name+" liberado. Escolha um projeto ou desenhe a planta para instalar vagas e racks." :
    `${model.name} (${region.short}) entrou na operação: ${resumo} ` +
      `Mais ${model.capacity} pontos de armazenagem e ${model.machineSlots} vaga(s) de máquina. ` +
      `Efeito na logística: ${region.logistics}.`,
    'sucesso',
  );
}

/** Recusa quando a unidade já é ocupada ou não está no mercado. */
function propertyAvailable(state: GameState, propertyId: string): boolean {
  const model = propertyModel(propertyId);
  if (!model.acquirable) {
    pushEvent(state, `${model.name} não está no mercado.`, 'erro');
    return false;
  }
  if (occupies(state, propertyId)) {
    pushEvent(state, `A fábrica já ocupa ${model.name}.`, 'erro');
    return false;
  }
  return true;
}

/** Loca uma unidade. Entra rápido, cobra todo mês e nunca vira sua. */
export function rentProperty(state: GameState, propertyId: string): boolean {
  if (!propertyAvailable(state, propertyId)) return false;
  const model = propertyModel(propertyId);
  const caucao = rentDeposit(model);

  if (availableCash(state) < caucao) {
    pushEvent(
      state,
      `A caução de ${model.name} é de ${formatBRL(caucao)} (um mês adiantado) e faltam ` +
        `${formatBRL(caucao - availableCash(state))} no caixa.`,
      'erro',
    );
    return false;
  }

  post(state, 'aluguel', `Caução — ${model.name}`, -caucao);
  occupy(
    state,
    propertyId,
    'alugado',
    null,
    `${formatBRL(model.monthlyRent)} por mês, caução de um mês paga na assinatura.`,
  );
  return true;
}

/** Compra à vista: caro agora, sem mensalidade nenhuma depois. */
export function buyProperty(state: GameState, propertyId: string): boolean {
  if (!propertyAvailable(state, propertyId)) return false;
  const model = propertyModel(propertyId);

  if (availableCash(state) < model.price) {
    pushEvent(
      state,
      `${model.name} custa ${formatBRL(model.price)} à vista e faltam ` +
        `${formatBRL(model.price - availableCash(state))} no caixa.`,
      'erro',
    );
    return false;
  }

  post(state, 'investimento', `Aquisição de imóvel — ${model.name}`, -model.price);
  occupy(state, propertyId, 'proprio', null, 'comprado à vista, sem mensalidade.');
  return true;
}

/**
 * Financia a unidade: 20% de entrada e o resto em parcela mensal, pelo mesmo
 * sistema Price do capital de giro — só que com juro menor, porque o imóvel
 * fica em garantia. Abre com 90 dias de operação.
 */
export function financePropertyPurchase(
  state: GameState,
  propertyId: string,
  termMonths: number,
): boolean {
  if (!propertyAvailable(state, propertyId)) return false;

  const falta = missingForPropertyCredit(state);
  if (falta.length > 0) {
    pushEvent(
      state,
      `O crédito imobiliário ainda não atende esta fábrica: falta ${falta.join(' · ')}.`,
      'erro',
    );
    return false;
  }
  if (!PROPERTY_TERMS.includes(termMonths)) {
    pushEvent(state, `O crédito imobiliário não trabalha com prazo de ${termMonths} meses.`, 'erro');
    return false;
  }

  const model = propertyModel(propertyId);
  const entrada = downPaymentFor(model);
  if (availableCash(state) < entrada) {
    pushEvent(
      state,
      `A entrada de ${model.name} é de ${formatBRL(entrada)} (${(DOWN_PAYMENT * 100).toFixed(0)}% do valor) ` +
        `e faltam ${formatBRL(entrada - availableCash(state))} no caixa.`,
      'erro',
    );
    return false;
  }

  const principal = financedAmount(model);
  const installment = installmentFor(principal, PROPERTY_RATE, termMonths);
  const loanId = nextId('loan');

  post(state, 'investimento', `Entrada do imóvel — ${model.name}`, -entrada);
  state.loans.push({
    id: loanId,
    lenderId: 'imobiliario',
    lender: `Crédito imobiliário — ${model.name}`,
    principal,
    outstanding: principal,
    monthlyRate: PROPERTY_RATE,
    termMonths,
    installmentsPaid: 0,
    installment,
    nextPaymentDay: dayOf(state.hour) + DAYS_PER_MONTH,
    startDay: dayOf(state.hour),
    lateInstallments: 0,
    status: 'ativo',
  });

  occupy(
    state,
    propertyId,
    'financiado',
    loanId,
    `entrada de ${formatBRL(entrada)} e ${termMonths} parcelas de ${formatBRL(installment)}.`,
  );
  return true;
}

/** Devolve uma unidade locada e encerra a mensalidade. */
export function releaseProperty(state: GameState, unitId: string): boolean {
  const unit = state.properties.find((p) => p.id === unitId);
  if (!unit) return false;

  const impedimento = canRelease(state, unit);
  if (impedimento) {
    pushEvent(state, `Não dá para devolver esta unidade: ${impedimento}`, 'erro');
    return false;
  }

  const model = propertyModel(unit.propertyId);
  state.properties = state.properties.filter((p) => p.id !== unitId);
  pushEvent(
    state,
    `${model.name} devolvido. A fábrica deixa de pagar ${formatBRL(model.monthlyRent)} por mês ` +
      `e perde ${model.capacity} pontos de armazenagem.`,
    'info',
  );
  return true;
}

// -------------------------------------------------------------- Recebimentos

// Forecast and live receipts must pass the same capacity and staffing checks.
function unload(state:GameState, shipment:Shipment){
  const {itemId,qty}=shipment;
  const product=itemId.startsWith('bem:')?state.products.find(p=>p.id===itemId.slice(4)):undefined;
  const material=ITEM_MODELS.find(i=>i.itemId===itemId);
  const task={job:'recebimento' as const,stops:handlingCycles(qty),key:shipment.id,label:product?.name??material?.name??itemId,unit:material?.unit??'un.',qty};
  if((!product&&!material)||!Number.isFinite(qty)||qty<=0||(product&&!Number.isSafeInteger(qty))){
    waitFor(state,task,'Carga inválida');return false;
  }
  if(!fits(state,itemId,qty,false)){
    waitFor(state,task,product?'Porta-pallets sem espaço':'Almoxarifado sem espaço');return false;
  }
  if(!schedule(state,[task]))return false;
  if(product){
    syncFinishedLots(state);
    const quality=shipment.quality??state.finishedQuality;
    const previous=finishedTotal(state);
    state.finishedQuality=(previous*state.finishedQuality+qty*quality)/(previous+qty);
    state.finishedLots!.push({id:'MP-'+shipment.id,source:'mercado',productId:product.id,createdHour:state.hour,qty,quality});
    state.finishedGoods[product.id]=(state.finishedGoods[product.id]??0)+qty;
    syncFinishedLots(state);
  }else receiveStock(state,itemId,qty,shipment.value/qty);
  return {name:task.label,unit:material?.unit??'un.'};
}

function processShipments(state: GameState): void {
  const arrivals=[...state.shipments].sort((a,b)=>a.arrivesAtHour-b.arrivesAtHour);
  for (const shipment of arrivals) {
    if (shipment.status !== 'em_transito') continue;
    if (state.hour < shipment.arrivesAtHour) continue;

    if (shipment.kind === 'recebimento') {
      const model=unload(state,shipment);
      if(!model)continue;
      shipment.status = 'concluido';
      pushEvent(
        state,
        `Chegou: ${shipment.qty.toFixed(0)} ${model.unit} de ${model.name} já estão no depósito.`,
        'sucesso',
      );
    } else {
      const contract = state.contracts.find((c) => c.id === shipment.contractId);
      let value = shipment.value;
      // O acabamento que vale é o do lote NO DIA DO DESPACHO, gravado na carga.
      // Antes a glosa usava a qualidade da fábrica no momento da chegada: uma
      // revisão feita enquanto o caminhão rodava salvava a nota de um lote ruim,
      // e uma máquina que se desgastou punia um lote que tinha saído perfeito.
      const despachada = shipment.quality ?? state.finishedQuality;
      if (contract && despachada > 0 && despachada < contract.qualityRequired) {
        // Glosa proporcional ao desvio de qualidade acordado.
        const gap = (contract.qualityRequired - despachada) / contract.qualityRequired;
        value *= Math.max(0.5, 1 - gap * 1.5);
        pushEvent(
          state,
          `${contract.client} descontou do pagamento: o acabamento entregue foi ` +
            `${despachada.toFixed(0)} e o combinado era ${contract.qualityRequired}.`,
          'alerta',
        );
        state.deliveryRecord.belowQuality += 1;
        state.reputation = clamp(state.reputation - 1.5, 0, 100);
      }
      if (contract) {
        recordClientEvent(state, contract.clientId, {
          billed: value,
          lastDeliveryDay: dayOf(state.hour),
        });
      }
      const settlement = contract ? contractKind(contract.kind).settlementDays : undefined;
      if (contract && settlement) {
        // Consignação: a carga chega, mas o cliente só paga depois de revender.
        state.receivables.push({
          id: nextId('rec'),
          client: contract.client,
          description: shipment.description,
          amount: value,
          dueDay: dayOf(state.hour) + settlement,
        });
        pushEvent(
          state,
          `${contract.client} recebeu a carga em consignação. ${formatBRL(value)} entram em ` +
            `${closingDate(dayOf(state.hour) + settlement)} — até lá o dinheiro é seu só no papel.`,
          'alerta',
        );
      } else {
        post(state, 'contrato', `Entrega concluída — ${shipment.description}`, value);
      }
      shipment.status = 'concluido';
      if(contract&&shipment.pendingReceipt){
        shipment.pendingReceipt=false;
        contract.deliveriesDone++;
        if(!shipment.dispatchedLate)state.deliveryRecord.onTime++;
        if(contract.status==='ativo'&&contract.deliveriesDone===contract.deliveriesTotal){
          contract.status='concluido';
          state.contractsCompleted++;
          recordClientEvent(state,contract.clientId,{contractsDone:1});
          state.reputation=clamp(state.reputation+1.2,0,100);
          pushEvent(state,`Contrato com ${contract.client} cumprido.`,'sucesso');
        }
      }
      if (shipment.vehicleId) {
        const vehicle = state.vehicles.find((v) => v.id === shipment.vehicleId);
        if (vehicle) vehicle.status = 'disponivel';
      }
      // Reconhecimento imediato pequeno: quem carrega a reputação no longo prazo
      // é o fator de pontualidade, e o alvo dele já conta esta entrega. Bônus
      // grandes aqui faziam a reputação viver muito acima do próprio alvo — o
      // cartão dizia "caminhando para 48" com o número parado em 62.
      state.reputation = clamp(state.reputation + 0.25, 0, 100);
      pushEvent(state, `Entrega concluída: ${shipment.description}.`, 'sucesso');
    }
  }
  // Mantém apenas o histórico recente de cargas concluídas.
  const keepFrom = state.hour - HOURS_PER_DAY * 10;
  state.shipments = state.shipments.filter(
    (s) => s.status === 'em_transito' || s.arrivesAtHour >= keepFrom,
  );
}

// -------------------------------------------------------------- Produção

function processProduction(state: GameState): void {
  const plan=simulations.get(state);
  state.blockedInputs=[];
  state.workingEquipment=[];
  state.machineProducts={};
  const capacityByMachine:{id:string;left:number;capacity:number;name:string}[]=[];
  const products = state.workforce?.mode === 'ordens' ? state.products.filter(p=>p.unlocked&&orderNeed(state,p.id)>0) : activeProducts(state);


  const tech = techEffects(state);
  const waste=losses(state)
  const saving = (1 - tech.materialSaving)*(1+waste.scrap);
  state.productionMaterialFactor = saving;

  let capacityBudget = 0;

  for (const eq of state.equipment) {
    if (eq.status === 'manutencao' && eq.maintenanceUntil !== null && state.hour >= eq.maintenanceUntil) {
      // Se a máquina estava rodando quando a ordem foi aberta, ela volta sozinha:
      // esquecer de religar custava um dia inteiro de folha sem produção.
      const resume = eq.resumeAfterMaintenance;
      eq.status = resume ? 'operando' : 'parado';
      eq.resumeAfterMaintenance = false;
      eq.maintenanceUntil = null;
      eq.integrity = 100;
      pushEvent(
        state,
        `${equipmentModel(eq.modelId).name}: manutenção concluída, máquina como nova. ` +
          (resume ? 'Voltou a produzir.' : 'Ligue quando quiser retomar.'),
        'sucesso',
      );
    }
    if ((!products.length && !Object.values(state.engineering ?? {}).some(log => pending(log))) || !runningNow(state, eq) || state.employees.some(e=>(e.life?.pause||e.life?.training)&&eq.operators.includes(e.id))) continue;

    const report = equipmentReport(state, eq);
    if (report.blocker) {
      eq.status = 'parado';
      pushEvent(state, `${report.model.name} parou — ${report.blocker.toLowerCase()}.`, 'alerta');
      continue;
    }

    capacityBudget += report.capacity;
    eq.hoursRun += 1;
    eq.integrity = clamp(eq.integrity - report.wearPerHour, 0, 100);
    provision(state, 'energia', `Conta de luz — ${report.model.name}`, -report.energyPerHour*waste.power);

    for (const id of eq.tools) {
      const tool = state.tools.find((t) => t.id === id);
      if (!tool || tool.durability <= 0) continue;
      tool.durability = clamp(tool.durability - toolModel(tool.modelId).wearPerHour, 0, 100);
      if (tool.durability <= 0) {
        pushEvent(
          state,
          `${toolModel(tool.modelId).name} chegou ao fim da vida e não ajuda mais em nada. ` +
            'Troque por uma nova na estação Produção.',
          'alerta',
        );
      }
    }

    if (!plan && eq.integrity < 20 && draw() < (20 - eq.integrity) / 380) {
      eq.status = 'quebrado';
      capacityBudget -= report.capacity;
      pushEvent(
        state,
        `${report.model.name} QUEBROU e parou de produzir. Só volta depois do conserto, ` +
          'que custa o dobro de uma revisão feita a tempo.',
        'erro',
      );
    }
    if(eq.status==='operando')capacityByMachine.push({id:eq.id,left:report.capacity,capacity:report.capacity,name:report.model.name});
  }

  if (capacityBudget <= 0) {
    for(const o of openOrders(state))waitFor(state,{job:'material',key:o.id,label:state.products.find(p=>p.id===o.productId)?.name??o.productId,qty:o.quantity-o.produced},'Aguarda máquina e operador em turno');
    return;
  }

  const nominalQuality = plantQuality(state);
  const climate = climateRisk(state);
  const cep = state.completedTech.includes('cep');
  // Rework from prior cycles uses machine and operator time, without a second BOM.
  for (const [id, log] of Object.entries(state.engineering ?? {})) {
    const product = state.products.find(p => p.id === id);
    if (!product || !pending(log) || outputRoom(state,id,1) < 1) continue;
    const load = product.machineLoad * .35;
    const line = capacityByMachine.find(m => m.left >= load);
    if (!line) continue;
    const eq = state.equipment.find(e => e.id === line.id)!;
    const minutes = Math.ceil(60 * load / line.capacity);
    const operation = Object.fromEntries(eq.operators.map(op => [op, minutes]));
    if (!schedule(state,[{job:'producao',key:id,label:'Retrabalho · '+product.name,qty:1}],line.id,operation)) continue;
    line.left -= load;
    capacityBudget -= load;
    state.movement!.cycles!.push({machine:line.name+' · '+line.id,product:'Retrabalho · '+product.name,minutes});
    (state.machineProducts[line.id] ??= []).push(id);
    state.workingEquipment = Object.keys(state.machineProducts);
    log.recovered++;
    releaseBatch(state,id,1,nominalQuality);
  }
  let produced = 0;

  // Rateio da capacidade entre os produtos em linha.
  //
  // Antes o primeiro produto da lista consumia todo o orçamento de máquina e os
  // demais nunca saíam: dava para ativar três produtos e fabricar só um. Cada
  // produto passou a receber uma fatia proporcional ao que falta para cobrir
  // um dia de procura, e o que um não usa volta para o bolo na segunda
  // passada.
  //
  // Faltava a metade que decide multa: a fila só olhava a procura do balcão.
  // Com três produtos em linha e um contrato de um deles, a linha rateava
  // capacidade pela procura avulsa e a peça prometida ficava para depois — a
  // fábrica pagava multa com o galpão cheio de produto errado. Agora o que um
  // contrato precisa entregar entra na fila com peso, e quanto mais perto da
  // data, maior ele é.
  const hoje = dayOf(state.hour);
  const compromisso=new Map<string,number>(),urgency=new Map<string,number>();
  const allocated=allocateFinishedLots(state);
  const free:Record<string,number>={};
  for(const l of allocated)if(l.destination==='balcao')free[l.productId]=(free[l.productId]??0)+l.qty;
  for(const c of state.contracts.filter(c=>needsDispatch(state,c)).sort((a,b)=>a.nextDueDay-b.nextDueDay||a.id.localeCompare(b.id))){
    const reserved=allocated.reduce((n,l)=>n+(l.contractId===c.id?l.qty:0),0);
    const extra=c.kind==='exclusivo'?0:Math.min(c.unitsPerDelivery-reserved,free[c.productId]??0);
    const held=reserved+extra;
    free[c.productId]=(free[c.productId]??0)-extra;
    const falta=Math.max(0,c.unitsPerDelivery-held),days=Math.max(1,c.nextDueDay-hoje);
    compromisso.set(c.productId,(compromisso.get(c.productId)??0)+falta);
    urgency.set(c.productId,(urgency.get(c.productId)??0)+falta/days);
  }
  const requested=products.map(product=>{
    if(state.workforce?.mode==='ordens'){const qty=orderNeed(state,product.id);return {qty,priority:qty};}
    const counterTarget=demandFor(state,product)*(18.5/24)*(state.contracts.some(c=>needsDispatch(state,c))?1-state.strategy.contractShare:1);
    const counter=Math.max(0,Math.ceil(counterTarget)-counterStock(state,product.id));
    // Urgency affects scheduling priority, never the number of pieces requested.
    return {qty:counter+(compromisso.get(product.id)??0),priority:counter+(urgency.get(product.id)??0)*3};
  });
  const demand=requested.map((d,i)=>{
    const qty=Math.max(0,d.qty-pending(state.engineering?.[products[i].id]));
    return {qty,priority:d.qty ? d.priority*qty/d.qty : 0};
  });
  const totalPriority=demand.reduce((n,d)=>n+d.priority,0);
  if(totalPriority<=0.000001)return;
  const shares=demand.map(d=>d.priority/totalPriority);
  const fullBudget = capacityBudget;
  refill(state,products,demand.map(d=>d.qty),products.map((p,i)=>shares[i]*fullBudget/p.machineLoad),saving);
  // Quanto cada produto ainda quer nesta hora. Nenhuma passada produz além disso.
  const remaining = demand.map(d=>d.qty);

  // Primeira passada respeita a fatia de cada um; a segunda distribui a sobra
  // entre quem ainda tem apetite.
  const order = [...products.keys(), ...products.keys()];
  let pass = 0;

  for (const index of order) {
    const product = products[index];
    pass += 1;
    const firstPass = pass <= products.length;
    if (capacityBudget <= 0) break;
    if (remaining[index] <= 0.000001) continue;
    const allowance = firstPass
      ? Math.min(capacityBudget, fullBudget * shares[index])
      : capacityBudget;
    if (allowance <= 0) continue;
    const byCapacity = allowance / product.machineLoad;
    const bySpace=outputRoom(state,product.id,Math.ceil(Math.min(remaining[index],byCapacity+1)));

    let byMaterial = Infinity;
    for (const line of product.bom) {
      const need = line.qty * saving;
      if (need <= 0) continue;
      const held = state.stock.find((s) => s.itemId === line.itemId)?.qty ?? 0;
      byMaterial = Math.min(byMaterial, held / need);
    }

    const progress=state.productionRemainders ?? (state.productionRemainders={});
    const previousProgress=progress[product.id]??0;
    const target=Math.max(0,Math.min(Math.floor(bySpace),plan?Infinity:Math.floor(byMaterial),Math.ceil(remaining[index])));
    let work=Math.max(0,Math.min(byCapacity,target-previousProgress));
    const firstMove=state.movement!.done.length;
    let complete=previousProgress+work;
    let units=Math.min(target,Math.floor(complete+1e-8));
    const error = climate>0 && seed(product.id+'|'+state.hour+'|'+produced)%100 < (climate===2?9:3);
    const quality=error?Math.max(0,nominalQuality-6*climate):nominalQuality;
    const inspect = () => inspectBatch(product.id+'|'+pass,state.hour,units,quality,cep);
    if(work>0){
      const machine=capacityByMachine.find(m=>m.left>1e-8);
      // Shrink large batches until all movements fit the available crew.
      const reserve=()=>{
        const batch={key:product.id,label:product.name,qty:Math.max(1,units)};
        const picking=!!state.kanban?.bins.length&&product.bom.every(l=>stored(state,l.itemId)+1e-8>=batch.qty*l.qty*saving);
        const tasks:import('./movement').Task[]=picking?[]:[{...batch,job:'material',stops:product.bom.length}];
        let assigned=0;
        // Only hands-on time blocks other work. Automated cycles need less supervision.
        // Mirror pooled machine allocation below, including batches split across machines.
        const operation:Record<string,number>={};
        let pending=work*product.machineLoad;
        for(const line of capacityByMachine){
          if(pending<=1e-8)break;
          if(line.left<=1e-8)continue;
          const share=Math.min(pending,line.left);
          pending-=share;
          if(picking){
            // Allocate only whole completed units to each worker in the shared batch.
            const end=pending<=1e-8?batch.qty:Math.floor(complete-pending/product.machineLoad+1e-8);
            if(end>assigned)tasks.push({...batch,job:'material',kanban:'pick',pickAt:line.id,
              qty:end-assigned,label:'Retirada Kanban · '+product.name});
            assigned=end;
          }
          const eq=state.equipment.find(q=>q.id===line.id)!;
          const fraction=eq.modelId==='banca-mb50'?.5:.25;
          const minutes=Math.ceil(60*fraction*share/line.capacity-1e-8);
          for(const id of eq.operators)operation[id]=(operation[id]??0)+minutes;
        }
        const accepted = units - inspect().defects;
        if(accepted)tasks.push({...batch,qty:accepted,job:'producao'});
        return schedule(state,tasks,machine?.id,operation);
      };
      while(!reserve()){
        if(units<=1){work=0;break;}
        units=Math.floor(units/2);
        complete=units;
        work=complete-previousProgress;
      }
      if(!work)continue;
    }
    progress[product.id]=Math.max(0,complete-units);
    // Attribute the pooled work budget in machine order without changing output.
    let load=work*product.machineLoad;
    for(const machine of capacityByMachine){
      if(load<=1e-8)break;
      if(machine.left<=1e-8)continue;
      const used=Math.min(load,machine.left);
      load-=used;
      machine.left-=used;
      state.movement!.cycles!.push({machine:machine.name+' · '+machine.id,product:product.name,minutes:60*used/machine.capacity});
      const products=state.machineProducts[machine.id]??=[];
      if(!products.includes(product.id))products.push(product.id);
    }
    capacityBudget-=work*product.machineLoad;
    if (units < 0.000001) {
      // Só a primeira passada avisa: a segunda existe apenas para reaproveitar sobra.
      if (!firstPass) continue;
      if(bySpace<1){
        waitFor(state,{job:'material',key:product.id,label:product.name,qty:Math.ceil(remaining[index])},'Sem posição para novo pallet')
        if(state.hour%6===0)pushEvent(state,product.name+' aguarda posição. Despache, venda ou instale um porta-paletes.','alerta')
      } else if (byMaterial < 1) {
        const missing = product.bom
          .filter((l) => (state.stock.find((s) => s.itemId === l.itemId)?.qty ?? 0) < l.qty * saving)
          .map((l) => itemModel(l.itemId).name);
        if(bySpace>=1){
          state.blockedInputs.push(...missing);
          waitFor(state,{job:'material',key:product.id,label:product.name,qty:Math.ceil(remaining[index])},'Falta '+missing.join(', '));
        }
        if (missing.length > 0 && state.hour % 6 === 0) {
          pushEvent(
            state,
            `A linha do ${product.name} parou por falta de ${missing.join(', ')}.`,
            'erro',
          );
        }
      }
      continue;
    }

    // O material consumido vira custo do período agora — o dinheiro já saiu na compra.
    let consumedCost = 0;
    for (const line of product.bom) {
      const used = units * line.qty * saving;
      const held = state.stock.find((s) => s.itemId === line.itemId);
      if(plan){
        plan.usage[line.itemId]=(plan.usage[line.itemId]??0)+used;
        if((held?.qty??0)+1e-8<used&&!plan.risks.some(r=>r.product===product.name&&r.itemId===line.itemId)){
          const arrival=state.shipments.find(s=>s.kind==='recebimento'&&s.itemId===line.itemId&&s.arrivesAtHour>state.hour)?.arrivesAtHour;
          plan.risks.push({itemId:line.itemId,product:product.name,hour:state.hour,arrival});
        }
      }
      consumedCost += used * (held ? held.avgCost : itemModel(line.itemId).unitCost);
      withdraw(state,line.itemId,line.qty*saving,product.id,firstMove);
      consumeStock(state, line.itemId, used);
    }
    const base=consumedCost/(1+waste.scrap)
    const sample = inspect();
    const rejectedCost = base * sample.scrap / units;
    post(state, 'cmv', `Material aplicado — ${product.sku}`, rejectedCost-base, 'resultado');
    post(state,'sucata','Sobras de produção · '+product.sku,base-consumedCost,'resultado');
    post(state,'sucata','Refugo na inspeção · '+product.sku,-rejectedCost,'resultado');
    const log = (state.engineering ??= {})[product.id] ??= {
      inspected:0,rejected:0,scrap:0,recovered:0,history:[]
    };
    const control = recordBatch(log, sample);
    if(control?.outside) pushEvent(state,'CEP · '+product.name+' fora dos limites de controle. Confira a velocidade, o desgaste e a equipe.','alerta');
    if(error) pushEvent(state,'Erro de operação · '+product.name+' perdeu '+(nominalQuality-quality)+' pontos de qualidade neste lote. Verifique o clima da equipe.','alerta');
    releaseBatch(state,product.id,units-sample.defects,quality);

    remaining[index] -= units;
    produced += units;
  }

  state.workingEquipment=Object.keys(state.machineProducts);
  if(state.blockedInputs.length&&!state.workingEquipment.length)state.shortageHours=(state.shortageHours??0)+1;

}

// -------------------------------------------------------------- Vendas spot

import {arrivalTime,expire,loss} from './pickups'
export function closePickups(state:GameState,now:number){
  const {count,units}=expire(state,now)
  if(count)pushEvent(state,`Balcão · Cancelamentos por espera: ${count} · ${units} un. sem faturamento. Demanda reduzida em ${loss(state)}%.`,'alerta')
}
function processSpotSales(state: GameState): void {
  closePickups(state,state.hour*60)
  state.collected=[]
  const arrival=arrivalTime(state.hour)
  const ticket=()=>state.nextPickup=(state.nextPickup??0)+1

  const dayShift = isDayShift(state.hour);
  // A demanda se concentra no horário comercial.
  const intensity = dayShift ? 1.5 : 0.25;
  const hasContracts = state.contracts.some(c=>needsDispatch(state,c));
  const spotShare = hasContracts ? 1 - state.strategy.contractShare : 1;
  const orders=state.movement!.orders;

  const active=activeProducts(state);
  const since=(id:string)=>(state.counterQuotes?.[id]?.[0]?.arrival??Infinity)/60;
  for(const product of [...state.products].sort((a,b)=>since(a.id)-since(b.id))){
    const key=product.id;
    const available=counterStock(state,key);
    let requested=orders[key]??0;
    const cents = Math.round(counterPrice(product.price, state.strategy.discount) * 100);
    const quotes = (state.counterQuotes ??= {})[key] ??= [];
    // Partidas antigas não registravam o preço aceito. Limitar à referência.
    if (requested && !quotes.length) {
      const reference = Math.round(product.referencePrice * 100);
      quotes.push({arrival,ticket:ticket(),qty: requested, cents: cents > 0 ? Math.min(reference, cents) : reference});
    }
    const previousPrices = state.spotDemandRemainderPrices ??= {};
    const carry = state.spotDemandRemainders ??= {};
    if (previousPrices[key] !== cents) carry[key] = 0;
    previousPrices[key] = cents;
    if(active.includes(product)&&available>requested){
      const demand=demandFor(state,product)/HOURS_PER_DAY*intensity*spotShare+(carry[key]??0);
      const whole=Math.floor(demand+1e-8);
      carry[key]=demand-whole;
      const qty = Math.min(whole, available - requested);
      if (qty > 0) {
        for(let left=qty;left>0;left-=40)
          quotes.push({qty:Math.min(40,left),cents,arrival,ticket:ticket()});
        requested += qty;
      }
    }
    if(!requested)continue;
    orders[key]=requested;
    if(quotes[0].arrival!>state.hour*60){
      waitFor(state,{key,label:product.name,qty:requested,job:'venda'},'Retirada agendada às 08:00');
      continue;
    }
    let capacity=40;
    while(requested>0&&capacity>0){
      if(quotes[0].qty>capacity&&capacity<40)break;
      const sold=counterStock(state,key)>=quotes[0].qty?Math.min(quotes[0].qty,capacity):0;
      const request={key,label:product.name,qty:requested};
      if(!sold){
        waitFor(state,{...request,job:'venda'},'Aguarda peças livres');
        break;
      }
      const batch={...request,qty:sold,pickupTicket:quotes[0].ticket};
      if(!schedule(state,[{...batch,job:'venda'},{...batch,job:'expedicao_balcao'}]))break;

      const freight = state.vehicles.some(v=>v.status==='disponivel') ? 0 : sold * spotFreight(state);

      const lots=withdrawFinished(state,product.id,sold,'balcao');
      if(!lots.length)break;
      state.collected.push({hour:state.hour,key,qty:sold,ticket:quotes[0].ticket!,arrival:quotes[0].arrival!})
      // Liquidar por ordem de chegada, inclusive nas expedições parciais.
      let grossCents = 0;
      let remaining = sold;
      while (remaining > 0 && quotes.length) {
        const first = quotes[0];
        const qty = Math.min(remaining, first.qty);
        grossCents += qty * first.cents;
        remaining -= qty;
        first.qty -= qty;
        if (!first.qty) quotes.shift();
      }
      const gross = grossCents / 100;
      if(requested===sold)delete orders[key];
      else {
        orders[key]-=sold;
        waitFor(state,{...request,qty:orders[key],job:'venda'},'Aguarda próximo lote');
      }
      state.lastCounterLots ??= {hour:state.hour,lots:[]};
      state.lastCounterLots.lots.push(...lots.map(l=>({...l,pickupTicket:state.collected![state.collected!.length-1].ticket})));
      if (!state.firstCounterSale && !simulations.has(state)) {
        state.firstCounterSale = true;
        if (!state.ledger.some(row => row.category==='venda') && !state.history.some(day=>day.sold>0))
          pushEvent(state, `Primeira venda de balcão! ${sold} ${sold===1?'peça vendida':'peças vendidas'} · ${formatBRL(gross)} em vendas.`, 'sucesso');
      }
      provision(state, 'venda', `${product.sku} — mercado local (${sold.toFixed(0)} un.)`, gross);
      if (freight > 0) provision(state, 'frete', `Frete terceirizado — ${product.sku}`, -freight);
      state.today.sold += sold;
      capacity-=sold;
      requested-=sold;
    }
  }
}

// -------------------------------------------------------------- Custos horários

function processHourlyCosts(state: GameState, overtimeCrew: string[] = []): void {
  let payroll = 0;

  for (const employee of state.employees) {
    const workingNight=state.equipment.some(m=>m.id===employee.station&&m.operators.includes(employee.id)&&runningNow(state,m))
    if (scheduled(employee,state.hour)) {
      // A troca de turno não apaga as horas regulares das últimas 24 horas.
      const punches = employee.regularPunches =
        (employee.regularPunches ?? []).filter(hour => hour > state.hour - 24);
      const hours = regularHours(employee, state.hour);
      if (punches.length >= hours) {
        provision(state, 'salario', `Excesso de jornada — ${employee.name} (+50%)`, -employee.wage * 1.5);
      } else {
        punches.push(state.hour);
        payroll += employee.wage;
      }
      if (employee.role === 'pesquisador' && onPost(employee, state.hour)) {
        const day = dayOf(state.hour);
        if (employee.researchShift?.day !== day) employee.researchShift = { day, earned: 0 };
        const points = Math.min(4 / hours, 4 - employee.researchShift.earned);
        employee.researchShift.earned += points;
        state.researchAccrued = (state.researchAccrued ?? 0) + points;
      }
    } else if (overtimeCrew.includes(employee.id)) {
      const cost=employee.wage*1.5;
      provision(state,'salario',`Hora extra — ${employee.name} (+50%)`,-cost);
      const request=state.workforce?.overtime.find(q=>q.day===dayOf(state.hour));
      if(request)request.actualCost+=cost;
    } else if (workingNight) {
      payroll += employee.wage * NIGHT_WAGE_MULTIPLIER;
    }
  }
  if (payroll > 0) provision(state, 'salario', 'Folha — hora trabalhada', -payroll);

  const storage = billableStorage(state) * STORAGE_COST_PER_POINT;
  provision(state, 'armazenagem', 'Armazenagem', -storage);

  applyStockLoss(state);
}

function applyStockLoss(state:GameState){
  // Perdas de estoque: o almoxarife corta a maior parte.
  const lossFactor = !losses(state).warehouse ? 0.2 : 1;
  let scrap=0
  for (const line of state.stock) {
    const model = itemModel(line.itemId);
    if (model.spoilage <= 0 || line.qty <= 0) continue;
    const lost = line.qty * model.spoilage * lossFactor;
    if (lost > 0.0001){
      line.qty = Math.max(0, line.qty - lost)
      scrap+=lost*line.avgCost
    }
  }
  if(scrap>0&&!simulations.has(state)){
    post(state,'sucata','Baixa de material perdido',-scrap,'resultado')
    const manager=state.employees.filter(e=>e.role==='supervisor' && onPost(e,state.hour)).sort((a,b)=>b.skill-a.skill)[0]
    const rate=manager?.skill??0
    provision(state,'sucata','Destinação de resíduos · '+(manager?.name??'Direção'),-scrap*.05*(1-Math.min(100,rate)/200))
  }
}

// -------------------------------------------------------------- Contratos

function processContracts(state: GameState): void {
  const today = dayOf(state.hour);

  for (const contract of [...state.contracts].sort((a,b)=>a.nextDueDay-b.nextDueDay||a.id.localeCompare(b.id))) {
    if (!needsDispatch(state,contract)) continue;
    if (today+2 < contract.nextDueDay) continue;

    const model = contractKind(contract.kind);
    const available = contractStock(state, contract.productId, contract.id);
    const units = Math.ceil(contract.unitsPerDelivery);

    const task={key:contract.id,label:contract.client,qty:units,manifest:manifest(state,contract.id)};
    const dock=state.movement!.staged;
    if(available>=units&&!staged(state,contract.id)){
      if(schedule(state,[{...task,job:'reserva'}]))dock[contract.id]=manifest(state,contract.id);
    }
    if(available<units)waitFor(state,{...task,job:'reserva',qty:units-available},'Aguarda produção');
    if(today<contract.nextDueDay)continue;
    if(available>=units&&staged(state,contract.id)&&schedule(state,[{...task,job:'entrega'}])){
      const lots=withdrawFinished(state,contract.productId,units,'contrato',contract.id);
      if(!lots.length)continue;

      delete dock[contract.id];
      const vehicle = state.vehicles.find((v) => v.status === 'disponivel');
      const priorityHours =
        state.strategy.deliveryPriority === 'alta'
          ? 12
          : state.strategy.deliveryPriority === 'baixa'
            ? 40
            : 24;
      const conditionPenalty = vehicle ? (100 - vehicle.condition) / 10 : 8;
      // A distância da operação até o cliente entra aqui: a mesma carga leva 35%
      // menos tempo saindo de um condomínio logístico e 50% mais de uma estrada
      // vicinal.
      const transit = Math.round(
        (priorityHours + conditionPenalty) * logisticsProfile(state).deliveryFactor,
      );

      const value = units * contract.pricePerUnit;
      const shipment: Shipment = {
        id: nextId('shp'),
        kind: 'entrega',
        pendingReceipt:true,
        description: `${units} un. para ${contract.client}`,
        itemId: contract.productId,
        qty: units,
        lots,
        arrivesAtHour: state.hour + transit,
        departedAtHour: state.hour,
        contractId: contract.id,
        vehicleId: vehicle?.id ?? null,
        value,
        dispatchedLate: contract.lateDays>0||today>contract.nextDueDay,
        quality: lots.reduce((n,l)=>n+l.qty*l.quality,0)/units,
        status: 'em_transito',
      };
      state.shipments.push(shipment);
      if (vehicle) vehicle.status = 'em_rota';
      else
        provision(
          state,
          'frete',
          `Frete spot — ${contract.client}`,
          -contract.unitsPerDelivery * spotFreight(state),
        );

      contract.lateDays = 0;
      contract.nextDueDay = today + contract.intervalDays;
      state.today.sold+=units; // Sales chart counts dispatches, delivery KPI counts receipts.
      pushEvent(state, `Carga despachada para ${contract.client}. Chega em ${transit}h.`, 'info');
    } else {
      // Give the scheduled crew the full due day, including the night shift.
      if(today<=contract.nextDueDay||state.hour%24!==0)continue;
      // Atraso: multa do dia e mais um dia no contador. Antes o teste de
      // rompimento comparava com uma data recém-reescrita e nunca disparava —
      // um contrato impossível cobrava multa para sempre.
      contract.lateDays += 1;
      if(contract.lateDays===1)state.deliveryRecord.late += 1;
      provision(state, 'multa', `Multa por atraso — ${contract.client}`, -contract.penalty);
      // Golpe imediato pequeno: o peso do atraso está no fator de pontualidade,
      // que a reputação persegue no fechamento do dia. Cobrar os dois cheios
      // punia o mesmo erro duas vezes.
      state.reputation = clamp(state.reputation - 2, 0, 100);
      contract.nextDueDay = today;

      const restam = model.lateTolerance - contract.lateDays;
      pushEvent(
        state,
        `Entrega atrasada para ${contract.client}: ` +
          (available>=units?'carga aguardando equipe. ':`faltaram ${units-available} peças prontas. `) +
          `Multa de ${formatBRL(contract.penalty)}.` +
          (restam > 0 ? ` Mais ${restam} dia(s) assim e ele rompe.` : ''),
        'erro',
      );

      if (contract.lateDays >= model.lateTolerance) {
        delete dock[contract.id];
        state.movement!.waiting=state.movement!.waiting.filter(t=>t.key!==contract.id);
        contract.status = 'rompido';
        state.deliveryRecord.broken += 1;
        recordClientEvent(state, contract.clientId, { contractsBroken: 1 });
        state.reputation = clamp(state.reputation - 5, 0, 100);
        pushEvent(
          state,
          `${contract.client} rompeu o contrato depois de ${contract.lateDays} dia(s) de atraso. ` +
            'As multas param aqui.',
          'erro',
        );
      }
    }
  }
}

// -------------------------------------------------------------- Piloto automático

/** Áreas que reagem de hora em hora: manutenção e escala de máquina. */
function runHourlyDelegates(state: GameState): void {

  const tech = isDelegated(state, 'manutencao') ? delegateFor(state, 'manutencao') : null;
  if (tech && scheduled(tech,state.hour)) {
    const limite = maintenanceThreshold(effective(tech));
    for (const eq of state.equipment) {
      if (eq.status === 'manutencao') continue;
      const quebrada = eq.status === 'quebrado';
      if (!quebrada && eq.integrity > limite) continue;
      // Quem tem menos experiência às vezes deixa passar a hora certa.
      if (!quebrada && draw() < slipChance(effective(tech))) continue;
      serviceEquipment(state, eq.id, tech.name);
    }
    const troca = toolSwapThreshold(effective(tech));
    for (const tool of [...state.tools]) {
      if (tool.durability > troca) continue;
      replaceTool(state, tool.id, tech.name);
    }
  }

  const chefe = isDelegated(state, 'escalas') ? delegateFor(state, 'escalas') : null;
  if (!chefe||!scheduled(chefe,state.hour)||chefe.life?.training) return;

  for(const eq of state.equipment){
    if(eq.status!=='operando')continue;
    for(const id of [...eq.operators]){
      const owner=state.employees.find(e=>e.id===id);
      if(!owner||(scheduled(owner,state.hour)||isRunningNow(state,eq))&&!owner.life?.pause&&!owner.life?.training)continue;
      const cover=state.employees.find(e=>e.role==='operador'&&!e.station&&scheduled(e,state.hour)&&!e.life?.pause&&!e.life?.training);
      if(!cover)continue;
      (state.postCovers??=[]).push({machine:eq.id,owner:id,cover:cover.id});
      eq.operators=eq.operators.map(old=>old===id?cover.id:old);
      owner.station=null;
      cover.station=eq.id;
    }
  }

  // 1) Todo operador livre vai para uma máquina que ainda precisa de gente.
  for (const eq of state.equipment) {
    const model = equipmentModel(eq.modelId);
    while (eq.operators.length < model.operatorsRequired) {
      const livre = state.employees.find((e) => scheduled(e,state.hour) && !e.life?.pause && !e.life?.training && e.role === 'operador' && !e.station);
      if (!livre) break;
      assignOperator(state, livre.id, eq.id);
    }
  }

  // 2) Máquina pronta e parada volta a produzir.
  for (const eq of state.equipment) {
    if (eq.status !== 'parado') continue;
    if (draw() < slipChance(effective(chefe))) continue;
    if(eq.operators.length>=equipmentModel(eq.modelId).operatorsRequired)startEquipment(state, eq.id, chefe.name);
  }

  if(state.workforce?.mode==='ordens')return; // Horas extras dependem da decisão do jogador.
  // 3) Turno da noite só quando há entrega apertada — e sai antes de esgotar a equipe.
  const teto = fatigueCeiling(effective(chefe));
  const apertado = state.contracts.some((c) => {
    if (!needsDispatch(state,c)) return false;
    const faltam = c.unitsPerDelivery - contractStock(state,c.productId,c.id);
    return faltam > 0 && c.nextDueDay - dayOf(state.hour) <= 1;
  });

  for (const eq of state.equipment) {
    if(!eq.nightShift&&state.employees.some(e=>eq.operators.includes(e.id)&&e.shift!==undefined))continue;
    const cansaco = eq.operators
      .map((id) => state.employees.find((e) => e.id === id))
      .reduce((max, e) => Math.max(max, e ? e.fatigue : 0), 0);

    if (eq.nightShift && (!apertado || cansaco > teto)) {
      eq.nightShift = false;
      pushEvent(
        state,
        `${chefe.name} tirou o turno da noite de ${equipmentModel(eq.modelId).name}` +
          (cansaco > teto ? ' — a equipe estava no limite.' : ' — não há entrega apertada.'),
        'info',
      );
    } else if (!eq.nightShift && apertado && cansaco < teto - 20 && effective(chefe) >= 45) {
      eq.nightShift = true;
      pushEvent(
        state,
        `${chefe.name} pôs ${equipmentModel(eq.modelId).name} no turno da noite para não perder a entrega.`,
        'alerta',
      );
    }
  }
}

/** Áreas que decidem uma vez por dia: compras e contratação. */
function runDailyDelegates(state: GameState): void {
  const almoxarife = isDelegated(state, 'compras') ? delegateFor(state, 'compras') : null;
  const day=dayOf(state.hour);
  if(almoxarife && state.dailyDecisions?.compras?.day!==day){
    (state.dailyDecisions??={}).compras={day,name:almoxarife.name,hour:state.hour};
    const cobertura = purchaseCoverDays(effective(almoxarife));
    const perDay = dailyOutputEstimate(state);
    const saving = (1 - techEffects(state).materialSaving)*(1+losses(state).scrap);

    // Consumo diário previsto de cada item, a partir do que está em linha.
    const consumo = new Map<string, number>();
    const emLinha = activeProducts(state);
    for (const product of emLinha) {
      const fatia = perDay / Math.max(1, emLinha.length);
      for (const line of product.bom) {
        consumo.set(line.itemId, (consumo.get(line.itemId) ?? 0) + fatia * line.qty * saving);
      }
    }
    // Apoio que não entra na peça, mas trava a fábrica quando falta.
    consumo.set('lubrificante', (consumo.get('lubrificante') ?? 0) + 0.6);

    // Reserva de caixa: três dias de folha não se gastam em material.
    const reserva = state.employees.reduce((sum, e) => sum + e.wage * 8, 0) * 3;

    for (const [itemId, porDia] of consumo) {
      if (porDia <= 0) continue;
      if (draw() < slipChance(effective(almoxarife))) continue;

      const model = itemModel(itemId);
      const alvo = porDia * (cobertura + model.leadTimeDays);
      const emCasa =
        (state.stock.find((l) => l.itemId === itemId)?.qty ?? 0) + incomingQty(state, itemId);
      const falta = alvo - emCasa;
      if (falta <= porDia * 0.5) continue;
      if (availableCash(state) - falta * model.unitCost < reserva) continue;

      orderStock(state, itemId, falta, true);
    }

    // EPI não se gasta por hora: é um kit por pessoa. O almoxarife mantém um de
    // folga para a próxima contratação não derrubar a satisfação de todo mundo.
    const epiAlvo = state.employees.length + 1;
    const epiEmCasa = (state.stock.find((l) => l.itemId === 'epi')?.qty ?? 0) + incomingQty(state, 'epi');
    if (epiEmCasa < epiAlvo) {
      orderStock(state, 'epi', epiAlvo - epiEmCasa, true);
    }
  }

  runCommercialDesk(state);

}
function manageHR(state:GameState,chefe:import('./types').Employee){

  // Vaga de operador aberta em máquina que já existe?
  const vagas = state.equipment.reduce(
    (sum, eq) => sum + Math.max(0, equipmentModel(eq.modelId).operatorsRequired - eq.operators.length),
    0,
  );
  const semPosto = state.employees.filter((e) => e.role === 'operador' && !e.station).length;

  if (vagas > semPosto) {
    // O gestor de RH não gasta o dinheiro da fábrica com agência por conta
    // própria: trabalha com o que chega de graça na recepção. Se ele precisa de
    // gente melhor que isso, quem tem de abrir a carteira é o jogador.
    const candidatos = receptionPool(state).filter((c) => c.role === 'operador');
    if (candidatos.length > 0 && draw() >= slipChance(effective(chefe))) {
      // Experiência alta compara o que o candidato entrega por real de salário.
      const escolhido =
        effective(chefe) >= 55
          ? candidatos.reduce((best, c) =>
              c.skill / c.expectedWage > best.skill / best.expectedWage ? c : best,
            )
          : candidatos[0];
      // O candidato precisa estar na lista visível para `hireCandidate` achá-lo.
      if (!state.candidates.some((c) => c.id === escolhido.id)) {
        state.candidates = [...state.candidates, escolhido];
      }
      hireCandidate(state, escolhido.id, chefe.name);
    }
  }

  // Satisfação no chão: um reajuste pequeno segura a equipe antes de ela desabar.
  if (effective(chefe) >= 55) {
    for (const employee of state.employees) {
      if (employee.id===chefe.id||employee.morale >= 45) continue;
      const base = roleModel(employee.role).baseWage;
      const novo = Math.min(base * 3, employee.wage * 1.08);
      if (novo <= employee.wage) continue;
      if(dayOf(state.hour)-(employee.retention?.raised??-30)<30 || !adjustPay(state,employee,novo))continue;
      pushEvent(
        state,
        `${chefe.name} reajustou o salário de ${employee.name} para ${formatBRL(employee.wage)}/h ` +
          'para segurar a insatisfação.',
        'info',
      );
    }
  }
}

/**
 * Mesa de contratos no automático.
 *
 * O representante comercial lê as propostas do dia com a mesma régua do cartão
 * da estação Logística (`proposalFit`), descarta o que não cabe na produção e
 * assina a melhor — renegociando volume e prazo antes, se tiver experiência
 * para isso. Ele nunca assina o que a fábrica não consegue entregar: contrato
 * impossível é multa garantida, e a multa é do jogador.
 */
function runCommercialDesk(state: GameState): void {
  const rep = isDelegated(state, 'comercial') ? delegateFor(state, 'comercial') : null;
  if(!rep || state.dailyDecisions?.comercial?.day===dayOf(state.hour))return;

  const abertas = state.contracts.filter((c) => c.status === 'aberto');
  if (abertas.length === 0) return;
  (state.dailyDecisions??={}).comercial={day:dayOf(state.hour),name:rep.name,hour:state.hour};

  // Quanto da capacidade RESERVADA A CONTRATOS já está comprometido. Medir
  // contra a produção inteira ignorava o balcão e fazia a mesa assinar o dobro
  // do que a fábrica conseguia entregar.
  const reservado = clamp(state.strategy.contractShare, 0.2, 1);
  const disponivel = dailyOutputEstimate(state) * reservado;
  const comprometido = state.contracts
    .filter(c=>needsDispatch(state,c))
    .reduce((sum, c) => sum + c.unitsPerDelivery / Math.max(1, c.intervalDays), 0);
  const teto = commitCeiling(effective(rep));
  if (disponivel <= 0 || comprometido / disponivel >= teto) return;

  // Vendedor pouco experiente às vezes deixa a proposta boa passar do prazo.
  if (draw() < slipChance(effective(rep))) return;

  const nota = proposalStandard(effective(rep));
  const avaliadas = abertas
    .map((contract) => ({ contract, fit: proposalFit(state, contract) }))
    .filter(({ fit }) => fit.viable && fit.score >= nota)
    .sort((a, b) => b.fit.score - a.fit.score);

  const escolhida = avaliadas[0];
  if (!escolhida) return;

  // Com experiência, ele negocia antes de assinar: pede prazo maior e volume um
  // pouco menor, o que quase sempre cabe no poder de barganha da fábrica.
  let terms: NegotiableTerms | undefined;
  if (effective(rep) >= NEGOTIATES_FROM) {
    const base = escolhida.contract.proposed;
    const pedido: NegotiableTerms = {
      unitsPerDelivery: Math.max(1, Math.round(base.unitsPerDelivery * 0.9)),
      intervalDays: base.intervalDays + 1,
      qualityRequired: base.qualityRequired,
    };
    terms = negotiate(state, base, pedido).accepted ? pedido : undefined;
  }

  signContract(state, escolhida.contract.id, terms, rep.name);
}

// -------------------------------------------------------------- Catálogo

/** O que ainda falta para um produto bloqueado entrar na linha. */
export function missingForUnlock(state: GameState, product: Product): string[] {
  const missing: string[] = [];
  if (product.requiresTotalProduced && state.totalProduced < product.requiresTotalProduced) {
    missing.push(
      `${Math.ceil(product.requiresTotalProduced - state.totalProduced)} peças a produzir ` +
        `(${Math.floor(state.totalProduced)} de ${product.requiresTotalProduced})`,
    );
  }
  if (product.requiresQuality && plantQuality(state) < product.requiresQuality) {
    missing.push(
      `acabamento médio ${product.requiresQuality} (hoje ${plantQuality(state).toFixed(0)})`,
    );
  }
  if (product.requiresTech && !state.completedTech.includes(product.requiresTech)) {
    const tech = technology(product.requiresTech);
    missing.push(`projeto de Engenharia "${tech ? tech.name : product.requiresTech}" concluído`);
  }
  if (
    product.requiresEquipmentTag &&
    !state.equipment.some((e) => equipmentModel(e.modelId).tag === product.requiresEquipmentTag)
  ) {
    missing.push(`uma máquina da família ${product.requiresEquipmentTag} no galpão`);
  }
  return missing;
}

function unlockProducts(state: GameState): void {
  for (const product of state.products) {
    if (product.unlocked) continue;
    // Produto sem regra nenhuma continua bloqueado de propósito.
    const hasRule =
      product.requiresTotalProduced !== undefined ||
      product.requiresQuality !== undefined ||
      product.requiresTech !== undefined ||
      product.requiresEquipmentTag !== undefined;
    if (!hasRule) continue;
    if (missingForUnlock(state, product).length > 0) continue;

    product.unlocked = true;
    pushEvent(
      state,
      `Novo produto liberado: ${product.name} (${product.sku}). Ative na estação Vendas para começar a produzir.`,
      'sucesso',
    );
  }
}

// ---------------------------------------------------------- Dívida e capital

/** Cobra as parcelas que venceram hoje. */
function processLoans(state: GameState): void {
  const today = dayOf(state.hour);

  for (const loan of state.loans) {
    if (loan.status === 'quitado') continue;
    if (today < loan.nextPaymentDay) continue;

    const { interest, principal } = installmentBreakdown(loan);
    const due = Math.min(loan.installment, loan.outstanding + interest);
    const amortizacao = Math.min(loan.outstanding, principal);

    // Caixa curto não cancela a parcela: o banco debita e cobra encargo. É o
    // outro lado da alavancagem — o dinheiro entrou de uma vez, sai todo mês.
    const semCaixa = state.cash < due;

    post(state, 'juros', `Juros — ${loan.lender}`, -interest);
    post(state, 'emprestimo', `Amortização — ${loan.lender}`, -amortizacao, 'caixa');

    loan.outstanding = Math.max(0, loan.outstanding - amortizacao);
    loan.installmentsPaid += 1;
    loan.nextPaymentDay = today + DAYS_PER_MONTH;

    if (semCaixa) {
      const encargo = due * 0.04;
      provision(state, 'taxas', `Encargo por atraso — ${loan.lender}`, -encargo);
      loan.lateInstallments += 1;
      loan.status = 'inadimplente';
      state.reputation = clamp(state.reputation - 3, 0, 100);
      pushEvent(
        state,
        `A parcela de ${loan.lender} (${formatBRL(due)}) foi debitada com o caixa negativo. ` +
          `Encargo de ${formatBRL(encargo)} e reputação abalada na praça.`,
        'erro',
      );
    } else if (loan.status === 'inadimplente') {
      loan.status = 'ativo';
    }

    if (loan.outstanding <= 0.01 || loan.installmentsPaid >= loan.termMonths) {
      loan.outstanding = 0;
      loan.status = 'quitado';
      pushEvent(
        state,
        `Financiamento com ${loan.lender} quitado: ${loan.installmentsPaid} parcela(s) pagas. ` +
          'A fábrica está livre desta dívida.',
        'sucesso',
      );
    } else {
      pushEvent(
        state,
        `Parcela ${loan.installmentsPaid} de ${loan.termMonths} paga a ${loan.lender}: ` +
          `${formatBRL(due)} (juros ${formatBRL(interest)}). ` +
          `Faltam ${formatBRL(loan.outstanding)} de saldo devedor.`,
        'info',
      );
    }
  }

  // Contrato quitado sai da lista: o aviso do fechamento já contou a história, e
  // deixá-lo na tela com saldo zero e "em dia" só confundia.
  state.loans = state.loans.filter((l) => l.status !== 'quitado');
}

/** Distribui a fatia do resultado do dia que pertence aos acionistas. */
function processDividends(state: GameState): void {
  if (state.shareholders.length === 0) return;

  // O resultado do dia que acabou de fechar é o último ponto do histórico.
  const ontem = state.history[state.history.length - 1];
  const resultado = ontem ? ontem.revenue - ontem.expenses : 0;
  if (resultado <= 0) return;

  for (const holder of state.shareholders) {
    const model = investorModel(holder.investorId);
    const valor = resultado * model.dividendShare;
    if (valor < 0.5) continue;
    post(state, 'dividendo', `Dividendo — ${holder.name}`, -valor);
    holder.dividendsPaid += valor;
  }
}

/**
 * Abre as áreas que dependem de tempo de operação. Empréstimo aos 90 dias,
 * mesa de investidores a 1 ano — e o jogador é avisado no dia em que abre,
 * porque nada disso aparece sozinho na barra lateral.
 */
function unlockByTenure(state: GameState): void {
  const today = dayOf(state.hour);

  if (today >= CREDIT_UNLOCK_DAY && !state.unlocked.includes('financiamento')) {
    state.unlocked.push('financiamento');
    pushEvent(
      state,
      `${CREDIT_UNLOCK_DAY} dias de operação: os bancos passam a atender esta fábrica. ` +
        'A estação Finanças ganhou a mesa de crédito — dinheiro de terceiro cobra parcela todo mês, ' +
        'tenha você vendido ou não.',
      'sucesso',
    );
  }

  if (today >= EQUITY_UNLOCK_DAY && !state.unlocked.includes('acionistas')) {
    state.unlocked.push('acionistas');
    pushEvent(
      state,
      `Um ano de operação completo (${dateLabel(today)}). Fundos de participação passam a avaliar ` +
        'a empresa: em Finanças você vê quanto ela vale e quem quer comprar uma fatia.',
      'sucesso',
    );
  }
}

// -------------------------------------------------------------- Fechamento diário

function resign(state:GameState,id:string) {
    const employee = state.employees.find((e) => e.id === id);
    if (!employee) return;
    departure(state,employee);
    state.employees = state.employees.filter((e) => e.id !== id);
    for (const eq of state.equipment) {
      eq.operators = eq.operators.filter((op) => op !== id);
      if (eq.operators.length === 0 && eq.status === 'operando') eq.status = 'parado';
    }
    pushEvent(
      state,
      employee.retention?.notice ? employee.name+' pediu demissão · '+employee.retention.reason+'.' :
      `${employee.name} pediu demissão depois de ${QUIT_PATIENCE} dias de insatisfação. ` +
        'A experiência dela foi embora junto — e a vaga voltou a ficar aberta.',
      'erro',
    );
  }

function processDailyClose(state: GameState): void {
  const day = dayOf(state.hour) - 1;
  const usage = state.waterUsage!;
  const dailyWater = (3 + state.employees.length * .65) * usage.factors / usage.hours;
  provision(state,'agua','Conta de água · consumo diário', -(dailyWater + usage.production))
  delete state.waterUsage;
  provision(state,'energia','Conta de luz · iluminação e instalações',-(5+state.properties.length*1.5+state.laboratories*2))


  state.history.push({
    day,
    produced: state.today.produced,
    sold: state.today.sold,
    revenue: state.today.revenue,
    expenses: state.today.expenses,
    quality: plantQuality(state),
    morale: averageMorale(state),
    cash: state.cash,
  });
  state.history = state.history.slice(-30);
  // --- Pesquisa
  const labs = state.laboratories;
  state.researchPoints = Math.round((state.researchPoints + labs * 3 + (state.researchAccrued ?? 0)) * 1e9) / 1e9;
  state.researchAccrued = 0;
  if (state.research) {
    state.research.daysDone += 1;

    if (state.research.kind === 'produto') {
      const bp = blueprint(state.research.techId);
      if (bp && state.research.daysDone >= bp.researchDays) {
        state.completedBlueprints.push(bp.blueprintId);
        // O projeto vira produto de catálogo, já desbloqueado e fora de linha:
        // quem decide colocar para produzir é o jogador, na estação Vendas.
        if (!state.products.some((p) => p.blueprintId === bp.blueprintId)) {
          state.products.push(productFromBlueprint(bp));
        }
        state.research = null;
        pushEvent(
          state,
          `Engenharia terminou o projeto do ${bp.name} (${bp.sku}). O produto entrou no catálogo — ` +
            'ative na estação Vendas para começar a produzir.',
          'sucesso',
        );
      }
    } else {
      const tech = technology(state.research.techId);
      if (tech && state.research.daysDone >= tech.researchDays) {
        state.completedTech.push(tech.techId);
        state.research = null;
        pushEvent(state, `Engenharia concluiu "${tech.name}". ${tech.effect}.`, 'sucesso');
      }
    }
  }

  // --- Marketing
  if (state.marketingPeak) {
    provision(state, 'marketing', 'Verba de marketing (diária)', -state.marketingPeak / 30);
  }
  state.marketingPeak = 0;
  for (const active of state.activeCampaigns) active.daysRemaining -= 1;
  const expired = state.activeCampaigns.filter((c) => c.daysRemaining <= 0);
  for (const c of expired) pushEvent(state, `Campanha "${c.campaignId}" chegou ao fim.`, 'info');
  state.activeCampaigns = state.activeCampaigns.filter((c) => c.daysRemaining > 0);

  // --- Mercados externos
  for (const active of state.activeMarkets) {
    const model = marketById(active.marketId);
    if (!model) continue;
    provision(state, 'outros', `Operação — ${model.name}`, -model.dailyCost);
  }

  // --- Sustentabilidade
  let sustainability = 28;
  for (const active of state.activeInitiatives) {
    const model = initiativeById(active.initiativeId);
    if (!model) continue;
    if (active.progress < 100) {
      active.progress = Math.min(100, active.progress + 100 / model.implementationDays);
      if (active.progress >= 100) {
        pushEvent(state, `Iniciativa "${model.name}" totalmente implantada.`, 'sucesso');
      }
    }
    const share = active.progress / 100;
    sustainability += model.sustainability * share;
    if (model.dailyCost > 0) {
      provision(state, 'outros', `Custeio — ${model.name}`, -model.dailyCost);
    }
  }
  state.sustainability = clamp(sustainability, 0, 100);

  // --- Reputação: cinco fatores visíveis, um alvo, e uma caminhada lenta até
  //     ele. Subir custa semanas de entrega no prazo; cair custa uma carga
  //     perdida. O detalhamento fica em reputacao.ts e alimenta a interface.
  const beforeReputation = state.reputation;
  const repReport = reputationReport(state);
  state.reputation = clamp(reputationStep(state.reputation, repReport.target), 0, 100);

  // Cruzou uma faixa? O jogador precisa saber, porque faixa nova abre cliente,
  // tipo de contrato e linha de crédito.
  const faixaAntes = reputationTier(beforeReputation).name;
  const faixaAgora = reputationTier(state.reputation).name;
  if (faixaAgora !== faixaAntes) {
    pushEvent(
      state,
      state.reputation > beforeReputation
        ? `A fábrica passou a ser vista como "${faixaAgora}". ${reputationTier(state.reputation).hint}`
        : `A reputação caiu para "${faixaAgora}". Clientes e linhas de crédito acima disso fecham a porta.`,
      state.reputation > beforeReputation ? 'sucesso' : 'alerta',
    );
  }

  // --- Satisfação da equipe: fator a fator, e quem passa dias no fundo do poço
  //     pede demissão. Ver morale.ts.
  const epi = state.stock.find((s) => s.itemId === 'epi');
  const epiShortfall = state.employees.length - (epi?.qty ?? 0);
  const saindo: string[] = [];

  for (const employee of state.employees) {
    const report = moraleReport(state, employee);
    employee.morale = clamp(employee.morale + (report.target - employee.morale) * 0.25, 0, 100);

    if (employee.morale < QUIT_THRESHOLD) {
      employee.lowMoraleDays = (employee.lowMoraleDays ?? 0) + 1;
      if (employee.lowMoraleDays === QUIT_PATIENCE - 2) {
        pushEvent(
          state,
          `${employee.name} está procurando outro emprego. ` +
            'Ajuste o salário ou resolva o que está derrubando a equipe — restam 2 dias.',
          'alerta',
        );
      }
      if (employee.lowMoraleDays >= QUIT_PATIENCE) saindo.push(employee.id);
    } else if ((employee.lowMoraleDays ?? 0) > 0) {
      employee.lowMoraleDays = 0;
    }
  }

  for (const id of saindo) resign(state,id);

  if (epiShortfall > 0) {
    pushEvent(
      state,
      `Faltam ${Math.ceil(epiShortfall)} kit(s) de segurança (EPI). A equipe fica mais insatisfeita a cada dia.`,
      'alerta',
    );
  }

  // --- Aluguel das unidades locadas, rateado por dia.
  const aluguel = dailyRent(state);
  if (aluguel > 0) {
    provision(state, 'aluguel', 'Aluguel das unidades (diária)', -aluguel);
  }

  // --- Financiamento imobiliário quitado: a unidade passa a ser própria.
  for (const unit of state.properties) {
    if (unit.tenure !== 'financiado' || !unit.loanId) continue;
    if (state.loans.some((l) => l.id === unit.loanId)) continue;
    unit.tenure = 'proprio';
    unit.loanId = null;
    pushEvent(
      state,
      `${propertyModel(unit.propertyId).name} está quitado: a unidade agora é da fábrica, ` +
        'sem parcela e sem aluguel.',
      'sucesso',
    );
  }

  // --- Frota
  for (const vehicle of state.vehicles) {
    vehicle.condition = clamp(vehicle.condition - 0.9, 0, 100);
    provision(state, 'frete', `Custo fixo — ${vehicle.name}`, -vehicle.costPerDay);
    if (vehicle.condition < 25) {
      pushEvent(state, `${vehicle.name} com conservação em ${vehicle.condition.toFixed(0)}%. Revisão recomendada.`, 'alerta');
    }
  }

  endingDay.delete(state)
  const snapshot=state.history[state.history.length-1]
  snapshot.expenses=state.today.expenses
  snapshot.revenue=state.today.revenue
  state.today = { produced: 0, sold: 0, revenue: 0, expenses: 0 }
  settle(state)
  snapshot.cash=state.cash

  // --- Financiamento: parcela mensal, sistema Price. Juros entram no resultado;
  //     a amortização só mexe no caixa, porque abate dívida, não é despesa.
  processLoans(state);

  // --- Dividendos: quem entrou no capital leva a fatia dele do dia que fechou
  //     no azul. Dia no vermelho não distribui nada.
  processDividends(state);

  // --- Reposição de material: repõe sozinho quando o jogador pediu, avisa quando não.
  // Com as compras delegadas, o aviso manual vira ruído: quem responde pelo
  // depósito é o almoxarife, e ele já decide item por item logo em seguida.
  const comprasDelegadas = isDelegated(state, 'compras');

  for (const line of state.stock) {
    if (line.reorderPoint <= 0) continue;
    const model = itemModel(line.itemId);
    const coberto = line.qty + incomingQty(state, line.itemId);
    if (coberto > line.reorderPoint) continue;

    if (line.autoReorder) {
      if(state.guide&&!state.tutorialCompleted&&!fits(state,line.itemId,Math.max(1,line.autoReorderQty)))continue;
      orderStock(state, line.itemId, Math.max(1, line.autoReorderQty), true);
    } else if (!comprasDelegadas) {
      pushEvent(
        state,
        `${model.name} chegou ao nível mínimo: ${line.qty.toFixed(0)} ${model.unit} no depósito. ` +
          'Faça um pedido, ligue a reposição automática ou contrate um almoxarife para cuidar disso.',
        'alerta',
      );
    }
  }

  // --- Notas de consignação que vencem hoje.
  const vencidas = state.receivables.filter((r) => r.dueDay <= dayOf(state.hour));
  for (const nota of vencidas) {
    post(state, 'contrato', 'Consignação paga — ' + nota.description, nota.amount);
    pushEvent(state, nota.client + ' pagou a consignação: ' + formatBRL(nota.amount) + '.', 'sucesso');
  }
  state.receivables = state.receivables.filter((r) => r.dueDay > dayOf(state.hour));

  // --- Mesa de propostas nova a cada dia, mesmo com contrato em andamento.
  generateProposals(state);

  // --- Produtos novos: liberam quando a fábrica prova que dá conta.
  unlockProducts(state);

  // --- Áreas que abrem por tempo de operação: crédito e capital.
  unlockByTenure(state);

  if (state.cash < 0) {
    pushEvent(
      state,
      `O caixa fechou o dia negativo em ${formatBRL(Math.abs(state.cash))}. ` +
        'Sem dinheiro não há folha, material nem conserto — resolva isto antes de qualquer compra nova.',
      'erro',
    );
  }
}

// -------------------------------------------------------------- Tique

/** Caixa abaixo disto encerra a partida. Mesmo número usado pela tela de fim de jogo. */
export const BANKRUPTCY_FLOOR = -20000;

export function inspectLicense(s:GameState){
 const step=stage(s)
 if(!step)return
 if(step.day===90){s.paused=true;delete s.skipUntilHour}
 if((s.lastInspection??0)>=step.day)return
 s.lastInspection=step.day
 if(step.day===60)post(s,'multa','Fiscalização interna · operação sem licença',-500)
 pushEvent(s,step.title+' · '+step.detail,step.day>=60?'erro':'alerta')
}
export function tick(previous: GameState): GameState {
  if(stage(previous)?.day===90){
    const closed=structuredClone(previous);inspectLicense(closed);return closed
  }
  const state: GameState = structuredClone(previous);
  if(state.persistenceEnabled&&!state.career)initCareer(state)
  const dayBefore = dayOf(state.hour);

  migrateDispatches(state);
  state.closing=book(state);
  state.hour += 1;
  if(dayOf(state.hour)!==dayBefore)endingDay.add(state)
  syncFinishedLots(state);
  state.lastCounterLots={hour:state.hour,lots:[]};
  state.lastProducedLots={hour:state.hour,lots:[]};
  const earlyProduct=state.products.find(p=>p.id==='gab-200');
  if(earlyProduct&&!earlyProduct.unlocked){earlyProduct.requiresTotalProduced=150;earlyProduct.requiresQuality=72;earlyProduct.unlockHint='Produza 150 peças e mantenha acabamento médio de 72.';}

  restorePosts(state);
  // Close attendance before midnight's night shift and apply absences before assignments.
  if(dayOf(state.hour)!==dayBefore){
    for(const e of state.employees){
      if(review(state,e,message=>pushEvent(state,message,'alerta')))resign(state,e.id)
    }
  }
  reconcileAssignments(state);
  preparePeople(state);
  beginMoves(state);
  processShipments(state);
  runHourlyDelegates(state);
  runDailyDelegates(state);
  const overtimeCrew=state.employees.filter(e=>commercial(e)&&!dayOff(e,state.hour)&&e.role==='operador'&&state.equipment.some(eq=>eq.id===e.station&&eq.status==='operando'&&!eq.nightShift&&overtimeActive(state,eq))).map(e=>e.id);
  processContracts(state);
  const beforeProduction = state.today.produced;
  processProduction(state);
  // O consumo de cada hora depende da cobertura naquele momento.
  const usage = state.waterUsage ??= { hours: 0, factors: 0, production: beforeProduction * .025 };
  const factor = losses(state).water;
  usage.hours++;
  usage.factors += factor;
  usage.production += (state.today.produced - beforeProduction) * .025 * factor;
  processSpotSales(state);
  administer(state,e=>manageHR(state,e),message=>pushEvent(state,message))
  processHourlyCosts(state,overtimeCrew);
  finishMoves(state);
  finishPeople(state);
  if(state.kanban)reconcile(state);
  if(requestOvertime(state))pushEvent(state,(state.workforce?.overtime.slice(-1)[0]?.requestedBy??'Equipe')+' solicita horas extras para as ordens pendentes. Aprove ou recuse no aviso.','alerta');

  if (dayOf(state.hour) !== dayBefore) {
    processDailyClose(state);

  }

  // A meia-noite já pertence ao novo dia de divulgação.
  state.marketingPeak = Math.max(state.marketingPeak ?? 0, state.marketingBudget);
  checkSupply(state);
  inspectLicense(state)
  // A falência é verificada de hora em hora, não só no fechamento do dia: antes
  // a tela de fim de jogo aparecia enquanto o relógio continuava andando, e a
  // fábrica seguia produzindo por trás do aviso.
  if (state.cash < BANKRUPTCY_FLOOR && !state.paused) {
    state.paused = true;
    pushEvent(
      state,
      `Fim de jogo: com o caixa em ${formatBRL(state.cash)}, a operação foi suspensa. ` +
        'Reinicie a partida para tentar de novo.',
      'erro',
    );
  }

  const knownEvents=new Set(previous.events.map(e=>e.id));
  const important=state.events.find(e=>!knownEvents.has(e.id)&&e.tone==='erro');
  const floor=state.autoReorderCashFloor??5000
  const cashCritical=state.cash<floor&&previous.cash>=floor
  const atRisk=outlook(state).lowest<floor&&outlook(previous).lowest>=floor
  if((state.autoPauseImportant??true)&&(important||cashCritical||atRisk)) {
    state.paused=true;delete state.skipUntilHour;
    pushEvent(state,`Pausa automática: ${cashCritical?'o caixa caiu abaixo da reserva configurada.':atRisk?'os compromissos previstos ultrapassam a reserva. Consulte Finanças.':important!.message}`,'alerta');
  }
  if(state.skipUntilHour!==undefined&&(state.hour>=state.skipUntilHour||state.paused)) {
    delete state.skipUntilHour;state.paused=true;
  }
  recordCareer(state,pushEvent)
  return state;
}

/** Custo estimado por unidade produzida agora, para a tela de Vendas. */
export function estimatedUnitCost(state: GameState, productId: string): number {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return 0;
  const material = unitMaterialCost(state, product)+.025*losses(state).water;
  const capacity = state.equipment
    .filter((e) => e.status === 'operando')
    .reduce((s, e) => s + equipmentReport(state, e).capacity, 0);
  if (capacity <= 0) return material;
  const hourlyOverhead =
    state.employees.reduce((s, e) => s + e.wage, 0) +
    state.equipment
      .filter((e) => e.status === 'operando')
      .reduce((s, e) => s + equipmentReport(state, e).energyPerHour*losses(state).power, 0) +
    billableStorage(state) * STORAGE_COST_PER_POINT;
  return material + (hourlyOverhead / capacity) * product.machineLoad;
}
