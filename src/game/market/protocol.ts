// Protocolo de fio entre cliente e servidor autoritativo.
//
// Uma mensagem por quadro WebSocket, JSON puro. Toda requisição do cliente
// carrega `reqId` e recebe exatamente um `ack` de volta; o servidor também
// empurra eventos não solicitados (cotações, execuções, anúncios).
//
// Este arquivo é a fonte da verdade do formato. O servidor de referência em
// `server/index.mjs` implementa o mesmo contrato.

import type {
  AssetListing,
  ListingKind,
  MarketSnapshot,
  OrderSide,
  RivalSummary,
  SymbolSnapshot,
} from './types';
import type { MarketOrder, MarketTrade } from '../../shared/orderBook';

export const PROTOCOL_VERSION = 1;

// ------------------------------------------------------------ Cliente → servidor

export type ClientMessage =
  | { t: 'hello'; version: number; playerId: string; company: string }
  | {
      t: 'order';
      reqId: string;
      orderId?: string;
      symbol: string;
      side: OrderSide;
      price: number;
      qty: number;
      ttlMinutes?: number;
      quality?: number;
    }
  | { t: 'cancel'; reqId: string; orderId: string }
  | {
      t: 'list';
      reqId: string;
      kind: ListingKind;
      modelId: string;
      price: number;
      condition: number;
      hoursRun: number;
    }
  | { t: 'buyListing'; reqId: string; listingId: string }
  | { t: 'withdrawListing'; reqId: string; listingId: string }
  | { t: 'ping'; reqId: string };

// ------------------------------------------------------------ Servidor → cliente

export type ServerMessage =
  | { t: 'welcome'; version: number; playerId: string; snapshot: MarketSnapshot }
  | { t: 'snapshot'; snapshot: MarketSnapshot }
  | { t: 'quotes'; symbols: SymbolSnapshot[]; serverTime: number }
  | { t: 'fill'; trade: MarketTrade; side: OrderSide; orderId: string }
  | { t: 'order'; order: MarketOrder }
  | { t: 'listings'; listings: AssetListing[] }
  | { t: 'listingSold'; listing: AssetListing }
  | { t: 'rivals'; rivals: RivalSummary[] }
  | { t: 'ack'; reqId: string; ok: true; payload?: unknown }
  | { t: 'ack'; reqId: string; ok: false; error: string };

export const encode = (message: ClientMessage): string => JSON.stringify(message);

export function decode(raw: string): ServerMessage | null {
  try {
    const parsed = JSON.parse(raw) as ServerMessage;
    return typeof parsed === 'object' && parsed !== null && 't' in parsed ? parsed : null;
  } catch {
    return null;
  }
}

/** Endereço do servidor, configurável por variável de ambiente do Vite. */
export function defaultServerUrl(): string {
  const configured = import.meta.env?.VITE_MARKET_URL as string | undefined;
  if (configured) return configured;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.hostname}:8787`;
}
