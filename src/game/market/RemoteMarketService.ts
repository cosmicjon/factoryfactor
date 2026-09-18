// Cliente WebSocket do servidor autoritativo.
//
// Implementa a mesma interface do LocalMarketService, então o restante do jogo
// não sabe (nem precisa saber) qual dos dois está em uso. Reconecta sozinho com
// espera exponencial e ressincroniza pelo snapshot que o servidor envia no
// `welcome`.

import { MarketError, type MarketService } from './MarketService';
import { decode, defaultServerUrl, encode, PROTOCOL_VERSION } from './protocol';
import type { ClientMessage, ServerMessage } from './protocol';
import type {
  AssetListing,
  ListAssetRequest,
  MarketEvent,
  MarketSnapshot,
  OrderOutcome,
  PlaceOrderRequest,
  PlayerIdentity,
} from './types';

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_BACKOFF_MS = 15_000;

interface Pending {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timer: number;
}

export class RemoteMarketService implements MarketService {
  readonly mode = 'remoto' as const;

  private socket: WebSocket | null = null;
  private handlers = new Set<(event: MarketEvent) => void>();
  private pending = new Map<string, Pending>();
  private identity: PlayerIdentity | null = null;
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;
  private closedByUs = false;
  private sequence = 0;

  constructor(private readonly url: string = defaultServerUrl()) {}

  // ---------------------------------------------------------------- Ciclo

  connect(identity: PlayerIdentity): Promise<MarketSnapshot> {
    this.identity = identity;
    this.closedByUs = false;
    return this.open();
  }

  private open(): Promise<MarketSnapshot> {
    const identity = this.identity;
    if (!identity) return Promise.reject(new MarketError('Identidade não definida.'));

    this.emit({ type: 'status', status: 'conectando' });

    return new Promise<MarketSnapshot>((resolve, reject) => {
      let settled = false;
      let socket: WebSocket;
      try {
        socket = new WebSocket(this.url);
      } catch {
        this.emit({ type: 'status', status: 'erro', detail: `Endereço inválido: ${this.url}` });
        reject(new MarketError(`Não foi possível abrir conexão com ${this.url}.`));
        return;
      }
      this.socket = socket;

      socket.onopen = () => {
        this.reconnectAttempt = 0;
        this.send({
          t: 'hello',
          version: PROTOCOL_VERSION,
          playerId: identity.playerId,
          company: identity.company,
        });
      };

      socket.onmessage = (raw) => {
        const message = decode(String(raw.data));
        if (!message) return;
        if (message.t === 'welcome' && !settled) {
          settled = true;
          this.emit({ type: 'status', status: 'online' });
          this.emit({ type: 'snapshot', snapshot: message.snapshot });
          resolve(message.snapshot);
          return;
        }
        this.handleMessage(message);
      };

      socket.onerror = () => {
        this.emit({
          type: 'status',
          status: 'erro',
          detail: `Falha de conexão com ${this.url}.`,
        });
        if (!settled) {
          settled = true;
          reject(new MarketError(`Servidor de mercado inacessível em ${this.url}.`));
        }
      };

      socket.onclose = () => {
        this.failAllPending('Conexão encerrada.');
        if (this.closedByUs) {
          this.emit({ type: 'status', status: 'offline' });
          return;
        }
        this.emit({ type: 'status', status: 'erro', detail: 'Conexão perdida. Reconectando…' });
        this.scheduleReconnect();
      };
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectAttempt += 1;
    const delay = Math.min(MAX_BACKOFF_MS, 800 * 2 ** (this.reconnectAttempt - 1));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      // A promessa aqui é descartada: quem escuta recebe o snapshot por evento.
      this.open().catch(() => undefined);
    }, delay);
  }

  disconnect(): void {
    this.closedByUs = true;
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.failAllPending('Desconectado.');
    this.socket?.close();
    this.socket = null;
    this.emit({ type: 'status', status: 'offline' });
  }

  subscribe(handler: (event: MarketEvent) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  private emit(event: MarketEvent): void {
    for (const handler of this.handlers) handler(event);
  }

  // ---------------------------------------------------------------- Mensagens

  private handleMessage(message: ServerMessage): void {
    switch (message.t) {
      case 'ack': {
        const pending = this.pending.get(message.reqId);
        if (!pending) return;
        window.clearTimeout(pending.timer);
        this.pending.delete(message.reqId);
        if (message.ok) pending.resolve(message.payload);
        else pending.reject(new MarketError(message.error));
        return;
      }
      case 'snapshot':
        this.emit({ type: 'snapshot', snapshot: message.snapshot });
        return;
      case 'quotes':
        this.emit({ type: 'quotes', symbols: message.symbols, serverTime: message.serverTime });
        return;
      case 'fill':
        this.emit({ type: 'fill', trade: message.trade, side: message.side, orderId: message.orderId });
        return;
      case 'order':
        this.emit({ type: 'order', order: message.order });
        return;
      case 'listings':
        this.emit({ type: 'listings', listings: message.listings });
        return;
      case 'listingSold':
        this.emit({ type: 'listingSold', listing: message.listing });
        return;
      case 'rivals':
        this.emit({ type: 'rivals', rivals: message.rivals });
        return;
      default:
        return;
    }
  }

  private send(message: ClientMessage): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      throw new MarketError('Sem conexão com o servidor de mercado.');
    }
    this.socket.send(encode(message));
  }

  private nextReqId(): string {
    this.sequence += 1;
    return `r${this.sequence.toString(36)}`;
  }

  private request<T>(build: (reqId: string) => ClientMessage): Promise<T> {
    const reqId = this.nextReqId();
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(reqId);
        reject(new MarketError('O servidor de mercado não respondeu a tempo.'));
      }, REQUEST_TIMEOUT_MS);

      this.pending.set(reqId, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      });

      try {
        this.send(build(reqId));
      } catch (error) {
        window.clearTimeout(timer);
        this.pending.delete(reqId);
        reject(error instanceof Error ? error : new MarketError('Falha ao enviar requisição.'));
      }
    });
  }

  private failAllPending(reason: string): void {
    for (const [, pending] of this.pending) {
      window.clearTimeout(pending.timer);
      pending.reject(new MarketError(reason));
    }
    this.pending.clear();
  }

  // ---------------------------------------------------------------- Operações

  placeOrder(request: PlaceOrderRequest): Promise<OrderOutcome> {
    return this.request<OrderOutcome>((reqId) => ({
      t: 'order',
      reqId,
      orderId: request.orderId,
      symbol: request.symbol,
      side: request.side,
      price: request.price,
      qty: request.qty,
      ttlMinutes: request.ttlMinutes,
      quality: request.quality,
    }));
  }

  async cancelOrder(orderId: string): Promise<void> {
    await this.request<unknown>((reqId) => ({ t: 'cancel', reqId, orderId }));
  }

  listAsset(request: ListAssetRequest): Promise<AssetListing> {
    return this.request<AssetListing>((reqId) => ({
      t: 'list',
      reqId,
      kind: request.kind,
      modelId: request.modelId,
      price: request.price,
      condition: request.condition,
      hoursRun: request.hoursRun,
    }));
  }

  buyListing(listingId: string): Promise<AssetListing> {
    return this.request<AssetListing>((reqId) => ({ t: 'buyListing', reqId, listingId }));
  }

  async withdrawListing(listingId: string): Promise<void> {
    await this.request<unknown>((reqId) => ({ t: 'withdrawListing', reqId, listingId }));
  }
}
