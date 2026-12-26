import { regularHours, scheduled } from './schedule';
import {storageAreas,storageProblem} from './warehouse'
import {effective} from './attributes'
import {needsDispatch} from './finished-goods';
// Funções derivadas. A interface nunca calcula nada por conta própria:
// pergunta aqui e mostra o resultado.

import { overtimeActive } from './workforce';
import {
  ENERGY_PRICE,
  HOURS_PER_DAY,
  SHIFT_END,
  SHIFT_HOURS,
  SHIFT_START,
  equipmentModel,
  itemModel,
  technology,
  toolModel,
  campaign as campaignById,
  market as marketById,
} from './content';
import {
  machineSlots,
  propertyCapacity,
  propertyModel,
} from './properties';
import type {
  Equipment,
  GameState,
  LedgerCategory,
  Product,
  Property,
  RoleId,
  Tool,
} from './types';

export const clamp = (v: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, v));

// ------------------------------------------------------------------ Relógio

export const dayOf = (hour: number): number => Math.floor(hour / HOURS_PER_DAY) + 1;
export const hourOfDay = (hour: number): number => hour % HOURS_PER_DAY;
export const isDayShift = (hour: number): boolean => {
  const h = hourOfDay(hour);
  return h >= SHIFT_START && h < SHIFT_END;
};
export const shiftLabel = (hour: number): string => (isDayShift(hour) ? 'Dia' : 'Noite');
export const clockLabel = (hour: number): string =>
  `${String(hourOfDay(hour)).padStart(2, '0')}:00`;

// ------------------------------------------------------------------ Pesquisa

export interface TechEffects {
  production: number;
  quality: number;
  materialSaving: number;
  wearReduction: number;
  energySaving: number;
}

export function techEffects(state: GameState): TechEffects {
  const acc: TechEffects = {
    production: 0,
    quality: 0,
    materialSaving: 0,
    wearReduction: 0,
    energySaving: 0,
  };
  for (const techId of state.completedTech) {
    const tech = technology(techId);
    if (!tech) continue;
    acc.production += tech.productionBonus ?? 0;
    acc.quality += tech.qualityBonus ?? 0;
    acc.materialSaving += tech.materialSaving ?? 0;
    acc.wearReduction += tech.wearReduction ?? 0;
    acc.energySaving += tech.energySaving ?? 0;
  }
  return acc;
}

// ------------------------------------------------------------------ Equipe

export const employeesByRole = (state: GameState, role: RoleId) =>
  state.employees.filter((e) => e.role === role);

export const roleCount = (state: GameState, role: RoleId): number =>
  employeesByRole(state, role).length;

export const averageMorale = (state: GameState): number =>
  state.employees.length === 0
    ? 70
    : state.employees.reduce((s, e) => s + e.morale, 0) / state.employees.length;

/** Supervisor coordena até 6 pessoas; acima disso o ganho satura. */
export const supervisorFactor = (state: GameState): number => {
  const supervisors = state.employees.filter(e=>scheduled(e,state.hour)&&e.role==='supervisor'&&!e.life?.pause&&!e.life?.training&&isDayShift(state.hour)).length;
  if (supervisors === 0) return 1;
  const covered = Math.min(state.employees.length, supervisors * 6);
  const share = state.employees.length === 0 ? 0 : covered / state.employees.length;
  return 1 + 0.08 * share;
};

/**
 * Folha de um dia comercial. Usa SHIFT_HOURS — a jornada real do motor, que
 * cobra hora a hora das 8h às 18h. O valor fixo de 8 horas que estava aqui
 * subestimava a folha em 20% em toda tela que a exibia.
 */
export const dailyPayroll = (state: GameState): number =>
  state.employees.reduce((sum, e) => sum + e.wage * regularHours(e,state.hour), 0);

// ------------------------------------------------------------------ Ferramentas

export interface ToolContribution {
  tool: Tool;
  name: string;
  synergy: boolean;
  capacity: number;
  quality: number;
  wearReduction: number;
}

export function toolContributions(
  state: GameState,
  eq: Equipment,
  operatorSkill: number,
): ToolContribution[] {
  const tag = equipmentModel(eq.modelId).tag;
  return eq.tools
    .map((id) => state.tools.find((t) => t.id === id))
    .filter((t): t is Tool => Boolean(t))
    .map((tool) => {
      const model = toolModel(tool.modelId);
      const synergy = model.worksWith.includes(tag);
      const alive = tool.durability > 0;
      // Parte do bônus é fixa e parte depende de quem opera a máquina.
      const skillGate =
        1 - model.operatorSkillFactor + model.operatorSkillFactor * (operatorSkill / 100);
      const gate = synergy && alive ? skillGate : 0;
      return {
        tool,
        name: model.name,
        synergy,
        capacity: model.capacityBonus * gate,
        quality: model.qualityBonus * gate,
        wearReduction: model.wearReduction * (alive ? 1 : 0),
      };
    });
}

// ------------------------------------------------------------------ Equipamento

export interface EquipmentReport {
  model: ReturnType<typeof equipmentModel>;
  /** Perícia média dos operadores alocados; 0 se não há ninguém. */
  operatorSkill: number;
  staffed: boolean;
  /** Capacidade efetiva em unidades por hora. */
  capacity: number;
  /** Qualidade efetiva entregue (0-100). */
  quality: number;
  /** Perda de integridade por hora de operação. */
  wearPerHour: number;
  /** Consumo elétrico por hora, já com economia de P&D. */
  energyPerHour: number;
  tools: ToolContribution[];
  /** Motivo pelo qual a máquina não pode operar, quando houver. */
  blocker: string | null;
}

export function equipmentReport(state: GameState, eq: Equipment): EquipmentReport {
  const model = equipmentModel(eq.modelId);
  const tech = techEffects(state);
  const operators = eq.operators
    .map((id) => state.employees.find((e) => e.id === id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  const staffed = operators.length >= model.operatorsRequired;
  const operatorSkill =
    operators.length === 0
      ? 0
      : operators.reduce((s, e) => s + effective(e), 0) / operators.length;
  const fatigue =
    operators.length === 0
      ? 0
      : operators.reduce((s, e) => s + e.fatigue, 0) / operators.length;

  const tools = toolContributions(state, eq, operatorSkill);
  const toolCapacity = tools.reduce((s, t) => s + t.capacity, 0);
  const toolQuality = tools.reduce((s, t) => s + t.quality, 0);
  const toolWear = tools.reduce((s, t) => s + t.wearReduction, 0);

  const integrityFactor = 0.55 + 0.45 * (eq.integrity / 100);
  const operatorFactor = staffed
    ? (0.6 + 0.6 * (operatorSkill / 100)) * (1 - fatigue / 250)
    : 0;

  const capacity =
    model.capacity *
    eq.speed *
    integrityFactor *
    operatorFactor *
    (1 + toolCapacity) *
    (1 + tech.production) *
    supervisorFactor(state);

  const quality = clamp(
    model.baseQuality +
      toolQuality +
      tech.quality +
      (operatorSkill - 50) * 0.25 +
      (eq.integrity - 100) * 0.25 -
      Math.max(0, eq.speed - 1) * 22 +
      (supervisorFactor(state)>1 ? 2 : 0),
    20,
    99,
  );

  const maintenanceStaff = state.employees.some(e=>e.role==='manutencao'&&scheduled(e,state.hour)) ? 0.7 : 1;
  const wearPerHour =
    model.wearPerHour *
    Math.pow(eq.speed, 1.5) *
    clamp(1 - toolWear, 0.35, 1.4) *
    (1 - tech.wearReduction) *
    maintenanceStaff;

  const energyPerHour = model.powerDraw * eq.speed * (1 - tech.energySaving) * ENERGY_PRICE;

  let blocker: string | null = null;
  if (eq.status === 'manutencao') blocker = 'Na oficina — volta quando a revisão terminar';
  else if (eq.status === 'quebrado') blocker = 'Quebrada — só volta depois do conserto';
  else if (!staffed)
    blocker = `Falta ${model.operatorsRequired - operators.length} operador(es) nesta máquina`;

  return {
    model,
    operatorSkill,
    staffed,
    capacity,
    quality,
    wearPerHour,
    energyPerHour,
    tools,
    blocker,
  };
}

/** Máquina ligada e dentro do turno escolhido — é o que de fato produz nesta hora. */
export const isRunningNow = (state: GameState, eq: Equipment): boolean =>
  eq.status === 'operando' &&
  !state.employees.some(e => eq.operators.includes(e.id) && !scheduled(e,state.hour)) &&
  (isDayShift(state.hour) || eq.nightShift || overtimeActive(state, eq));

/** Capacidade somada das máquinas que estão produzindo neste momento. */
export const plantCapacity = (state: GameState): number =>
  state.equipment
    .filter((e) => isRunningNow(state, e))
    .reduce((sum, e) => sum + equipmentReport(state, e).capacity, 0);

/** Capacidade das máquinas ligadas, ignorando o turno — a base do dia comercial. */
export const shiftCapacity = (state: GameState): number =>
  state.equipment
    .filter((e) => e.status === 'operando')
    .reduce((sum, e) => sum + equipmentReport(state, e).capacity, 0);

/**
 * Teto teórico: o que as máquinas fariam num dia se nada as parasse — sem falta
 * de material, sem quebra, sem galpão cheio, sem troca de produto.
 */
export function theoreticalDailyOutput(state: GameState): number {
  return state.equipment.reduce((sum, e) => {
    if (e.status === 'quebrado') return sum;
    const hours = e.nightShift ? HOURS_PER_DAY : SHIFT_HOURS;
    return sum + equipmentReport(state, e).capacity * hours;
  }, 0);
}

/** Média de peças por dia efetivamente produzidas na última semana fechada. */
export function realizedDailyOutput(state: GameState): number {
  const week = state.history.slice(-7);
  if (week.length === 0) return 0;
  return week.reduce((sum, h) => sum + h.produced, 0) / week.length;
}

/**
 * Quantas peças a fábrica entrega num dia — o número que dimensiona contrato.
 *
 * O cálculo antigo era só o teto teórico, e mentia por quase o dobro: ignorava
 * material acabando, máquina na oficina, galpão cheio e o tempo que a linha
 * passa parada. Contrato dimensionado por esse número nascia impossível, e o
 * cartão da proposta dizia ao jogador que cabia.
 *
 * Agora a realidade manda: assim que existe uma semana de histórico, vale a
 * média do que saiu de fato, limitada pelo teto teórico. Máquina nova só entra
 * na conta depois de produzir — errar para o lado conservador custa uma
 * proposta menor; errar para o outro custa multa e contrato rompido.
 */
export function dailyOutputEstimate(state: GameState): number {
  const teto = theoreticalDailyOutput(state);
  if (state.history.length === 0) return teto;
  const real = realizedDailyOutput(state);
  const peso = Math.min(1, state.history.length / 7);
  return Math.min(teto, teto * (1 - peso) + real * peso);
}

/** Capacidade teórica caso todas as máquinas estivessem operando. */
export const nominalCapacity = (state: GameState): number =>
  state.equipment.reduce((sum, e) => sum + equipmentReport(state, e).capacity, 0);

export function plantQuality(state: GameState): number {
  const running = state.equipment.filter((e) => e.status === 'operando');
  const pool = running.length > 0 ? running : state.equipment;
  if (pool.length === 0) return 0;
  const reports = pool.map((e) => equipmentReport(state, e));
  const totalCap = reports.reduce((s, r) => s + Math.max(r.capacity, 0.001), 0);
  return reports.reduce((s, r) => s + r.quality * Math.max(r.capacity, 0.001), 0) / totalCap;
}

// ------------------------------------------------------------------ Estoque

export const stockLine = (state: GameState, itemId: string) =>
  state.stock.find((s) => s.itemId === itemId);

export const stockQty = (state: GameState, itemId: string): number =>
  stockLine(state, itemId)?.qty ?? 0;

export const finishedTotal = (state: GameState): number =>
  Object.values(state.finishedGoods).reduce((s, q) => s + q, 0);

export function availableCash(state:GameState):number {
  return state.cash - (state.escrow?.entries ?? []).reduce((n,e)=>n+e.cash,0);
}

export const storageUsed=(s:GameState)=>storageAreas(s).used
export const storageCapacity=(s:GameState)=>storageAreas(s).capacity

/**
 * Devolver uma unidade locada é possível? O que estiver guardado e as máquinas
 * instaladas precisam caber no que sobra — senão a carga ficaria na rua.
 *
 * Vive aqui, e não em properties.ts, porque precisa de `storageUsed`: é o lado
 * da dependência que pode enxergar os dois.
 */
export function canRelease(state: GameState, unit: Property): string | null {
  if (unit.tenure !== 'alugado') return 'Só é possível devolver imóvel alugado.';
  if ((state.properties ?? []).length <= 1) return 'A fábrica precisa de pelo menos uma unidade.';

  const model = propertyModel(unit.propertyId);
  const issue=storageProblem(state,{...state,properties:state.properties.filter(p=>p.id!==unit.id),modules:state.modules?.filter(c=>c.lot!==unit.propertyId)})
  if(issue)return issue+' sem espaço para o estoque e as reservas.'
  if (state.equipment.length > machineSlots(state) - model.machineSlots) {
    return `As ${state.equipment.length} máquinas não cabem nas vagas que sobrariam.`;
  }
  return null;
}

export const stockValue = (state: GameState): number =>
  state.stock.reduce((s, line) => s + line.qty * line.avgCost, 0);

// ------------------------------------------------------------------ Produto

export const activeProducts = (state: GameState): Product[] =>
  state.products.filter((p) => p.unlocked && p.active);

/** Custo de material por unidade, já com economia de P&D. */
export function unitMaterialCost(state: GameState, product: Product): number {
  const saving = 1 - techEffects(state).materialSaving;
  return product.bom.reduce((sum, line) => {
    const held = stockLine(state, line.itemId);
    const cost = held && held.qty > 0 ? held.avgCost : itemModel(line.itemId).unitCost;
    return sum + line.qty * saving * cost;
  }, 0);
}

/** Quantas unidades o estoque atual comporta para este produto. */
export function buildableUnits(state: GameState, product: Product): number {
  const saving = 1 - techEffects(state).materialSaving;
  let limit = Infinity;
  for (const line of product.bom) {
    const need = line.qty * saving;
    if (need <= 0) continue;
    limit = Math.min(limit, stockQty(state, line.itemId) / need);
  }
  return limit === Infinity ? 0 : Math.floor(limit);
}

export const marketingBoost = (state: GameState): number =>
  state.activeCampaigns.reduce((sum, active) => {
    const model = campaignById(active.campaignId);
    return sum + (model ? model.demandBoost : 0);
  }, 0);

export function counterPrice(price: number, discount: number): number {
  return Math.round(Math.round(price * 100) * (1 - discount) + 1e-8) / 100;
}

// A resistência aumenta acima de 150% da referência e fecha o mercado em 200%.
export function priceResponse(price: number, reference: number): number {
  if (!Number.isFinite(price) || price <= 0 || !(reference > 0)) return 0;
  const ratio = price / reference;
  return Math.min(ratio ** -1.6, 2.4) * clamp(4 - 2 * ratio, 0, 1);
}

/** Demanda diária estimada do balcão, incluindo mercados externos. */
import {loss} from './pickups'
export function demandFor(state: GameState, product: Product): number {
  const effectivePrice = counterPrice(product.price, state.strategy.discount);
  const priceFactor = priceResponse(effectivePrice, product.referencePrice);
  if (!priceFactor) return 0;
  const quality = plantQuality(state);
  const qualityFactor = clamp(0.55 + 0.65 * (quality / 100), 0.4, 1.3);
  const reputationFactor = 1 + (state.reputation - 50) / 220;
  const salesTeam = 1 + Math.min(state.employees.filter(e=>e.role==='vendedor'&&scheduled(e,state.hour)).length * 0.12, 0.36);
  const positioning =
    state.strategy.positioning === 'custo'
      ? 1.15
      : state.strategy.positioning === 'premium'
        ? 0.82
        : 1;

  const local =
    product.baseDemand *
    qualityFactor *
    reputationFactor *
    salesTeam *
    positioning *
    (1 + marketingBoost(state))*(1+(state.administration?.reach?.day===dayOf(state.hour)?state.administration.reach.boost:0));

  const external = state.activeMarkets.reduce((sum, active) => {
    const model = marketById(active.marketId);
    if (!model) return sum;
    const share = product.baseDemand / 90;
    return sum + model.demand * share * qualityFactor;
  }, 0);

  return Math.max(0, (local + external) * priceFactor * (1-loss(state)/100));
}

// ------------------------------------------------------------------ Finanças

export interface DreLine {
  category: LedgerCategory;
  label: string;
  amount: number;
}

const CATEGORY_LABELS: Record<LedgerCategory, string> = {
  venda: 'Vendas no balcão',
  contrato: 'Receita de contratos',
  insumo: 'Compra de material (vai para o depósito)',
  cmv: 'Material usado nas peças',
  salario: 'Folha de pagamento',
  manutencao: 'Manutenção',
  energia: 'Energia elétrica',
  frete: 'Fretes',
  armazenagem: 'Armazenagem',
  taxas:'Taxas e encargos',sucata:'Gestão de sucata',
  investimento: 'Investimentos e aportes',
  multa: 'Multas contratuais',
  marketing: 'Marketing',
  pesquisa: 'Pesquisa e desenvolvimento',
  aluguel: 'Aluguel de imóvel',
  emprestimo: 'Financiamento (liberação e amortização)',
  juros: 'Juros e encargos',
  aporte: 'Aporte de acionista',
  dividendo: 'Dividendos distribuídos',
  recrutamento: 'Recrutamento e seleção',
  outros: 'Outros',
};

export const categoryLabel = (c: LedgerCategory): string => CATEGORY_LABELS[c];

export interface Dre {
  from: number;
  to: number;
  revenue: DreLine[];
  expenses: DreLine[];
  totalRevenue: number;
  totalExpenses: number;
  result: number;
  margin: number;
}

/**
 * Resultado dos últimos `days` dias, incluindo o dia corrente.
 *
 * Compra de material não entra: encher o depósito é trocar dinheiro por estoque.
 * O que entra é o material que virou peça (categoria `cmv`), no dia em que virou.
 */
export function dre(state: GameState, days: number): Dre {
  const today = dayOf(state.hour);
  const from = Math.max(1, today - days + 1);
  const slice = state.ledger.filter(
    (e) => e.day >= from && e.category !== 'investimento' && (e.flow ?? 'ambos') !== 'caixa',
  );

  const group = (predicate: (amount: number) => boolean): DreLine[] => {
    const map = new Map<LedgerCategory, number>();
    for (const entry of slice) {
      if (!predicate(entry.amount)) continue;
      map.set(entry.category, (map.get(entry.category) ?? 0) + Math.abs(entry.amount));
    }
    return [...map.entries()]
      .map(([category, amount]) => ({ category, label: CATEGORY_LABELS[category], amount }))
      .sort((a, b) => b.amount - a.amount);
  };

  const revenue = group((a) => a > 0);
  const expenses = group((a) => a < 0);
  const totalRevenue = revenue.reduce((s, l) => s + l.amount, 0);
  const totalExpenses = expenses.reduce((s, l) => s + l.amount, 0);
  const result = totalRevenue - totalExpenses;

  return {
    from,
    to: today,
    revenue,
    expenses,
    totalRevenue,
    totalExpenses,
    result,
    margin: totalRevenue > 0 ? result / totalRevenue : 0,
  };
}

// ------------------------------------------------------------------ KPIs

export interface Kpis {
  capacity: number;
  quality: number;
  morale: number;
  storagePct: number;
  cashRunwayDays: number;
  ordersInTransit: number;
  activeContracts: number;
}

export function kpis(state: GameState): Kpis {
  const week = dre(state, 7);
  const dailyBurn = week.totalExpenses / Math.max(1, Math.min(7, dayOf(state.hour)));
  return {
    capacity: plantCapacity(state),
    quality: plantQuality(state),
    morale: averageMorale(state),
    storagePct: (storageUsed(state) / Math.max(1, storageCapacity(state))) * 100,
    cashRunwayDays: dailyBurn > 0 ? state.cash / dailyBurn : Infinity,
    ordersInTransit: state.shipments.filter((s) => s.status === 'em_transito').length,
    activeContracts: state.contracts.filter((c) => c.status === 'ativo').length,
  };
}

export const isUnlocked = (state: GameState, feature: string): boolean =>
  (state.unlocked as string[]).includes(feature);

export const formatMoney = (value: number): string =>
  `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const formatInt = (value: number): string =>
  value.toLocaleString('pt-BR', { maximumFractionDigits: 0 });

export function expectedCounterSales(state:GameState):number {
  const share=state.contracts.some(c=>needsDispatch(state,c))?1-state.strategy.contractShare:1;
  const exclusive=new Set(state.contracts.filter(c=>needsDispatch(state,c)&&c.kind==='exclusivo').map(c=>c.productId));
  return activeProducts(state).filter(p=>!exclusive.has(p.id)).reduce((sum,p)=>sum+demandFor(state,p),0)*(18.5/24)*share;
}
