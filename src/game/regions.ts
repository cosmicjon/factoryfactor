// Mapa de regiões.
//
// Até aqui a fábrica existia num lugar nenhum: o prazo de entrega dependia só da
// pressa escolhida e do estado do caminhão, e o insumo chegava sempre no mesmo
// número de dias, estivesse a fábrica onde estivesse.
//
// Agora ela tem endereço, e o endereço tem consequência. As três regiões são a
// mesma escolha vista de três lados:
//
//   metrópole — perto do cliente e do fornecedor, tudo chega rápido, o metro
//               quadrado é o mais caro do jogo;
//   interior  — o meio-termo. É onde está o galpão herdado;
//   zona rural — o metro quadrado mais barato do país, e tudo demora.
//
// O jogador não escolhe "a região da empresa": ele escolhe onde ficam as
// unidades. O desempenho logístico da operação é a média das unidades que ele
// mantém, ponderada pelo tamanho de cada uma — porque o volume sai de onde o
// estoque está.

export type RegionId = 'metropole' | 'interior' | 'rural';

export interface RegionModel {
  regionId: RegionId;
  name: string;
  short: string;
  description: string;
  /** Multiplicador do tempo de viagem da carga até o cliente. */
  deliveryFactor: number;
  /** Multiplicador do prazo de chegada do material comprado. */
  supplyFactor: number;
  /** Multiplicador do frete por peça quando não há frota própria. */
  freightFactor: number;
  /** Quanto o metro quadrado custa em relação ao interior. Referência do catálogo. */
  priceFactor: number;
  /** Resumo do efeito logístico, em uma linha. */
  logistics: string;
}

export const REGIONS: RegionModel[] = [
  {
    regionId: 'metropole',
    name: 'Centro de metrópole',
    short: 'Metrópole',
    description:
      'Distrito industrial dentro da região metropolitana. Cliente, fornecedor e transportadora ' +
      'a poucos quilômetros — e o aluguel mais caro do país.',
    deliveryFactor: 0.65,
    supplyFactor: 0.7,
    freightFactor: 0.8,
    priceFactor: 2.6,
    logistics: 'entrega 35% mais rápida, material chega 30% antes, frete 20% mais barato',
  },
  {
    regionId: 'interior',
    name: 'Interior de cidade',
    short: 'Interior',
    description:
      'Cidade média com acesso a rodovia. É o padrão de referência do jogo, e é onde fica o ' +
      'galpão que você herdou.',
    deliveryFactor: 1,
    supplyFactor: 1,
    freightFactor: 1,
    priceFactor: 1,
    logistics: 'prazos e frete de referência',
  },
  {
    regionId: 'rural',
    name: 'Zona rural',
    short: 'Rural',
    description:
      'Galpão em estrada vicinal, longe de tudo. O metro quadrado mais barato que existe — e ' +
      'cada carga que entra ou sai paga o preço da distância.',
    deliveryFactor: 1.5,
    supplyFactor: 1.55,
    freightFactor: 1.35,
    priceFactor: 0.5,
    logistics: 'entrega 50% mais lenta, material demora 55% mais, frete 35% mais caro',
  },
];

export const regionModel = (regionId: RegionId): RegionModel =>
  REGIONS.find((r) => r.regionId === regionId) ?? REGIONS[1];

/** Ordem em que as regiões aparecem na interface: da mais cara à mais barata. */
export const REGION_ORDER: RegionId[] = ['metropole', 'interior', 'rural'];
