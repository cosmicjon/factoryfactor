// Projetos de produto do P&D.
//
// O laboratório fazia uma coisa só: melhorar o que já existia. O catálogo era
// fixo em três peças e, depois de liberar o Redutor, a pesquisa virava uma
// gaveta de bônus percentuais.
//
// Aqui entra a outra metade: o P&D também PROJETA produto novo. Os projetos são
// pré-definidos e organizados em cinco famílias, cada uma com um material base e
// um processo dominante. Dentro da família os projetos formam corrente — o
// segundo exige o primeiro —, então escolher família é escolher em que a fábrica
// vai ser boa, não só qual bônus comprar.
//
// Nada aqui é sorteado: o jogador vê a árvore inteira desde o primeiro dia.

import { equipmentModel } from './content';
import { plantQuality } from './selectors';
import type {
  GameState,
  Product,
  ProductBlueprint,
  ProductFamily,
  ProductFamilyId,
} from './types';

export const PRODUCT_FAMILIES: ProductFamily[] = [
  {
    familyId: 'estrutural',
    name: 'Estruturas e suportes',
    description:
      'Chapa de aço e perfil de alumínio dobrados e soldados. Processo simples, giro alto, ' +
      'margem apertada — é onde a fábrica aprende a fazer volume.',
    preferredTag: 'manual',
  },
  {
    familyId: 'enclausuramento',
    name: 'Gabinetes e enclausuramento',
    description:
      'Polímero e chapa fina com acabamento pintado. Vale pelo acabamento: cliente compra a ' +
      'aparência tanto quanto a peça.',
    preferredTag: 'manual',
  },
  {
    familyId: 'transmissao',
    name: 'Transmissão mecânica',
    description:
      'Eixo, rolamento e bloco fundido usinados com tolerância apertada. Exige torno no galpão ' +
      'e paga o dobro do resto do catálogo.',
    preferredTag: 'usinagem',
  },
  {
    familyId: 'fluidos',
    name: 'Hidráulica e pneumática',
    description:
      'Corpos usinados com vedação. Qualquer folga vira vazamento: é a família mais sensível ao ' +
      'acabamento da linha.',
    preferredTag: 'usinagem',
  },
  {
    familyId: 'eletroeletronico',
    name: 'Eletroeletrônicos',
    description:
      'Cobre, placa comprada pronta e montagem em série. Material caro e demanda alta — só ' +
      'fecha conta com linha automatizada.',
    preferredTag: 'automatizado',
  },
];

export const productFamily = (familyId: ProductFamilyId): ProductFamily =>
  PRODUCT_FAMILIES.find((f) => f.familyId === familyId) ?? PRODUCT_FAMILIES[0];

export const PRODUCT_BLUEPRINTS: ProductBlueprint[] = [
  // ------------------------------------------------------------ Estrutural
  {
    blueprintId: 'bp-perfil',
    family: 'estrutural',
    name: 'Perfil Estrutural Leve',
    sku: 'PEL-110',
    description:
      'Perfil de alumínio para montagem de estruturas. Leve, rápido de fazer e vendido aos montes.',
    pitch: 'Volume puro: a peça mais rápida de produzir do catálogo.',
    cost: 70,
    researchDays: 5,
    bom: [
      { itemId: 'aluminio', qty: 1.2 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 0.8,
    referencePrice: 58,
    baseDemand: 78,
  },
  {
    blueprintId: 'bp-plataforma',
    family: 'estrutural',
    name: 'Plataforma Modular',
    sku: 'PLM-140',
    description:
      'Conjunto soldado de aço e alumínio para carga. Ocupa mais máquina e paga muito melhor por peça.',
    pitch: 'Sobe a margem da família sem sair do processo que a fábrica já domina.',
    cost: 120,
    researchDays: 8,
    bom: [
      { itemId: 'aco-1020', qty: 2.6 },
      { itemId: 'aluminio', qty: 1 },
      { itemId: 'tinta', qty: 0.2 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 1.9,
    referencePrice: 168,
    baseDemand: 34,
    requiresBlueprint: 'bp-perfil',
    requiresQuality: 74,
  },

  // ------------------------------------------------------ Enclausuramento
  {
    blueprintId: 'bp-caixa-passagem',
    family: 'enclausuramento',
    name: 'Caixa de Passagem',
    sku: 'CXP-120',
    description:
      'Caixa plástica com vedação para instalação elétrica. Peça pequena, barata e de giro constante.',
    pitch: 'Entrada barata na família de acabamento, sem exigir máquina nova.',
    cost: 65,
    researchDays: 5,
    bom: [
      { itemId: 'polimero', qty: 1.1 },
      { itemId: 'vedacao', qty: 1 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 0.9,
    referencePrice: 52,
    baseDemand: 64,
  },
  {
    blueprintId: 'bp-painel',
    family: 'enclausuramento',
    name: 'Painel de Comando',
    sku: 'PNC-260',
    description:
      'Gabinete metálico pintado, com vedação e furação para instrumentos. Vive ou morre pelo acabamento.',
    pitch: 'A peça que transforma acabamento alto em preço alto.',
    cost: 145,
    researchDays: 9,
    bom: [
      { itemId: 'aco-1020', qty: 1.6 },
      { itemId: 'polimero', qty: 0.8 },
      { itemId: 'vedacao', qty: 2 },
      { itemId: 'tinta', qty: 0.35 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 2.1,
    referencePrice: 214,
    baseDemand: 28,
    requiresBlueprint: 'bp-caixa-passagem',
    requiresTech: 'cep',
    requiresQuality: 80,
  },

  // ----------------------------------------------------------- Transmissão
  {
    blueprintId: 'bp-acoplamento',
    family: 'transmissao',
    name: 'Acoplamento Flexível',
    sku: 'ACF-210',
    description:
      'Une dois eixos absorvendo desalinhamento. Usinagem simples, mas não sai de bancada manual.',
    pitch: 'Primeiro passo da usinagem: exige torno e abre o resto da família.',
    cost: 110,
    researchDays: 7,
    bom: [
      { itemId: 'fundido', qty: 1 },
      { itemId: 'mola', qty: 2 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 1.7,
    referencePrice: 172,
    baseDemand: 30,
    requiresEquipmentTag: 'usinagem',
  },
  {
    blueprintId: 'bp-caixa-engrenagem',
    family: 'transmissao',
    name: 'Caixa de Engrenagens',
    sku: 'CXE-420',
    description:
      'Conjunto fechado de engrenagens em banho de óleo. A peça mais cara que a fábrica consegue fazer.',
    pitch: 'O maior preço por peça do jogo — e a maior carga de máquina.',
    cost: 190,
    researchDays: 12,
    bom: [
      { itemId: 'fundido', qty: 2 },
      { itemId: 'eixo', qty: 2 },
      { itemId: 'rolamento', qty: 4 },
      { itemId: 'lubrificante', qty: 0.4 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 3.4,
    referencePrice: 486,
    baseDemand: 14,
    requiresBlueprint: 'bp-acoplamento',
    requiresTech: 'preditiva',
    requiresQuality: 86,
  },

  // --------------------------------------------------------------- Fluidos
  {
    blueprintId: 'bp-cilindro',
    family: 'fluidos',
    name: 'Cilindro Pneumático',
    sku: 'CIP-330',
    description:
      'Corpo usinado com haste e vedação. Folga de centésimo vira vazamento e devolução.',
    pitch: 'Paga bem e castiga acabamento baixo: só rende com a linha sob controle.',
    cost: 150,
    researchDays: 9,
    bom: [
      { itemId: 'aluminio', qty: 1.4 },
      { itemId: 'eixo', qty: 1 },
      { itemId: 'vedacao', qty: 3 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 2.2,
    referencePrice: 268,
    baseDemand: 24,
    requiresEquipmentTag: 'usinagem',
    requiresTech: 'cep',
    requiresQuality: 82,
  },
  {
    blueprintId: 'bp-valvula',
    family: 'fluidos',
    name: 'Válvula de Controle',
    sku: 'VLC-380',
    description:
      'Corpo fundido usinado com sede de vedação e mola calibrada. Item de catálogo de fabricante grande.',
    pitch: 'Margem de peça técnica com demanda estável de manutenção industrial.',
    cost: 205,
    researchDays: 13,
    bom: [
      { itemId: 'fundido', qty: 1.5 },
      { itemId: 'vedacao', qty: 4 },
      { itemId: 'mola', qty: 2 },
      { itemId: 'tinta', qty: 0.15 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 3,
    referencePrice: 412,
    baseDemand: 16,
    requiresBlueprint: 'bp-cilindro',
    requiresQuality: 88,
  },

  // ------------------------------------------------------ Eletroeletrônico
  {
    blueprintId: 'bp-bobina',
    family: 'eletroeletronico',
    name: 'Bobina Industrial',
    sku: 'BOB-150',
    description:
      'Enrolamento de cobre sobre núcleo, com verniz de proteção. Material caro, processo repetitivo.',
    pitch: 'Abre a família mais cara em material e a de maior demanda do mercado.',
    cost: 160,
    researchDays: 10,
    bom: [
      { itemId: 'cobre', qty: 0.6 },
      { itemId: 'polimero', qty: 0.4 },
      { itemId: 'tinta', qty: 0.1 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 1.5,
    referencePrice: 196,
    baseDemand: 52,
    requiresEquipmentTag: 'automatizado',
  },
  {
    blueprintId: 'bp-modulo',
    family: 'eletroeletronico',
    name: 'Módulo de Acionamento',
    sku: 'MDA-470',
    description:
      'Bobina, placa eletrônica e gabinete montados e testados. O produto mais completo do catálogo.',
    pitch: 'Demanda alta e preço alto — e o BOM mais caro do jogo se a linha parar.',
    cost: 240,
    researchDays: 15,
    bom: [
      { itemId: 'cobre', qty: 0.5 },
      { itemId: 'placa', qty: 1 },
      { itemId: 'polimero', qty: 1.2 },
      { itemId: 'vedacao', qty: 1 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 2.8,
    referencePrice: 528,
    baseDemand: 30,
    requiresBlueprint: 'bp-bobina',
    requiresTech: 'setup-rapido',
    requiresQuality: 84,
  },
];

export const blueprint = (blueprintId: string): ProductBlueprint | undefined =>
  PRODUCT_BLUEPRINTS.find((b) => b.blueprintId === blueprintId);

export const blueprintsOfFamily = (familyId: ProductFamilyId): ProductBlueprint[] =>
  PRODUCT_BLUEPRINTS.filter((b) => b.family === familyId);

/**
 * O que ainda falta para o projeto poder ser aberto. Lista vazia significa que
 * o botão "Desenvolver" está liberado (fora a conta de pontos, que é do painel).
 */
export function missingForBlueprint(state: GameState, bp: ProductBlueprint): string[] {
  const missing: string[] = [];

  if (bp.requiresBlueprint && !state.completedBlueprints.includes(bp.requiresBlueprint)) {
    const previous = blueprint(bp.requiresBlueprint);
    missing.push(`projeto "${previous ? previous.name : bp.requiresBlueprint}" concluído`);
  }
  if (bp.requiresTech && !state.completedTech.includes(bp.requiresTech)) {
    missing.push(`tecnologia "${bp.requiresTech}" concluída`);
  }
  if (
    bp.requiresEquipmentTag &&
    !state.equipment.some((e) => equipmentModel(e.modelId).tag === bp.requiresEquipmentTag)
  ) {
    missing.push(`uma máquina da família ${bp.requiresEquipmentTag} no galpão`);
  }
  if (bp.requiresQuality) {
    const quality = plantQuality(state);
    if (quality < bp.requiresQuality) {
      missing.push(`acabamento médio ${bp.requiresQuality} (hoje ${quality.toFixed(0)})`);
    }
  }
  return missing;
}

/** Converte um projeto concluído em produto de catálogo, pronto para a linha. */
export function productFromBlueprint(bp: ProductBlueprint): Product {
  return {
    id: `prod-${bp.blueprintId}`,
    name: bp.name,
    sku: bp.sku,
    family: bp.family,
    blueprintId: bp.blueprintId,
    bom: bp.bom.map((line) => ({ ...line })),
    machineLoad: bp.machineLoad,
    price: bp.referencePrice,
    active: false,
    baseDemand: bp.baseDemand,
    referencePrice: bp.referencePrice,
    unlocked: true,
    description: bp.description,
  };
}
