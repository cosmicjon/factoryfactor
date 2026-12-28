import {shortDate} from './calendar'
import {MIXED_SLOTS,RACK_LEVELS,RACK_BAYS,RACK_CAPACITY} from './storage-expansion';
import {plots,extras,inside,storeBonus} from "./modular";
// Imóveis: a unidade de operação e as filiais.
//
// O galpão era um número solto no estado (`storageCapacity`) que só crescia por
// um botão de "ampliar" na estação Estoque. Não tinha lugar, não tinha custo
// mensal e não tinha limite de máquina — a fábrica podia ter vinte prensas num
// barracão de 900 pontos.
//
// Agora a operação ocupa imóveis de verdade. Cada um tem região, tamanho,
// capacidade de armazenagem, vagas de máquina e uma forma de aquisição:
//
//   locação      — mensalidade, entra rápido, não é seu;
//   financiamento — 20% de entrada e parcela, liberado com 90 dias de operação;
//   aquisição    — à vista, caro, sem mensalidade nenhuma depois.
//
// O jogador começa com um galpão herdado no interior, sem custo. Tudo o mais é
// decisão dele — e a soma das unidades é que define a capacidade, as vagas de
// máquina e o desempenho logístico da operação.

// Este arquivo não importa `selectors.ts` de propósito: é o contrário que
// acontece — a capacidade de armazenagem passou a sair daqui. Tudo o que
// precisa de um selector (como saber se dá para devolver uma unidade) vive em
// selectors.ts, que pode importar os dois lados sem criar ciclo.
import { DAYS_PER_MONTH } from './calendar';
import { HOURS_PER_DAY } from './content';
import { REGIONS, regionModel, type RegionId } from './regions';
import type { GameState, PropertyTenure } from './types';

/** Dias de operação exigidos para financiar imóvel. Mesma régua do crédito. */
export const PROPERTY_CREDIT_DAY = 90;

/** Entrada exigida no financiamento imobiliário. */
export const DOWN_PAYMENT = 0.2;

/** Juro mensal do crédito imobiliário — menor que o de capital de giro. */
export const PROPERTY_RATE = 0.014;

/** Prazos oferecidos, em meses de 30 dias. */
export const PROPERTY_TERMS = [24, 36, 48];

export type PropertySize = 'pequeno' | 'medio' | 'grande';

export interface PropertyModel {
  propertyId: string;
  name: string;
  region: RegionId;
  size: PropertySize;
  /** Pontos de armazenagem que o imóvel acrescenta. */
  capacity: number;
  /** Quantas máquinas cabem no salão. */
  machineSlots: number;
  /** Mensalidade da locação. */
  monthlyRent: number;
  /** Preço de compra à vista. */
  price: number;
  /** Falso para o galpão herdado: não está no mercado. */
  acquirable: boolean;
  description: string;
}

export const SIZE_LABEL: Record<PropertySize, string> = {
  pequeno: 'Pequeno',
  medio: 'Médio',
  grande: 'Grande',
};

export const TENURE_LABEL: Record<PropertyTenure, string> = {
  herdado: 'herdado',
  alugado: 'alugado',
  financiado: 'financiado',
  proprio: 'próprio',
};

export const PROPERTIES: PropertyModel[] = [

  {
    propertyId: 'heranca-interior',
    name: 'Galpão da família',
    region: 'interior',
    size: 'pequeno',
    capacity: 900,
    machineSlots: 3,
    monthlyRent: 0,
    price: 0,
    acquirable: false,
    description:
      'O barracão que você herdou, num bairro industrial de cidade média. Está pago, é seu, e ' +
      'não custa nada por mês. Cabe pouco — mas é de onde tudo começa.',
  },

  // ----------------------------------------------------------- Metrópole
  {
    propertyId: 'metro-pequeno',
    name: 'Box industrial — condomínio logístico',
    region: 'metropole',
    size: 'pequeno',
    capacity: 600,
    machineSlots: 2,
    monthlyRent: 2340,
    price: 234000,
    acquirable: true,
    description:
      'Módulo pequeno dentro de um condomínio às margens do anel viário. Cabe pouco, mas é o ' +
      'endereço mais rápido do jogo para receber material e despachar carga.',
  },
  {
    propertyId: 'metro-medio',
    name: 'Galpão logístico metropolitano',
    region: 'metropole',
    size: 'medio',
    capacity: 1400,
    machineSlots: 4,
    monthlyRent: 5200,
    price: 572000,
    acquirable: true,
    description:
      'Pé-direito alto e doca coberta, a vinte minutos de três clientes industriais. A ' +
      'mensalidade é o dobro do que a maior parte das fábricas pequenas fatura por semana.',
  },
  {
    propertyId: 'metro-grande',
    name: 'Centro de distribuição metropolitano',
    region: 'metropole',
    size: 'grande',
    capacity: 3000,
    machineSlots: 8,
    monthlyRent: 12200,
    price: 1352000,
    acquirable: true,
    description:
      'A unidade dos sonhos: oito vagas de máquina no melhor endereço logístico do país. Só se ' +
      'paga com contrato grande e cadência constante.',
  },

  // ------------------------------------------------------------ Interior
  {
    propertyId: 'interior-pequeno',
    name: 'Barracão de esquina',
    region: 'interior',
    size: 'pequeno',
    capacity: 600,
    machineSlots: 2,
    monthlyRent: 900,
    price: 90000,
    acquirable: true,
    description:
      'Barracão simples num bairro de oficinas. Serve de depósito auxiliar sem pesar no caixa.',
  },
  {
    propertyId: 'interior-medio',
    name: 'Galpão do distrito industrial',
    region: 'interior',
    size: 'medio',
    capacity: 1400,
    machineSlots: 4,
    monthlyRent: 2000,
    price: 220000,
    acquirable: true,
    description:
      'Distrito industrial da cidade, com acesso direto à rodovia. O passo natural depois que o ' +
      'galpão da família aperta.',
  },
  {
    propertyId: 'interior-grande',
    name: 'Complexo fabril do interior',
    region: 'interior',
    size: 'grande',
    capacity: 3000,
    machineSlots: 8,
    monthlyRent: 4700,
    price: 520000,
    acquirable: true,
    description:
      'Duas naves e pátio de manobra. Volume de metrópole por preço de interior — em troca de ' +
      'prazos de interior.',
  },

  // ---------------------------------------------------------------- Rural
  {
    propertyId: 'rural-medio',
    name: 'Antigo armazém de beneficiamento',
    region: 'rural',
    size: 'medio',
    capacity: 1400,
    machineSlots: 4,
    monthlyRent: 1000,
    price: 110000,
    acquirable: true,
    description:
      'Armazém agrícola reformado em estrada vicinal. Espaço de sobra por quase nada — e cada ' +
      'caminhão que sai dali gasta meio dia só para chegar ao asfalto.',
  },
  {
    propertyId: 'rural-grande',
    name: 'Fazenda industrial',
    region: 'rural',
    size: 'grande',
    capacity: 3000,
    machineSlots: 8,
    monthlyRent: 2350,
    price: 260000,
    acquirable: true,
    description:
      'Oito vagas de máquina e três mil pontos de armazenagem pelo preço de um galpão médio no ' +
      'interior. Só faz sentido para quem vende por contrato e não depende de pressa.',
  },
];

export const propertyModel = (propertyId: string): PropertyModel =>
  [...PROPERTIES,...plots].find((p) => p.propertyId === propertyId) ?? PROPERTIES[0];

/** O catálogo que aparece no mercado, sem o galpão herdado. */
export const MARKET_PROPERTIES = PROPERTIES.filter((p) => p.acquirable);

// ------------------------------------------------------------- Derivações

/** Capacidade de armazenagem somada de todas as unidades ocupadas. */
export const propertyCapacity = (state: GameState): number =>
  MIXED_SLOTS*RACK_CAPACITY/(RACK_LEVELS*RACK_BAYS) + storeBonus(state) + (state.properties ?? []).reduce((sum, p) => sum + propertyModel(p.propertyId).capacity, 0);

/** Vagas de máquina somadas. Comprar equipamento acima disso é recusado. */
export const machineSlots = (state: GameState): number =>
  inside(state,"bay").length-3+extras(state,"bay").length + (state.properties ?? []).reduce((sum, p) => sum + propertyModel(p.propertyId).machineSlots, 0);

/** Aluguel mensal somado das unidades locadas. */
export const monthlyRent = (state: GameState): number =>
  (state.properties ?? [])
    .filter((p) => p.tenure === 'alugado')
    .reduce((sum, p) => sum + propertyModel(p.propertyId).monthlyRent, 0);

/** Custo diário do aluguel, cobrado no fechamento de cada dia. */
export const dailyRent = (state: GameState): number => monthlyRent(state) / DAYS_PER_MONTH;

export interface LogisticsProfile {
  deliveryFactor: number;
  supplyFactor: number;
  freightFactor: number;
  /** Região que mais pesa na média, para a interface nomear a operação. */
  dominant: RegionId;
}

/**
 * Desempenho logístico da operação.
 *
 * É a média das unidades ponderada pela capacidade de cada uma: o volume sai de
 * onde o estoque está. Assim um box pequeno na metrópole ajuda um pouco, e não
 * vira um atalho barato para ter logística de metrópole com galpão rural.
 */
export function logisticsProfile(state: GameState): LogisticsProfile {
  const units = (state.properties ?? []).filter(p=>!p.propertyId.startsWith("lote-"));
  const padrao = regionModel('interior');
  if (units.length === 0) {
    return {
      deliveryFactor: padrao.deliveryFactor,
      supplyFactor: padrao.supplyFactor,
      freightFactor: padrao.freightFactor,
      dominant: 'interior',
    };
  }

  let peso = 0;
  let delivery = 0;
  let supply = 0;
  let freight = 0;
  const porRegiao = new Map<RegionId, number>();

  for (const unit of units) {
    const model = propertyModel(unit.propertyId);
    const region = regionModel(model.region);
    const w = Math.max(1, model.capacity);
    peso += w;
    delivery += region.deliveryFactor * w;
    supply += region.supplyFactor * w;
    freight += region.freightFactor * w;
    porRegiao.set(model.region, (porRegiao.get(model.region) ?? 0) + w);
  }

  const dominant = [...porRegiao.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return {
    deliveryFactor: delivery / peso,
    supplyFactor: supply / peso,
    freightFactor: freight / peso,
    dominant,
  };
}

/** Prazo real de chegada de um item, em dias, já com o efeito da região. */
export const effectiveLeadTime = (state: GameState, baseDays: number): number =>
  Math.max(1, Math.round(baseDays * logisticsProfile(state).supplyFactor));

/** Distribuição da operação por região, para o mapa da interface. */
export function regionFootprint(state: GameState): { region: RegionId; units: number; capacity: number }[] {
  return REGIONS.map((region) => {
    const units = (state.properties ?? []).filter(
      (p) => propertyModel(p.propertyId).region === region.regionId,
    );
    return {
      region: region.regionId,
      units: units.length,
      capacity: units.reduce((sum, p) => sum + propertyModel(p.propertyId).capacity, 0),
    };
  });
}

// ------------------------------------------------------------ Aquisição

/** Caução da locação: um mês adiantado. */
export const rentDeposit = (model: PropertyModel): number => model.monthlyRent;

/** Entrada exigida no financiamento. */
export const downPaymentFor = (model: PropertyModel): number =>
  Math.round(model.price * DOWN_PAYMENT);

/** Valor financiado depois da entrada. */
export const financedAmount = (model: PropertyModel): number =>
  model.price - downPaymentFor(model);

/** O que falta para o financiamento imobiliário abrir. */
export function missingForPropertyCredit(state: GameState): string[] {
  const day = Math.floor(state.hour / HOURS_PER_DAY) + 1;
  if (day < PROPERTY_CREDIT_DAY) {
    return [`Crédito em ${shortDate(PROPERTY_CREDIT_DAY)}`];
  }
  return [];
}

/** A unidade já está ocupada pela fábrica? */
export const occupies = (state: GameState, propertyId: string): boolean =>
  (state.properties ?? []).some((p) => p.propertyId === propertyId);

// Match existing machine bays by location before filling new or vacated slots.
export function plannedState(state:GameState,modules:NonNullable<GameState['modules']>):GameState{
 const result={...state,modules}
 function positions(s:GameState){
   const primary=inside(s,'bay'),remote=extras(s,'bay')
   const name=(c:typeof primary[number])=>c.lot+'/'+c.i
   return [...primary.map(name),...Array.from({length:machineSlots(s)-primary.length-remote.length},(_,n)=>'legacy/'+n),...remote.map(name)]
 }
 const before=positions(state),after=positions(result)
 const free=new Set(after.map((_,i)=>i))
 const order=state.equipment.map((_,i)=>{
   const target=after.indexOf(before[state.slotOrder?.[i]??i])
   return free.delete(target)?target:-1
 })
 const vacancies=[...free]
 result.slotOrder=[...order.map(i=>i<0?vacancies.shift()??-1:i),...vacancies]
 return result
}
