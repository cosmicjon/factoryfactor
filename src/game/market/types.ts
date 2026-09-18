// Tipos da economia multijogador.
//
// Dois mercados convivem, porque as mercadorias não são todas iguais:
//
//  1. LIVRO DE OFERTAS (fungível) — insumos, componentes e produto acabado.
//     Unidades são intercambiáveis, então cabe leilão contínuo por preço.
//  2. CLASSIFICADOS (lote único) — maquinário e ferramentas usados. Cada peça
//     carrega integridade e horas de uso próprias, logo é anúncio individual.

import type {
  MarketOrder,
  MarketTrade,
  OrderSide,
  Quote,
  DepthView,
} from '../../shared/orderBook';

export type { MarketOrder, MarketTrade, OrderSide, Quote, DepthView };

// ------------------------------------------------------------------ Símbolos

export type SymbolKind = 'bem' | 'item';

/** `bem:sup-100` (produto acabado) ou `item:aco-1020` (almoxarifado). */
export type MarketSymbol = string;

export const symbolFor = (kind: SymbolKind, id: string): MarketSymbol => `${kind}:${id}`;

export function parseSymbol(symbol: MarketSymbol): { kind: SymbolKind; id: string } {
  const [kind, ...rest] = symbol.split(':');
  return { kind: (kind === 'bem' ? 'bem' : 'item') as SymbolKind, id: rest.join(':') };
}

// ------------------------------------------------------------------ Identidade

export interface PlayerIdentity {
  playerId: string;
  company: string;
}

export type ConnectionStatus = 'offline' | 'conectando' | 'online' | 'erro';

/** De onde vem a contraparte. */
export type MarketMode = 'local' | 'remoto';

export interface RivalSummary {
  playerId: string;
  company: string;
  /** Simulado ou humano conectado. */
  kind: 'jogador' | 'simulado' | 'institucional';
  reputation: number;
  dailyOutput: number;
  online: boolean;
}

// ------------------------------------------------------------------ Classificados

export type ListingKind = 'equipamento' | 'ferramenta';

export interface AssetListing {
  listingId: string;
  kind: ListingKind;
  /** modelId do catálogo. */
  modelId: string;
  sellerId: string;
  sellerCompany: string;
  price: number;
  /** Integridade (equipamento) ou vida útil (ferramenta), 0-100. */
  condition: number;
  hoursRun: number;
  createdAt: number;
  status: 'anunciado' | 'vendido' | 'retirado';
}

// ------------------------------------------------------------------ Fotografia

export interface SymbolSnapshot {
  symbol: MarketSymbol;
  quote: Quote;
  depth: DepthView;
}

export interface MarketSnapshot {
  serverTime: number;
  symbols: SymbolSnapshot[];
  /** Ordens abertas do próprio jogador. */
  myOrders: MarketOrder[];
  listings: AssetListing[];
  recentTrades: MarketTrade[];
  rivals: RivalSummary[];
}

// ------------------------------------------------------------------ Eventos

/** Empurrados pelo mercado para o cliente; o reducer os aplica ao estado. */
export type MarketEvent =
  | { type: 'snapshot'; snapshot: MarketSnapshot }
  | { type: 'quotes'; symbols: SymbolSnapshot[]; serverTime: number }
  | { type: 'fill'; trade: MarketTrade; side: OrderSide; orderId: string }
  | { type: 'order'; order: MarketOrder }
  | { type: 'listings'; listings: AssetListing[] }
  /** Um anuncio SEU foi comprado: o valor precisa entrar no seu caixa. */
  | { type: 'listingSold'; listing: AssetListing }
  | { type: 'rivals'; rivals: RivalSummary[] }
  | { type: 'status'; status: ConnectionStatus; detail?: string };

// ------------------------------------------------------------------ Requisições

export interface PlaceOrderRequest {
  /** Gerado pelo cliente antes da reserva, para casar execução com lastro. */
  orderId?: string;
  symbol: MarketSymbol;
  side: OrderSide;
  price: number;
  qty: number;
  /** Minutos reais até a ordem expirar sozinha. */
  ttlMinutes?: number;
  /** Qualidade do lote, obrigatório em vendas de produto acabado. */
  quality?: number;
}

export interface ListAssetRequest {
  kind: ListingKind;
  modelId: string;
  price: number;
  condition: number;
  hoursRun: number;
  /** Id local da peça, para o cliente saber o que remover do pátio. */
  localRef: string;
}

export interface OrderOutcome {
  order: MarketOrder;
  trades: MarketTrade[];
}
