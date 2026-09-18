// Tipos do motor de leilão compartilhado (orderBook.js).
// O módulo é JavaScript para poder rodar sem build no servidor Node; a tipagem
// vive aqui e vale tanto para o cliente quanto para quem importar do servidor.

export type OrderSide = 'compra' | 'venda';

export type OrderStatus = 'aberta' | 'parcial' | 'executada' | 'cancelada' | 'expirada';

/** Metadados que viajam com o lote — hoje, a qualidade do produto ofertado. */
export interface OrderMeta {
  quality?: number;
  [key: string]: unknown;
}

export interface MarketOrder {
  orderId: string;
  /** Instrumento negociado, ex.: `bem:sup-100` ou `item:aco-1020`. */
  symbol: string;
  side: OrderSide;
  playerId: string;
  company: string;
  price: number;
  qty: number;
  filled: number;
  /** Epoch em milissegundos. */
  createdAt: number;
  expiresAt: number | null;
  status: OrderStatus;
  meta: OrderMeta | null;
}

export interface MarketTrade {
  tradeId: string;
  symbol: string;
  price: number;
  qty: number;
  buyerId: string;
  buyerCompany: string;
  sellerId: string;
  sellerCompany: string;
  buyOrderId: string;
  sellOrderId: string;
  at: number;
  meta: OrderMeta | null;
}

export interface OrderBook {
  bids: MarketOrder[];
  asks: MarketOrder[];
  lastPrice: number | null;
  trades: MarketTrade[];
}

export interface Quote {
  bid: number | null;
  ask: number | null;
  spread: number | null;
  lastPrice: number | null;
  bidDepth: number;
  askDepth: number;
}

export interface DepthLevel {
  price: number;
  qty: number;
}

export interface DepthView {
  bids: DepthLevel[];
  asks: DepthLevel[];
}

export interface PlaceOrderInput {
  orderId?: string;
  symbol: string;
  side: OrderSide;
  playerId: string;
  company: string;
  price: number;
  qty: number;
  expiresAt?: number | null;
  meta?: OrderMeta | null;
}

export interface PlaceOrderResult {
  order: MarketOrder;
  trades: MarketTrade[];
  expired: MarketOrder[];
}

export function createBook(): OrderBook;
export function purgeExpired(book: OrderBook, now: number): MarketOrder[];
export function remaining(order: MarketOrder): number;
export function placeOrder(book: OrderBook, input: PlaceOrderInput, now: number): PlaceOrderResult;
export function cancelOrder(book: OrderBook, orderId: string, playerId?: string): MarketOrder | null;
export function bestQuote(book: OrderBook): Quote;
export function depth(book: OrderBook, levels?: number): DepthView;
export function ordersOf(book: OrderBook, playerId: string): MarketOrder[];
