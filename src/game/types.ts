import type { MarketOrder, MarketTrade, OrderSide, Quote, DepthView } from '../shared/orderBook';

// Tipos centrais do FactoryFactor.
// Todo número exibido na interface deve ter origem aqui ou em selectors.ts.

export type PanelId =
  | 'dashboard'
  | 'pd'
  | 'imoveis'
  | 'marketing'
  | 'internacional'
  | 'sustentabilidade';

export type StationId =
  | 'producao'
  | 'estoque'
  | 'rh'
  | 'logistica'
  | 'financas'
  | 'vendas';

export type ViewId = PanelId | StationId;

/** Recursos que o tutorial libera progressivamente. */
export type FeatureId =
  | ViewId
  | 'contratacao'
  | 'contratos'
  | 'mercado'
  | 'frota'
  | 'manutencao'
  | 'ferramentas'
  | 'financiamento'
  | 'acionistas'
  | 'projetos';

// ---------------------------------------------------------------- Produção

/** Famílias de equipamento, usadas para calcular sinergia com ferramentas. */
export type EquipmentTag = 'manual' | 'usinagem' | 'automatizado';

export interface EquipmentModel {
  modelId: string;
  name: string;
  tag: EquipmentTag;
  price: number;
  /** Capacidade nominal em unidades por hora, com integridade e operador plenos. */
  capacity: number;
  /** Qualidade intrínseca do processo (0-100). */
  baseQuality: number;
  /** Perda de integridade por hora de operação. */
  wearPerHour: number;
  /** Custo da ordem de manutenção completa. */
  maintenanceCost: number;
  /** Consumo elétrico em kWh por hora de operação. */
  powerDraw: number;
  operatorsRequired: number;
  toolSlots: number;
  description: string;
}

export type EquipmentStatus = 'parado' | 'operando' | 'manutencao' | 'quebrado';

export interface Equipment {
  id: string;
  modelId: string;
  /** Integridade / resistência restante, 0-100. Abaixo de 20 o risco de quebra sobe. */
  integrity: number;
  status: EquipmentStatus;
  /** Ids de funcionários alocados a esta máquina. */
  operators: string[];
  /** Ids de ferramentas instaladas (limitado por toolSlots do modelo). */
  tools: string[];
  hoursRun: number;
  /** Hora absoluta do jogo em que a manutenção em curso termina. */
  maintenanceUntil: number | null;
  /** Fator de velocidade escolhido pelo jogador (0.6 a 1.4). */
  speed: number;
  /** Se true, a máquina também roda fora do horário comercial (turno pago em dobro). */
  nightShift: boolean;
  /** Guarda se a máquina estava rodando quando a manutenção começou, para religar sozinha. */
  resumeAfterMaintenance: boolean;
}

export interface ToolModel {
  modelId: string;
  name: string;
  price: number;
  /** Famílias de equipamento em que a ferramenta rende sinergia. */
  worksWith: EquipmentTag[];
  /** Multiplicador de capacidade aplicado quando há sinergia (0.15 = +15%). */
  capacityBonus: number;
  /** Pontos de qualidade somados. */
  qualityBonus: number;
  /** Redução do desgaste do equipamento (0.2 = -20%). */
  wearReduction: number;
  /** Quanto do bônus depende da perícia do operador (0 = independente, 1 = totalmente). */
  operatorSkillFactor: number;
  /** Perda de vida útil da ferramenta por hora de uso. */
  wearPerHour: number;
  description: string;
}

export interface Tool {
  id: string;
  modelId: string;
  /** Vida útil restante, 0-100. Em 0 a ferramenta para de dar bônus. */
  durability: number;
  installedOn: string | null;
}

// ---------------------------------------------------------------- Estoque

export type ItemCategory = 'insumo' | 'componente' | 'suprimento';

export interface ItemModel {
  itemId: string;
  name: string;
  category: ItemCategory;
  unit: string;
  unitCost: number;
  /** Espaço ocupado por unidade, em pontos de capacidade do almoxarifado. */
  volume: number;
  /** Perda natural por hora sem almoxarife (fração do saldo). */
  spoilage: number;
  /** Dias entre o pedido e a chegada. */
  leadTimeDays: number;
  /** Quantidade que a estação Estoque sugere por padrão no campo de pedido. */
  suggestedOrder: number;
  description: string;
}

export interface StockLine {
  itemId: string;
  qty: number;
  /** Custo médio ponderado de aquisição. */
  avgCost: number;
  /** Nível mínimo definido pelo jogador; 0 desliga o aviso. */
  reorderPoint: number;
  /** Quando ligado, a fábrica repõe sozinha ao cruzar o nível mínimo. */
  autoReorder: boolean;
  /** Quanto comprar em cada reposição automática. */
  autoReorderQty: number;
}

/** Lista técnica: quanto de cada item o produto consome por unidade. */
export interface BomLine {
  itemId: string;
  qty: number;
}

// ---------------------------------------------------------------- RH

export type RoleId =
  | 'operador'
  | 'almoxarife'
  | 'manutencao'
  | 'gestorRH'
  | 'supervisor'
  | 'vendedor'
  | 'pesquisador';

export interface RoleModel {
  roleId: RoleId;
  name: string;
  /** Nível hierárquico no organograma: 0 direção, 1 gestão, 2 execução. */
  tier: number;
  baseWage: number;
  hiringCost: number;
  description: string;
  effect: string;
}

/**
 * Áreas que podem rodar no piloto automático. Cada uma só liga quando existe
 * alguém contratado para ela — e o desempenho é o desempenho daquela pessoa.
 */
export type DelegationAreaId = 'compras' | 'manutencao' | 'escalas' | 'rh' | 'comercial' | 'marketing' | 'sustentabilidade' | 'pesquisa';

export interface DelegationArea {
  id: DelegationAreaId;
  name: string;
  /** Quem precisa estar na folha para a área poder ser delegada. */
  role: RoleId;
  /** O que a pessoa passa a fazer sozinha. */
  what: string;
  /** O que ela continua não fazendo — para o jogador não se iludir. */
  limit: string;
  /** Como a experiência dela muda o resultado. */
  skillEffect: string;
}

export interface Employee {
  retention?: import("./retention").Retention;
  daysOff?: number[];
  breakHours?: 1 | 2;
  life?: import("./attributes").Life;
  id: string;
  name: string;
  role: RoleId;
  /** Perícia 0-100: afeta capacidade, qualidade e sinergia de ferramentas. */
  skill: number;
  morale: number;
  /** Fadiga 0-100: cresce em turno noturno e com jornada longa. */
  fatigue: number;
  wage: number;
  hiredDay: number;
  /** Id do equipamento em que atua, quando operador. */
  station: string | null;
  /** Dias seguidos com satisfação abaixo do limite de permanência. */
  lowMoraleDays: number;
}

/** De onde vêm os currículos. Cada canal tem custo, volume e qualidade próprios. */
export type RecruitmentChannel = 'recepcao' | 'campanha' | 'agencia';

export interface RecruitmentChannelModel {
  channel: RecruitmentChannel;
  name: string;
  /** Uma linha para o botão. */
  summary: string;
  /** Como funciona, em linguagem de chão de fábrica. */
  howItWorks: string;
  /** Custo fixo da busca. */
  cost: number;
  /** Quantos currículos o canal traz, no máximo. */
  slots: number;
  /** Faixa de experiência que o canal alcança na base pré-definida. */
  skillRange: [number, number];
  /** Dias até a próxima busca pelo mesmo canal. */
  cooldownDays: number;
}

export interface Candidate {
  id: string;
  name: string;
  role: RoleId;
  skill: number;
  expectedWage: number;
  traits: string[];
  /** Origem do registro no serviço de recrutamento. */
  source: string;
  /** Canal por onde este currículo chegou. */
  channel: RecruitmentChannel;
  /** Reputação mínima da fábrica para o profissional aceitar conversar. */
  requiresReputation: number;
  /** Uma linha de histórico profissional, para o jogador escolher por gente e não por número. */
  bio: string;
}

// ---------------------------------------------------------------- Logística

export interface Vehicle {
  id: string;
  name: string;
  /** Unidades transportadas por viagem. */
  capacity: number;
  /** Conservação 0-100; abaixo de 40 aumenta atraso e custo. */
  condition: number;
  costPerDay: number;
  status: 'disponivel' | 'em_rota' | 'manutencao';
}

export type ContractStatus = 'aberto' | 'ativo' | 'concluido' | 'rompido';

/**
 * Os quatro tipos de contrato, em ordem de risco. Cada um muda uma regra do
 * jogo, não só os números: quanto mais adiante, mais a fábrica ganha e mais
 * ela tem a perder.
 */
export type ContractKind = 'avulso' | 'recorrente' | 'exclusivo' | 'consignado';

export interface ContractKindModel {
  kind: ContractKind;
  name: string;
  /** Uma linha, para o cabeçalho da proposta. */
  summary: string;
  /** A regra em português de chão de fábrica. */
  howItWorks: string;
  /** O que pode dar errado neste tipo especificamente. */
  risk: string;
  deliveries: [number, number];
  intervalDays: [number, number];
  /** Fatia da produção do período que o cliente leva, em %. */
  volumeShare: [number, number];
  /** Multiplicador de preço sobre o prêmio calculado. */
  pricePremium: number;
  /** Multa por atraso, como fração do valor de uma entrega. */
  penaltyRate: number;
  /** Exigência de acabamento, relativa ao que a fábrica entrega hoje. */
  qualityShift: [number, number];
  /** Dias seguidos de atraso antes de o cliente romper. */
  lateTolerance: number;
  requiresReputation: number;
  requiresCompleted: number;
  /** Exclusividade: trava a venda no balcão daquele produto. */
  blocksCounterSales?: boolean;
  /** Consignação: o pagamento só cai tantos dias depois da entrega. */
  settlementDays?: number;
}

export interface Contract {
  id: string;
  kind: ContractKind;
  /** Id na base de clientes; mantém o histórico entre contratos do mesmo comprador. */
  clientId: string;
  client: string;
  productId: string;
  unitsPerDelivery: number;
  deliveriesTotal: number;
  deliveriesDone: number;
  pricePerUnit: number;
  /** Acabamento mínimo aceito; abaixo disso o cliente desconta do pagamento. */
  qualityRequired: number;
  /** Intervalo em dias entre entregas exigidas. */
  intervalDays: number;
  /** Dia do jogo em que vence a próxima entrega. */
  nextDueDay: number;
  penalty: number;
  /** Dias seguidos em atraso; ao passar da tolerância do tipo, o cliente rompe. */
  lateDays: number;
  status: ContractStatus;
  /** Termos originais da proposta, para mostrar o que foi negociado. */
  proposed: NegotiableTerms;
  /** Dia em que foi assinado; null enquanto for só proposta. */
  signedDay: number | null;
  /** Nome de quem assinou, quando a mesa comercial está delegada. */
  signedBy: string | null;
}

/** O que o jogador pode ajustar antes de assinar. */
export interface NegotiableTerms {
  unitsPerDelivery: number;
  intervalDays: number;
  qualityRequired: number;
}

/**
 * Nota em aberto. Contrato de consignação não paga na entrega: a carga chega,
 * o cliente revende e o dinheiro cai alguns dias depois.
 */
export interface Receivable {
  id: string;
  client: string;
  description: string;
  amount: number;
  /** Dia do jogo em que o dinheiro entra. */
  dueDay: number;
}

export type ShipmentKind = 'entrega' | 'recebimento';

export interface Shipment {
  pendingReceipt?: boolean;
  dispatchedLate?: boolean;
  lots?: import('./finished-goods').LotPortion[];
  id: string;
  kind: ShipmentKind;
  description: string;
  /** Entrega: produto acabado. Recebimento: insumo ou bem:<produto> do mercado. */
  itemId: string;
  qty: number;
  /** Hora absoluta do jogo em que a carga chega ao destino. */
  arrivesAtHour: number;
  departedAtHour: number;
  contractId: string | null;
  vehicleId: string | null;
  /** Valor a receber (entrega) ou já pago (recebimento). */
  value: number;
  /** Acabamento da carga no momento do despacho (entregas). */
  quality?: number;
  status: 'em_transito' | 'concluido' | 'atrasado';
}

// ---------------------------------------------------------------- Vendas

export type Positioning = 'custo' | 'equilibrado' | 'premium';

export interface Product {
  id: string;
  name: string;
  sku: string;
  /** Família a que o produto pertence no catálogo de projetos. */
  family?: ProductFamilyId;
  /** Projeto de P&D que originou o produto, quando não é de catálogo inicial. */
  blueprintId?: string;
  bom: BomLine[];
  /** Carga de máquina por unidade. 1 = consome uma unidade de capacidade. */
  machineLoad: number;
  price: number;
  active: boolean;
  /** Demanda base do mercado local em unidades por dia. */
  baseDemand: number;
  /** Preço de referência praticado pelos concorrentes. */
  referencePrice: number;
  unlocked: boolean;
  /** Peças acumuladas na fábrica para o produto sair do bloqueio. */
  requiresTotalProduced?: number;
  /** Qualidade média mínima exigida para liberar o produto. */
  requiresQuality?: number;
  /** Pesquisa de P&D exigida para liberar o produto. */
  requiresTech?: string;
  /** Família de equipamento exigida no galpão. */
  requiresEquipmentTag?: EquipmentTag;
  /** Texto curto, em linguagem de chão de fábrica, do que falta para liberar. */
  unlockHint?: string;
  description: string;
}

export interface SalesStrategy {
  positioning: Positioning;
  /** Desconto praticado no balcão, 0 a 0.3. */
  discount: number;
  /** Fatia da produção reservada para contratos (0 a 1); o resto vai ao mercado spot. */
  contractShare: number;
  /** Prioridade de entrega negociada com a logística. */
  deliveryPriority: 'baixa' | 'media' | 'alta';
}

// ---------------------------------------------------------------- Finanças

export type LedgerCategory =
  | 'venda'
  | 'contrato'
  | 'insumo'
  | 'cmv'
  | 'salario'
  | 'manutencao'
  | 'energia'
  | 'frete'
  | 'armazenagem'
  | 'sucata'
  | 'taxas'
  | 'investimento'
  | 'multa'
  | 'marketing'
  | 'pesquisa'
  | 'aluguel'
  | 'emprestimo'
  | 'juros'
  | 'aporte'
  | 'dividendo'
  | 'recrutamento'
  | 'outros';

/**
 * Onde o lançamento aparece:
 * - `ambos`  — mexe no caixa e entra no resultado (venda, salário, energia…);
 * - `caixa`  — só mexe no caixa (comprar estoque é troca de dinheiro por material,
 *              ainda não é despesa);
 * - `resultado` — só entra no resultado (o material que foi realmente consumido
 *              na produção; o dinheiro já saiu quando o pedido foi feito).
 */
export type LedgerFlow = 'ambos' | 'caixa' | 'resultado';

export interface LedgerEntry {
  id: string;
  day: number;
  hour: number;
  category: LedgerCategory;
  description: string;
  /** Positivo entra no caixa, negativo sai. */
  amount: number;
  /** Ausente equivale a `ambos` (saves antigos). */
  flow?: LedgerFlow;
}

export interface DailySnapshot {
  day: number;
  produced: number;
  sold: number;
  revenue: number;
  expenses: number;
  quality: number;
  morale: number;
  cash: number;
}

// ---------------------------------------------------------------- Painéis

export interface Technology {
  techId: string;
  name: string;
  description: string;
  cost: number;
  researchDays: number;
  effect: string;
  productionBonus?: number;
  qualityBonus?: number;
  materialSaving?: number;
  wearReduction?: number;
  energySaving?: number;
}

export type ResearchKind = 'tecnologia' | 'produto';

export interface ResearchProject {
  kind: ResearchKind;
  /** Id da tecnologia ou do projeto de produto em andamento. */
  techId: string;
  daysDone: number;
}

export interface Campaign {
  campaignId: string;
  name: string;
  channel: string;
  cost: number;
  /** Ganho percentual de demanda. */
  demandBoost: number;
  durationDays: number;
  description: string;
}

export interface ActiveCampaign {
  campaignId: string;
  daysRemaining: number;
}

export interface Market {
  marketId: string;
  name: string;
  flag: string;
  entryCost: number;
  dailyCost: number;
  demand: number;
  margin: number;
  /** Requisitos mínimos para a expansão ser liberada. */
  requiresReputation: number;
  requiresDailyOutput: number;
  description: string;
}

export interface ActiveMarket {
  marketId: string;
  enteredDay: number;
  unitsSold: number;
}

export interface Initiative {
  initiativeId: string;
  name: string;
  type: string;
  cost: number;
  implementationDays: number;
  dailyCost: number;
  sustainability: number;
  reputation: number;
  moraleBonus: number;
  description: string;
}

export interface ActiveInitiative {
  initiativeId: string;
  progress: number;
}

// ------------------------------------------------------- Base de clientes

/** Setor do comprador. Muda o que ele valoriza e o que ele perdoa. */
export type ClientSector =
  | 'construcao'
  | 'metalurgia'
  | 'agro'
  | 'automotivo'
  | 'eletronica'
  | 'distribuicao'
  | 'energia'
  | 'publico';

/**
 * Cliente da carteira. A base é fixa e ordenada por reputação exigida: o
 * jogador vê desde o primeiro dia quem ele ainda não consegue atender, e a
 * lista serve de régua de progresso. Nada aqui é sorteado.
 */
export interface ClientModel {
  clientId: string;
  name: string;
  sector: ClientSector;
  /** Reputação mínima para o comprador sequer abrir a porta. */
  requiresReputation: number;
  /** Contratos concluídos que ele exige de histórico. */
  requiresCompleted: number;
  /** Multiplicador do volume pedido em relação ao porte padrão. */
  sizeFactor: number;
  /** Multiplicador de preço: cliente grande paga melhor e cobra mais. */
  priceFactor: number;
  /** Pontos somados à exigência de acabamento. */
  qualityBias: number;
  /** Tipos de contrato que este comprador trabalha. */
  kinds: ContractKind[];
  /** Produtos que ele compra; vazio significa qualquer um do catálogo. */
  wants: string[];
  description: string;
}

/** Histórico da fábrica com um comprador específico. */
export interface ClientRelation {
  clientId: string;
  contractsDone: number;
  contractsBroken: number;
  /** Somatório já faturado com este cliente. */
  billed: number;
  /** Dia da última entrega feita para ele. */
  lastDeliveryDay: number | null;
}

// ---------------------------------------------------- Projetos de produto

export type ProductFamilyId =
  | 'estrutural'
  | 'enclausuramento'
  | 'transmissao'
  | 'fluidos'
  | 'eletroeletronico';

export interface ProductFamily {
  familyId: ProductFamilyId;
  name: string;
  /** O que a família tem em comum: material base e processo. */
  description: string;
  /** Família de equipamento em que a linha rende melhor. */
  preferredTag: EquipmentTag;
}

/**
 * Projeto de produto que o P&D pode desenvolver. Diferente da tecnologia, que
 * melhora o que já existe, o projeto cria uma peça nova no catálogo — com
 * lista técnica, carga de máquina e preço de referência próprios.
 */
export interface ProductBlueprint {
  blueprintId: string;
  family: ProductFamilyId;
  name: string;
  sku: string;
  description: string;
  /** Pontos de pesquisa consumidos para abrir o projeto. */
  cost: number;
  researchDays: number;
  bom: BomLine[];
  machineLoad: number;
  referencePrice: number;
  baseDemand: number;
  /** Família de equipamento exigida no galpão para o projeto ser viável. */
  requiresEquipmentTag?: EquipmentTag;
  /** Tecnologia que precisa estar concluída antes. */
  requiresTech?: string;
  /** Outro projeto de produto que precisa ter saído antes. */
  requiresBlueprint?: string;
  /** Acabamento médio mínimo da fábrica para o projeto ser aprovado. */
  requiresQuality?: number;
  /** O que o produto traz de novo, em uma linha. */
  pitch: string;
}

// ------------------------------------------------------------- Financiamento

export type LoanStatus = 'ativo' | 'quitado' | 'inadimplente';

export interface LenderModel {
  lenderId: string;
  name: string;
  /** Uma linha sobre o perfil da instituição. */
  summary: string;
  /** Dias de operação exigidos antes de a linha abrir. */
  requiresDays: number;
  requiresReputation: number;
  /** Faturamento médio diário dos últimos 30 dias exigido. */
  requiresDailyRevenue: number;
  /** Teto emprestado, como múltiplo do faturamento médio mensal. */
  maxMultiple: number;
  /** Teto absoluto da linha. */
  maxPrincipal: number;
  /** Juros ao mês (30 dias), em fração. */
  monthlyRate: number;
  /** Prazos oferecidos, em meses de 30 dias. */
  terms: number[];
  /** Taxa de abertura lançada na liberação e paga no ciclo de taxas, sobre o principal. */
  openingFee: number;
  description: string;
}

export interface Loan {
  id: string;
  lenderId: string;
  lender: string;
  principal: number;
  /** Saldo devedor de principal, ainda a amortizar. */
  outstanding: number;
  monthlyRate: number;
  /** Prazo total em parcelas mensais. */
  termMonths: number;
  installmentsPaid: number;
  /** Valor da parcela mensal (sistema Price). */
  installment: number;
  /** Dia do jogo em que vence a próxima parcela. */
  nextPaymentDay: number;
  startDay: number;
  /** Parcelas pagas com atraso ao longo do contrato. */
  lateInstallments: number;
  status: LoanStatus;
}

// -------------------------------------------------------------- Acionistas

export interface InvestorModel {
  investorId: string;
  name: string;
  /** Perfil em uma linha. */
  thesis: string;
  /** Avaliação mínima da empresa para o fundo olhar. */
  requiresValuation: number;
  requiresReputation: number;
  /** Sustentabilidade mínima; alguns fundos só entram em operação limpa. */
  requiresSustainability: number;
  /** Fatia da empresa que o investidor quer comprar. */
  equity: number;
  /** Deságio ou ágio aplicado sobre a avaliação na hora de precificar. */
  valuationFactor: number;
  /** Dividendo diário exigido, como fração do resultado positivo do dia. */
  dividendShare: number;
  /** O que ele exige da operação depois de entrar. */
  demands: string;
  description: string;
}

export interface Shareholder {
  investorId: string;
  name: string;
  equity: number;
  /** Quanto foi aportado na entrada. */
  invested: number;
  enteredDay: number;
  /** Dividendos já distribuídos a este acionista. */
  dividendsPaid: number;
}

// ------------------------------------------------------------------ Imóveis

/** Como a fábrica ocupa a unidade. */
export type PropertyTenure = 'herdado' | 'alugado' | 'financiado' | 'proprio';

export interface Property {
  id: string;
  /** Modelo no catálogo de imóveis. */
  propertyId: string;
  tenure: PropertyTenure;
  acquiredDay: number;
  /** Financiamento vinculado; quando ele some da lista, a unidade virou própria. */
  loanId: string | null;
}

// ------------------------------------------------------- Registro operacional

/** Pontualidade acumulada: base do cálculo de reputação. */
export interface DeliveryRecord {
  onTime: number;
  late: number;
  /** Entregas cujo acabamento ficou abaixo do combinado. */
  belowQuality: number;
  broken: number;
}

/** Estado do funil de recrutamento por canal. */
export interface RecruitmentState {
  /** Último dia em que cada canal foi acionado. */
  lastSearchDay: Partial<Record<RecruitmentChannel, number>>;
  /** Canal que gerou a lista atualmente na tela. */
  lastChannel: RecruitmentChannel | null;
}

// ---------------------------------------------------------------- Tutorial

export interface TutorialStep {
  id: string;
  title: string;
  /** Explicação mostrada no cartão do tutorial. */
  body: string;
  /** Onde o jogador precisa estar para cumprir o passo. */
  view: ViewId;
  /** Instrução curta e acionável. */
  task: string;
  /** Recursos liberados ao concluir o passo. */
  unlocks: FeatureId[];
  /** Tipos de ação do reducer que dão o passo por cumprido. */
  completedBy: string[];
  reward?: string;
}

// ---------------------------------------------------------------- Eventos

export type EventTone = 'info' | 'sucesso' | 'alerta' | 'erro' | 'tutorial';

export interface GameEvent {
  id: string;
  day: number;
  hour: number;
  tone: EventTone;
  message: string;
}

// ---------------------------------------------------------------- Estado

export interface GameState {
  closing?:import('./closing').Closing;
  firstCounterSale?: boolean;
  people?: import("./attributes").People;
  forklifts?: { gas: boolean; electric: boolean };
  movement?: import('./movement').Movement;
  movementLeads?: Partial<Record<import('./movement').Job,string>>;
  supplyAlerts?: string[];
  supplyNotices?: string[];
  machineProducts?: Record<string,string[]>;
  shortageHours?: number;
  blockedInputs?: string[];
  workingEquipment?: string[];
  lastProducedLots?: {hour:number;lots:import('./finished-goods').FinishedLot[]};
  finishedLots?: import('./finished-goods').FinishedLot[];
  lastCounterLots?: {hour:number;lots:import('./finished-goods').LotPortion[]};
  autoReorderCashFloor?: number;
  productionRemainders?: Record<string,number>;
  counterQuotes?: Record<string, import('./pickups').Pickup[]>;
  nextPickup?: number;
  pickupHistory?: {at:number;key:string;qty:number;ticket:number}[];
  collected?: {hour:number;key:string;qty:number;ticket:number;arrival:number}[];
  spotDemandRemainderPrices?: Record<string,number>;
  spotDemandRemainders?: Record<string,number>;
  skipUntilHour?: number;
  autoPauseImportant?: boolean;
  workforce?: import('./workforce').Workforce;
  /** Hora absoluta desde o início da partida. Dia = floor(hour / 24) + 1. */
  hour: number;
  cash: number;
  paused: boolean;
  speed: 1 | 2 | 4;

  tutorialStep: number;
  guide?: {steel?:string; received?:boolean; contract?:string; shipment?:string; fast?:boolean; reviewed?:boolean};
  tutorialCompleted: boolean;
  /** Tela de abertura já lida; enquanto false o jogo mostra a apresentação. */
  introSeen: boolean;
  /** Enquanto false, nada é gravado em disco. */
  persistenceEnabled: boolean;
  unlocked: FeatureId[];

  equipment: Equipment[];
  tools: Tool[];
  stock: StockLine[];
  /** Unidades de operação: a matriz herdada e as filiais que vierem depois. */
  properties: Property[];
  modules?: import("./modular").Cell[];
  kanban?: import("./kanban").Kanban;
  slotOrder?:number[]
  /**
   * Ampliações internas de armazenagem, somadas à capacidade dos imóveis.
   * Era `storageCapacity` e valia a capacidade inteira; hoje o espaço vem do
   * imóvel, e este número é só o que a obra acrescentou por cima.
   */
  storageExpansion: number;
  finishedGoods: Record<string, number>;
  /** Qualidade média ponderada do estoque de produto acabado. */
  finishedQuality: number;

  employees: Employee[];
  /** Currículos na mesa: resultado da última busca de recrutamento. */
  candidates: Candidate[];
  /**
   * Ids da base pré-definida que já saíram do mercado — contratados, demitidos
   * ou que pediram demissão. Nenhum deles volta ao funil.
   */
  hiredCandidateIds: string[];
  recruitment: RecruitmentState;

  vehicles: Vehicle[];
  contracts: Contract[];
  shipments: Shipment[];
  /** Vendas já entregues, ainda não pagas (consignação). */
  receivables: Receivable[];
  /** Histórico por comprador da base de clientes. */
  clientRelations: ClientRelation[];

  products: Product[];
  strategy: SalesStrategy;

  ledger: LedgerEntry[];
  history: DailySnapshot[];

  researchPoints: number;
  laboratories: number;
  research: ResearchProject | null;
  completedTech: string[];
  /** Projetos de produto já desenvolvidos pelo P&D. */
  completedBlueprints: string[];

  marketingBudget: number;
  activeCampaigns: ActiveCampaign[];

  activeMarkets: ActiveMarket[];

  sustainability: number;
  reputation: number;
  activeInitiatives: ActiveInitiative[];
  /** Pontualidade e qualidade acumuladas — insumo do cálculo de reputação. */
  deliveryRecord: DeliveryRecord;

  /** Financiamentos em curso. */
  loans: Loan[];
  /** Investidores que já entraram no capital. */
  shareholders: Shareholder[];
  /** Fatia da empresa que ainda é do jogador, 0-1. */
  founderEquity: number;

  /** Áreas rodando no piloto automático. */
  administration?: import('./administration').Administration;
  delegation: Record<DelegationAreaId, boolean>;

  events: GameEvent[];
  /** Peças concluídas desde o primeiro dia; usado para liberar produtos novos. */
  totalProduced: number;
  /** Contratos levados até o fim; destrava os tipos mais arriscados. */
  contractsCompleted: number;
  /** Metas de curto prazo já cumpridas, por id. */
  goalsDone: string[];
  /** Acumuladores do dia corrente, zerados no fechamento diário. */
  today: { produced: number; sold: number; revenue: number; expenses: number };

  market: MarketState;
  escrow: EscrowState;
  multiplayer: MultiplayerState;
  autoSell: AutoSellConfig;
}

export interface MarketState {
  quotes: Record<string, { symbol: string; quote: Quote; depth: DepthView }>;
  myOrders: MarketOrder[];
  listings: AssetListing[];
  trades: MarketTrade[];
  rivals: RivalSummary[];
  serverTime: number;
  appliedTrades: string[];
}

export interface EscrowEntry {
  orderId: string;
  symbol: string;
  side: OrderSide;
  limitPrice: number;
  cash: number;
  qty: number;
  quality: number | null;
}

export interface EscrowState {
  entries: EscrowEntry[];
}

export interface MultiplayerState {
  enabled: boolean;
  mode: 'local' | 'remoto';
  status: 'offline' | 'conectando' | 'online' | 'erro';
  detail: string | null;
  identity: { playerId: string; company: string } | null;
}

export interface AutoSellConfig {
  markup?: number;
  minLot?: number;
  enabled: boolean;
  symbol: string | null;
  price: number;
  qty: number;
}

export interface RivalSummary {
  playerId: string;
  company: string;
  kind: 'jogador' | 'simulado' | 'institucional';
  reputation: number;
  dailyOutput: number;
  online: boolean;
}

export interface AssetListing {
  listingId: string;
  kind: 'equipamento' | 'ferramenta';
  modelId: string;
  sellerId: string;
  sellerCompany: string;
  price: number;
  condition: number;
  hoursRun: number;
  createdAt: number;
  status: 'anunciado' | 'vendido' | 'retirado';
}
