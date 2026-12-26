// Estado inicial: uma fábrica básica de verdade.
// Um galpão, uma bancada, caixa curto, nenhum funcionário, nenhum cliente.
// Todo painel avançado começa vazio — é o jogo que os preenche.

import { PRODUCTS } from './content';
import { INITIAL_UNLOCKS } from './tutorial';
import type { GameState } from './types';

/** Hora do primeiro tique: dia 1, 8h da manhã. */
export const START_HOUR = 8;

export function createInitialState(): GameState {
  return {
    workforce: {mode:'automatico',orders:[],overtime:[],careers:{},history:[]},
    autoReorderCashFloor: 5000,
    autoPauseImportant: true,
    productionRemainders: {},
    spotDemandRemainders: {},
    hour: START_HOUR,
    cash: 32000,
    paused: true,
    forklifts: {gas:true,electric:true},
    speed: 1,

    tutorialStep: 0,
    tutorialCompleted: false,
    introSeen: false,
    persistenceEnabled: false,
    unlocked: [...INITIAL_UNLOCKS],

    equipment: [
      {
        id: 'eq-1',
        modelId: 'banca-mb50',
        integrity: 100,
        status: 'parado',
        operators: [],
        tools: [],
        hoursRun: 0,
        maintenanceUntil: null,
        speed: 1,
        nightShift: false,
        resumeAfterMaintenance: false,
      },
    ],
    tools: [],
    stock: [
      { itemId: 'aco-1020', qty: 120, avgCost: 11.5, reorderPoint: 150, autoReorder: false, autoReorderQty: 400 },
      { itemId: 'embalagem', qty: 80, avgCost: 2.1, reorderPoint: 90, autoReorder: false, autoReorderQty: 250 },
      { itemId: 'epi', qty: 2, avgCost: 95, reorderPoint: 2, autoReorder: false, autoReorderQty: 4 },
    ],
    // O galpão da família: herdado, quitado, sem mensalidade. Toda a
    // capacidade e as vagas de máquina da fábrica saem daqui até o jogador
    // alugar, financiar ou comprar outra unidade.
    properties: [
      {
        id: 'imv-heranca',
        propertyId: 'heranca-interior',
        tenure: 'herdado',
        acquiredDay: 1,
        loanId: null,
      },
    ],
    storageExpansion: 0,
    finishedGoods: {},
    finishedQuality: 0,

    employees: [],
    candidates: [],
    hiredCandidateIds: [],
    recruitment: { lastSearchDay: {}, lastChannel: null },

    vehicles: [],
    contracts: [],
    shipments: [],
    receivables: [],
    clientRelations: [],

    products: PRODUCTS.map((p) => ({ ...p, bom: p.bom.map((b) => ({ ...b })) })),
    strategy: {
      positioning: 'equilibrado',
      discount: 0,
      contractShare: 0.5,
      deliveryPriority: 'media',
    },

    ledger: [
      {
        id: 'led-0',
        day: 1,
    hour: START_HOUR,
        category: 'investimento',
        description: 'Capital próprio inicial',
        amount: 32000,
      },
    ],
    history: [],

    researchPoints: 0,
    laboratories: 0,
    research: null,
    completedTech: [],
    completedBlueprints: [],

    marketingBudget: 0,
    activeCampaigns: [],

    activeMarkets: [],

    sustainability: 28,
    reputation: 45,
    activeInitiatives: [],
    deliveryRecord: { onTime: 0, late: 0, belowQuality: 0, broken: 0 },

    loans: [],
    shareholders: [],
    founderEquity: 1,

    events: [
      {
        id: 'ev-0',
        day: 1,
    hour: START_HOUR,
        tone: 'tutorial',
        message: 'Bem-vindo. O relógio está parado até você dar a primeira ordem.',
      },
    ],
    delegation: { compras: false, manutencao: false, escalas: false, rh: false, comercial: false, marketing:false, sustentabilidade:false, pesquisa:false },

    totalProduced: 0,
    contractsCompleted: 0,
    goalsDone: [],
    today: { produced: 0, sold: 0, revenue: 0, expenses: 0 },

    market: {
      quotes: {},
      myOrders: [],
      listings: [],
      trades: [],
      rivals: [],
      serverTime: 0,
      appliedTrades: [],
    },
    escrow: { entries: [] },
    multiplayer: {
      enabled: false,
      mode: 'local',
      status: 'offline',
      detail: null,
      identity: null,
    },
    autoSell: { enabled: false, symbol: null, price: 0, qty: 0 },
  };
}
