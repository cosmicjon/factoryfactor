export const LAB_COST = 6000;
// Catálogo do jogo: tudo que pode ser comprado, contratado, pesquisado ou vendido.
// Nenhum destes valores é exibido diretamente; a interface sempre passa pelo estado.

import type {
  Campaign,
  EquipmentModel,
  Initiative,
  ItemModel,
  Market,
  Product,
  RoleModel,
  Technology,
  ToolModel,
} from './types';

/**
 * Dia em que o mercado entre jogadores abre.
 *
 * Entre o fim do tutorial e esta data a partida é livre e offline: a demanda
 * vem da curva sintética local, o abastecimento vem do fornecedor padrão e nada
 * depende de rede. É o intervalo em que o jogador constrói capacidade, caixa e
 * reputação antes de encarar concorrência real.
 */
export const MULTIPLAYER_UNLOCK_DAY = 90;

/** Ritmo do relógio: 1 tick de mundo = 1 hora de jogo. */
export const HOURS_PER_DAY = 24;
export const TICK_MS = 16000;

/** Jornada padrão: fora dela as máquinas só rodam com turno noturno pago. */
export const SHIFT_START = 8;
export const SHIFT_END = 18;
/**
 * Horas pagas num dia comercial. O motor cobra a folha hora a hora dentro do
 * turno, então qualquer tela que estime custo de pessoal precisa usar ESTE
 * número — usar 8 fazia a estação Equipe subestimar a folha em 20%.
 */
export const SHIFT_HOURS = SHIFT_END - SHIFT_START;

export const ENERGY_PRICE = 0.85; // R$ por kWh
export const STORAGE_COST_PER_POINT = 0.012; // R$ por ponto de volume por hora
export const NIGHT_WAGE_MULTIPLIER = 1.6;
export const SPOT_FREIGHT_PER_UNIT = 1.4; // frete terceirizado quando não há frota

export const EQUIPMENT_MODELS: EquipmentModel[] = [
  {
    modelId: 'banca-mb50',
    name: 'Banca de Montagem MB-50',
    tag: 'manual',
    price: 6500,
    capacity: 6,
    baseQuality: 72,
    wearPerHour: 0.28,
    maintenanceCost: 320,
    powerDraw: 0.4,
    operatorsRequired: 1,
    toolSlots: 2,
    description:
      'Bancada de trabalho manual. Barata e resistente, mas depende inteiramente da perícia do operador.',
  },
  {
    modelId: 'prensa-pm100',
    name: 'Prensa Hidráulica PM-100',
    tag: 'manual',
    price: 14000,
    capacity: 11,
    baseQuality: 78,
    wearPerHour: 0.45,
    maintenanceCost: 620,
    powerDraw: 2.2,
    operatorsRequired: 1,
    toolSlots: 2,
    description:
      'O cavalo de batalha da fábrica pequena. Boa capacidade por real investido e manutenção simples.',
  },
  {
    modelId: 'torno-ct200',
    name: 'Torno CNC CT-200',
    tag: 'usinagem',
    price: 52000,
    capacity: 24,
    baseQuality: 90,
    wearPerHour: 0.72,
    maintenanceCost: 1800,
    powerDraw: 7.5,
    operatorsRequired: 1,
    toolSlots: 3,
    description:
      'Usinagem de precisão. Eleva muito a qualidade, mas exige operador treinado e manutenção cara.',
  },
  {
    modelId: 'linha-la400',
    name: 'Linha Automatizada LA-400',
    tag: 'automatizado',
    price: 148000,
    capacity: 58,
    baseQuality: 86,
    wearPerHour: 1.1,
    maintenanceCost: 4200,
    powerDraw: 21,
    operatorsRequired: 2,
    toolSlots: 4,
    description:
      'Volume industrial. Consome muita energia e para a fábrica inteira quando quebra.',
  },
];

export const TOOL_MODELS: ToolModel[] = [
  {
    modelId: 'kit-basico',
    name: 'Kit de Ferramentas Básico',
    price: 900,
    worksWith: ['manual'],
    capacityBonus: 0.14,
    qualityBonus: 3,
    wearReduction: 0.05,
    operatorSkillFactor: 0.6,
    wearPerHour: 0.5,
    description:
      'Chaves, torquímetro e paquímetro. O ganho depende muito de quem está segurando a ferramenta.',
  },
  {
    modelId: 'gabarito',
    name: 'Gabarito de Precisão',
    price: 2600,
    worksWith: ['manual', 'usinagem'],
    capacityBonus: 0.06,
    qualityBonus: 9,
    wearReduction: 0.18,
    operatorSkillFactor: 0.2,
    wearPerHour: 0.25,
    description:
      'Padroniza o posicionamento da peça. Rende qualidade mesmo com operador iniciante.',
  },
  {
    modelId: 'insertos',
    name: 'Insertos de Metal Duro',
    price: 3900,
    worksWith: ['usinagem'],
    capacityBonus: 0.26,
    qualityBonus: 4,
    wearReduction: -0.05,
    operatorSkillFactor: 0.35,
    wearPerHour: 1.1,
    description:
      'Corta mais rápido e acelera o desgaste da máquina. Vida útil curta: troque com frequência.',
  },
  {
    modelId: 'sensor-vib',
    name: 'Sensor de Vibração',
    price: 5400,
    worksWith: ['usinagem', 'automatizado'],
    capacityBonus: 0.02,
    qualityBonus: 5,
    wearReduction: 0.4,
    operatorSkillFactor: 0,
    wearPerHour: 0.08,
    description:
      'Monitoramento preditivo. Praticamente não se desgasta e estende muito a vida do equipamento.',
  },
  {
    modelId: 'esteira-aux',
    name: 'Esteira Auxiliar',
    price: 7200,
    worksWith: ['manual', 'automatizado'],
    capacityBonus: 0.22,
    qualityBonus: -2,
    wearReduction: 0,
    operatorSkillFactor: 0.15,
    wearPerHour: 0.35,
    description:
      'Elimina o transporte manual entre postos. Ganha ritmo e perde um pouco de acabamento.',
  },
];

export const ITEM_MODELS: ItemModel[] = [
  {
    itemId: 'aco-1020',
    name: 'Chapa de Aço 1020',
    category: 'insumo',
    unit: 'kg',
    unitCost: 11.5,
    volume: 1,
    spoilage: 0.0002,
    leadTimeDays: 1,
    suggestedOrder: 400,
    description: 'Matéria-prima base do suporte industrial. Oxida devagar se mal armazenada.',
  },
  {
    itemId: 'polimero',
    name: 'Polímero ABS',
    category: 'insumo',
    unit: 'kg',
    unitCost: 7.8,
    volume: 0.6,
    spoilage: 0.0004,
    leadTimeDays: 2,
    suggestedOrder: 300,
    description: 'Insumo do gabinete plástico. Sensível a umidade no almoxarifado.',
  },
  {
    itemId: 'eixo',
    name: 'Eixo Usinado',
    category: 'componente',
    unit: 'un',
    unitCost: 26,
    volume: 0.4,
    spoilage: 0,
    leadTimeDays: 3,
    suggestedOrder: 120,
    description: 'Componente comprado pronto. Caro, mas dispensa etapa de usinagem interna.',
  },
  {
    itemId: 'rolamento',
    name: 'Rolamento Selado',
    category: 'componente',
    unit: 'un',
    unitCost: 18,
    volume: 0.2,
    spoilage: 0,
    leadTimeDays: 2,
    suggestedOrder: 240,
    description: 'Item de terceiro nível, exigido pelos produtos de linha premium.',
  },
  {
    itemId: 'embalagem',
    name: 'Embalagem Corrugada',
    category: 'suprimento',
    unit: 'un',
    unitCost: 2.1,
    volume: 0.5,
    spoilage: 0.0001,
    leadTimeDays: 1,
    suggestedOrder: 250,
    description: 'Sem embalagem não há expedição. Ocupa muito espaço para o valor que tem.',
  },
  {
    itemId: 'lubrificante',
    name: 'Lubrificante Industrial',
    category: 'suprimento',
    unit: 'L',
    unitCost: 34,
    volume: 0.3,
    spoilage: 0,
    leadTimeDays: 2,
    suggestedOrder: 20,
    description: 'Consumido na manutenção preventiva. Sem estoque, a ordem de serviço custa mais.',
  },
  {
    itemId: 'aluminio',
    name: 'Perfil de Alumínio',
    category: 'insumo',
    unit: 'kg',
    unitCost: 19.4,
    volume: 0.7,
    spoilage: 0,
    leadTimeDays: 2,
    suggestedOrder: 200,
    description: 'Leve e caro. Base das estruturas que precisam ser movidas ou içadas.',
  },
  {
    itemId: 'fundido',
    name: 'Bloco Fundido',
    category: 'insumo',
    unit: 'un',
    unitCost: 48,
    volume: 1.4,
    spoilage: 0,
    leadTimeDays: 4,
    suggestedOrder: 60,
    description: 'Peça bruta de ferro fundido, comprada para usinagem interna. Prazo longo e pesada.',
  },
  {
    itemId: 'cobre',
    name: 'Fio de Cobre Esmaltado',
    category: 'insumo',
    unit: 'kg',
    unitCost: 62,
    volume: 0.3,
    spoilage: 0,
    leadTimeDays: 3,
    suggestedOrder: 40,
    description: 'Insumo dos produtos eletroeletrônicos. Caro e sujeito a variação de preço.',
  },
  {
    itemId: 'placa',
    name: 'Placa Eletrônica',
    category: 'componente',
    unit: 'un',
    unitCost: 74,
    volume: 0.15,
    spoilage: 0,
    leadTimeDays: 4,
    suggestedOrder: 50,
    description: 'Comprada pronta. O item mais caro do almoxarifado por unidade.',
  },
  {
    itemId: 'vedacao',
    name: 'Kit de Vedação',
    category: 'componente',
    unit: 'un',
    unitCost: 12,
    volume: 0.1,
    spoilage: 0.0002,
    leadTimeDays: 2,
    suggestedOrder: 150,
    description: 'Anéis e juntas. Sem ele não existe produto que segure pressão.',
  },
  {
    itemId: 'mola',
    name: 'Mola Helicoidal',
    category: 'componente',
    unit: 'un',
    unitCost: 9.5,
    volume: 0.08,
    spoilage: 0,
    leadTimeDays: 2,
    suggestedOrder: 200,
    description: 'Componente de retorno usado na família de transmissão.',
  },
  {
    itemId: 'tinta',
    name: 'Tinta Epóxi',
    category: 'suprimento',
    unit: 'L',
    unitCost: 41,
    volume: 0.35,
    spoilage: 0.0006,
    leadTimeDays: 2,
    suggestedOrder: 30,
    description: 'Acabamento de superfície. Seca no galpão se ficar tempo demais parada.',
  },
  {
    itemId: 'epi',
    name: 'Kit de EPI',
    category: 'suprimento',
    unit: 'un',
    unitCost: 95,
    volume: 0.4,
    spoilage: 0,
    leadTimeDays: 1,
    suggestedOrder: 4,
    description: 'Um por funcionário. A falta derruba moral e trava a auditoria de segurança.',
  },
];

export const ROLE_MODELS: RoleModel[] = [
  {
    roleId: 'gestorRH', name:'Gestor de RH',tier:1,baseWage:32,hiringCost:2900,
    description:'Atende a equipe no RH e analisa o clima e as vagas.',
    effect:'Com delegação, contrata operadores e avalia reajustes de salários.',
  },
  {
    roleId: 'supervisor',
    name: 'Supervisor de Produção',
    tier: 1,
    baseWage: 34,
    hiringCost: 3200,
    description: 'Coordena o chão de fábrica e sustenta o moral da equipe.',
    effect: 'Coordena até 6 pessoas, escalas, Kanban e implantação de iniciativas ambientais.',
  },
  {
    roleId: 'operador',
    name: 'Operador de Máquina',
    tier: 2,
    baseWage: 18,
    hiringCost: 900,
    description: 'Opera um equipamento. Sem operador alocado, a máquina não produz.',
    effect: 'Habilita 1 equipamento; a perícia entra na capacidade e na qualidade',
  },
  {
    roleId: 'almoxarife',
    name: 'Almoxarife',
    tier: 2,
    baseWage: 20,
    hiringCost: 1100,
    description: 'Controla entradas, saídas e conservação do almoxarifado.',
    effect: 'Corta 80% das perdas de estoque e +15% de capacidade de armazenagem',
  },
  {
    roleId: 'manutencao',
    name: 'Técnico de Manutenção',
    tier: 2,
    baseWage: 26,
    hiringCost: 1800,
    description: 'Faz preventiva contínua nos equipamentos.',
    effect: '-30% de desgaste por hora e ordens de manutenção 40% mais rápidas',
  },
  {
    roleId: 'vendedor',
    name: 'Representante Comercial',
    tier: 2,
    baseWage: 22,
    hiringCost: 1400,
    description: 'Prospecta clientes e sustenta a carteira de contratos.',
    effect: '+12% de demanda no mercado local e mais propostas de contrato',
  },
  {
    roleId: 'pesquisador',
    name: 'Pesquisador',
    tier: 2,
    baseWage: 30,
    hiringCost: 2600,
    description: 'Trabalha no laboratório de P&D.',
    effect: '+4 pontos de pesquisa por dia',
  },
];

export const PRODUCTS: Product[] = [
  {
    id: 'sup-100',
    name: 'Suporte Industrial',
    sku: 'SUP-100',
    bom: [
      { itemId: 'aco-1020', qty: 1.8 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 1,
    price: 42,
    active: true,
    baseDemand: 90,
    referencePrice: 42,
    unlocked: true,
    description: 'Peça de entrada da fábrica. Margem apertada, giro alto, cliente pouco exigente.',
  },
  {
    id: 'gab-200',
    name: 'Gabinete Técnico',
    sku: 'GAB-200',
    bom: [
      { itemId: 'polimero', qty: 2.4 },
      { itemId: 'aco-1020', qty: 0.8 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 1.6,
    price: 96,
    active: false,
    baseDemand: 46,
    referencePrice: 96,
    unlocked: false,
    requiresTotalProduced: 150,
    requiresQuality: 72,
    unlockHint:
      'Produza 150 peças no total e mantenha o acabamento médio em 72 ou mais. ' +
      'É a prova de que a linha já roda sozinha.',
    description:
      'Ocupa mais tempo de máquina por peça e paga bem melhor. Entra na linha quando a fábrica ' +
      'já entrega volume com acabamento constante.',
  },
  {
    id: 'red-300',
    name: 'Redutor Mecânico',
    sku: 'RED-300',
    bom: [
      { itemId: 'aco-1020', qty: 2.2 },
      { itemId: 'eixo', qty: 1 },
      { itemId: 'rolamento', qty: 2 },
      { itemId: 'embalagem', qty: 1 },
    ],
    machineLoad: 2.4,
    price: 265,
    active: false,
    baseDemand: 22,
    referencePrice: 265,
    unlocked: false,
    requiresQuality: 85,
    requiresTech: 'cep',
    requiresEquipmentTag: 'usinagem',
    unlockHint:
      'Precisa de um torno no galpão, do projeto "Controle Estatístico do Processo" concluído ' +
      'e de acabamento médio em 85 ou mais.',
    description:
      'A peça mais cara do catálogo. Só sai de uma linha que já usina com precisão e mantém o ' +
      'acabamento sob controle.',
  },
];

// A lista solta de nomes de cliente que existia aqui foi substituída pela base
// de clientes de clients.ts, onde cada comprador tem setor, porte, exigência de
// acabamento e reputação mínima — e não é mais sorteado.

export const TECHNOLOGIES: Technology[] = [
  {
    techId: 'setup-rapido',
    name: 'Setup Rápido (SMED)',
    description: 'Reduz o tempo perdido na troca de ferramenta entre lotes.',
    cost: 60,
    researchDays: 4,
    effect: '+12% de capacidade em todos os equipamentos',
    productionBonus: 0.12,
  },
  {
    techId: 'cep',
    name: 'Controle Estatístico do Processo',
    description: 'Cartas de controle no chão de fábrica para estabilizar a variação.',
    cost: 90,
    researchDays: 6,
    effect: '+7 pontos de qualidade média',
    qualityBonus: 7,
  },
  {
    techId: 'aproveitamento',
    name: 'Aproveitamento de Retalhos',
    description: 'Reaproveita sobras de chapa no corte, reduzindo consumo de insumo.',
    cost: 110,
    researchDays: 7,
    effect: '-10% de consumo de insumos por unidade',
    materialSaving: 0.1,
    energySaving: 0,
  },
  {
    techId: 'preditiva',
    name: 'Manutenção Preditiva',
    description: 'Telemetria nos equipamentos antecipa falhas antes da parada.',
    cost: 150,
    researchDays: 9,
    effect: '-25% de desgaste por hora de operação',
    wearReduction: 0.25,
  },
  {
    techId: 'eficiencia-energetica',
    name: 'Eficiência Energética',
    description: 'Inversores de frequência e iluminação de baixo consumo.',
    cost: 130,
    researchDays: 8,
    effect: '-22% na conta de energia',
    energySaving: 0.22,
  },
];

export const CAMPAIGNS: Campaign[] = [
  {
    campaignId: 'direto',
    name: 'Marketing Direto',
    channel: 'E-mail e mala direta',
    cost: 1200,
    demandBoost: 0.1,
    durationDays: 5,
    description: 'Barato e focado. O primeiro passo lógico para uma fábrica pequena.',
  },
  {
    campaignId: 'online',
    name: 'Campanha Online',
    channel: 'Busca e redes sociais',
    cost: 2800,
    demandBoost: 0.18,
    durationDays: 8,
    description: 'Alcance amplo com custo moderado e medição confiável.',
  },
  {
    campaignId: 'feira',
    name: 'Feira do Setor',
    channel: 'Presencial',
    cost: 6500,
    demandBoost: 0.3,
    durationDays: 12,
    description: 'Caro, mas gera contratos e reputação junto a compradores industriais.',
  },
];

export const MARKETS: Market[] = [
  {
    marketId: 'argentina',
    name: 'Argentina',
    flag: '🇦🇷',
    entryCost: 48000,
    dailyCost: 420,
    demand: 40,
    margin: 0.18,
    requiresReputation: 55,
    requiresDailyOutput: 120,
    description: 'Vizinho de custo de entrada baixo e câmbio volátil.',
  },
  {
    marketId: 'usa',
    name: 'Estados Unidos',
    flag: '🇺🇸',
    entryCost: 190000,
    dailyCost: 1900,
    demand: 180,
    margin: 0.26,
    requiresReputation: 72,
    requiresDailyOutput: 400,
    description: 'Volume e margem altos, exigências de conformidade severas.',
  },
  {
    marketId: 'china',
    name: 'China',
    flag: '🇨🇳',
    entryCost: 145000,
    dailyCost: 1400,
    demand: 260,
    margin: 0.21,
    requiresReputation: 68,
    requiresDailyOutput: 520,
    description: 'Escala enorme, concorrência de preço agressiva.',
  },
];

export const INITIATIVES: Initiative[] = [
  {
    initiativeId: 'reciclagem',
    name: 'Programa de Reciclagem',
    type: 'Ambiental',
    cost: 18000,
    implementationDays: 12,
    dailyCost: 40,
    sustainability: 14,
    reputation: 8,
    moraleBonus: 2,
    description: 'Segrega e revende resíduo de corte. Retorno rápido para fábrica pequena.',
  },
  {
    initiativeId: 'solar',
    name: 'Geração Solar',
    type: 'Ambiental',
    cost: 74000,
    implementationDays: 30,
    dailyCost: 30,
    sustainability: 22,
    reputation: 14,
    moraleBonus: 0,
    description: 'Painéis no telhado. Corta 35% da conta de energia depois de implantada.',
  },
  {
    initiativeId: 'comunidade',
    name: 'Projeto Comunitário',
    type: 'Social',
    cost: 12000,
    implementationDays: 8,
    dailyCost: 60,
    sustainability: 9,
    reputation: 12,
    moraleBonus: 12,
    description: 'Formação técnica no bairro. Melhora moral e o funil de candidatos.',
  },
  {
    initiativeId: 'certificacao',
    name: 'Certificação Verde',
    type: 'Certificação',
    cost: 42000,
    implementationDays: 40,
    dailyCost: 0,
    sustainability: 24,
    reputation: 18,
    moraleBonus: 0,
    description: 'Selo internacional. Pré-requisito de reputação para os mercados externos.',
  },
];

// -------------------------------------------------------------- Índices

export const equipmentModel = (modelId: string): EquipmentModel =>
  EQUIPMENT_MODELS.find((m) => m.modelId === modelId) ?? EQUIPMENT_MODELS[0];

export const toolModel = (modelId: string): ToolModel =>
  TOOL_MODELS.find((m) => m.modelId === modelId) ?? TOOL_MODELS[0];

export const itemModel = (itemId: string): ItemModel =>
  ITEM_MODELS.find((m) => m.itemId === itemId) ?? ITEM_MODELS[0];

export const roleModel = (roleId: string): RoleModel =>
  ROLE_MODELS.find((m) => m.roleId === roleId) ?? ROLE_MODELS[1];

export const technology = (techId: string): Technology | undefined =>
  TECHNOLOGIES.find((t) => t.techId === techId);

export const campaign = (campaignId: string): Campaign | undefined =>
  CAMPAIGNS.find((c) => c.campaignId === campaignId);

export const market = (marketId: string): Market | undefined =>
  MARKETS.find((m) => m.marketId === marketId);

export const initiative = (initiativeId: string): Initiative | undefined =>
  INITIATIVES.find((i) => i.initiativeId === initiativeId);
