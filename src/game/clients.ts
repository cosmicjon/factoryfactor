// Base de clientes.
//
// Antes o nome do comprador era sorteado de uma lista de oito e não significava
// nada: fechar com a Metalúrgica Vale Verde era igual a fechar com a Construtora
// Andrade. Agora a carteira é uma escada fixa.
//
// Cada comprador tem porte, setor, exigência de acabamento e tipos de contrato
// que trabalha — e uma reputação mínima para atender o telefone. O jogador vê a
// lista inteira desde o primeiro dia, com quem ainda não o recebe e o que falta
// para isso mudar. É a régua de progresso da estação Logística.

import type { ClientModel, ClientRelation, ClientSector, GameState } from './types';

export const SECTOR_LABEL: Record<ClientSector, string> = {
  construcao: 'Construção civil',
  metalurgia: 'Metalurgia',
  agro: 'Agronegócio',
  automotivo: 'Automotivo',
  eletronica: 'Eletroeletrônico',
  distribuicao: 'Distribuição',
  energia: 'Energia',
  publico: 'Setor público',
};

/**
 * A carteira, em ordem de dificuldade. As duas primeiras entradas existem para
 * a fábrica do dia 1: compram pouco, pagam pouco e não exigem nada.
 */
export const CLIENTS: ClientModel[] = [
  {
    clientId: 'ferragens-itaquera',
    name: 'Ferragens Itaquera',
    sector: 'distribuicao',
    requiresReputation: 0,
    requiresCompleted: 0,
    sizeFactor: 0.6,
    priceFactor: 0.94,
    qualityBias: -6,
    kinds: ['avulso'],
    wants: [],
    description:
      'Loja de bairro que revende no balcão. Compra pouco, paga na hora e não olha o acabamento com lupa.',
  },
  {
    clientId: 'construtora-andrade',
    name: 'Construtora Andrade',
    sector: 'construcao',
    requiresReputation: 0,
    requiresCompleted: 0,
    sizeFactor: 0.85,
    priceFactor: 0.98,
    qualityBias: -4,
    kinds: ['avulso', 'recorrente'],
    wants: [],
    description:
      'Obra de médio porte. O que ela quer é peça na data — acabamento perfeito é secundário para quem vai concretar em cima.',
  },
  {
    clientId: 'agropecas',
    name: 'AgroPeças S.A.',
    sector: 'agro',
    requiresReputation: 34,
    requiresCompleted: 0,
    sizeFactor: 1,
    priceFactor: 1.02,
    qualityBias: -2,
    kinds: ['avulso', 'recorrente'],
    wants: [],
    description:
      'Distribuidor de peça de reposição para maquinário agrícola. Volume sazonal e pagamento pontual.',
  },
  {
    clientId: 'metalurgica-vale-verde',
    name: 'Metalúrgica Vale Verde',
    sector: 'metalurgia',
    requiresReputation: 42,
    requiresCompleted: 1,
    sizeFactor: 1.15,
    priceFactor: 1.06,
    qualityBias: 2,
    kinds: ['recorrente', 'avulso'],
    wants: [],
    description:
      'Terceiriza etapas da própria linha. Cadência fixa, e a primeira a reclamar quando a peça chega fora do padrão.',
  },
  {
    clientId: 'distribuidora-norte',
    name: 'Distribuidora Norte',
    sector: 'distribuicao',
    requiresReputation: 48,
    requiresCompleted: 1,
    sizeFactor: 1.4,
    priceFactor: 1.04,
    qualityBias: 0,
    kinds: ['recorrente', 'consignado'],
    wants: [],
    description:
      'Atacadista regional. Pede lote grande e gosta de consignação — quer estoque na prateleira sem pagar adiantado.',
  },
  {
    clientId: 'grupo-serra-azul',
    name: 'Grupo Serra Azul',
    sector: 'energia',
    requiresReputation: 55,
    requiresCompleted: 2,
    sizeFactor: 1.3,
    priceFactor: 1.14,
    qualityBias: 5,
    kinds: ['recorrente', 'exclusivo'],
    wants: [],
    description:
      'Manutenção de subestações. Paga acima do mercado e não aceita peça fora de especificação — nem uma vez.',
  },
  {
    clientId: 'montadora-bandeirante',
    name: 'Montadora Bandeirante',
    sector: 'automotivo',
    requiresReputation: 60,
    requiresCompleted: 3,
    sizeFactor: 1.8,
    priceFactor: 1.12,
    qualityBias: 6,
    kinds: ['exclusivo', 'recorrente'],
    wants: [],
    description:
      'Linha de montagem que não pode parar. Volume alto, exclusividade quase certa e tolerância baixa a atraso.',
  },
  {
    clientId: 'industrias-pirai',
    name: 'Indústrias Piraí',
    sector: 'metalurgia',
    requiresReputation: 64,
    requiresCompleted: 4,
    sizeFactor: 1.6,
    priceFactor: 1.18,
    qualityBias: 8,
    kinds: ['exclusivo', 'consignado'],
    wants: [],
    description:
      'Grupo industrial que compra para revender com a própria marca. Paga bem e audita cada lote.',
  },
  {
    clientId: 'nordeste-eletro',
    name: 'Nordeste Eletro',
    sector: 'eletronica',
    requiresReputation: 68,
    requiresCompleted: 5,
    sizeFactor: 1.5,
    priceFactor: 1.22,
    qualityBias: 9,
    kinds: ['consignado', 'exclusivo'],
    wants: [],
    description:
      'Fabricante de equipamento eletroeletrônico. Trabalha em consignação e mede tudo o que recebe.',
  },
  {
    clientId: 'consorcio-metroviario',
    name: 'Consórcio Metroviário',
    sector: 'publico',
    requiresReputation: 74,
    requiresCompleted: 7,
    sizeFactor: 2.2,
    priceFactor: 1.3,
    qualityBias: 10,
    kinds: ['exclusivo', 'recorrente'],
    wants: [],
    description:
      'Contrato de infraestrutura pública. O maior cheque do jogo, com auditoria de qualidade e multa proporcional ao porte.',
  },
];

export const clientModel = (clientId: string): ClientModel =>
  CLIENTS.find((c) => c.clientId === clientId) ?? CLIENTS[0];

/** Compradores que hoje aceitam conversar com esta fábrica. */
export const availableClients = (state: GameState): ClientModel[] =>
  CLIENTS.filter(
    (c) =>
      state.reputation >= c.requiresReputation &&
      state.contractsCompleted >= c.requiresCompleted,
  );

/** O que falta para o comprador abrir a porta. */
export function missingForClient(state: GameState, client: ClientModel): string[] {
  const missing: string[] = [];
  if (state.reputation < client.requiresReputation) {
    missing.push(`reputação ${client.requiresReputation} (hoje ${state.reputation.toFixed(0)})`);
  }
  if (state.contractsCompleted < client.requiresCompleted) {
    missing.push(
      `${client.requiresCompleted - state.contractsCompleted} contrato(s) concluído(s) a mais`,
    );
  }
  return missing;
}

const emptyRelation = (clientId: string): ClientRelation => ({
  clientId,
  contractsDone: 0,
  contractsBroken: 0,
  billed: 0,
  lastDeliveryDay: null,
});

/** Histórico com um comprador, com valor padrão para saves antigos. */
export function relationWith(state: GameState, clientId: string): ClientRelation {
  return state.clientRelations?.find((r) => r.clientId === clientId) ?? emptyRelation(clientId);
}

/**
 * Confiança acumulada com um comprador, de -0,4 a 0,48. Cliente já bem atendido
 * pede volume maior e aceita termos melhores para a fábrica; cliente que levou
 * um contrato rompido cobra desconto e encolhe o pedido.
 */
export function clientTrust(state: GameState, clientId: string): number {
  const rel = relationWith(state, clientId);
  const good = Math.min(4, rel.contractsDone) * 0.12;
  const bad = Math.min(3, rel.contractsBroken) * 0.18;
  return Math.max(-0.4, Math.min(0.48, good - bad));
}

/** Registra um evento de carteira no histórico do comprador. */
export function recordClientEvent(
  state: GameState,
  clientId: string,
  patch: Partial<Omit<ClientRelation, 'clientId'>>,
): void {
  if (!state.clientRelations) state.clientRelations = [];
  let rel = state.clientRelations.find((r) => r.clientId === clientId);
  if (!rel) {
    rel = emptyRelation(clientId);
    state.clientRelations.push(rel);
  }
  if (patch.contractsDone !== undefined) rel.contractsDone += patch.contractsDone;
  if (patch.contractsBroken !== undefined) rel.contractsBroken += patch.contractsBroken;
  if (patch.billed !== undefined) rel.billed += patch.billed;
  if (patch.lastDeliveryDay !== undefined) rel.lastDeliveryDay = patch.lastDeliveryDay;
}
