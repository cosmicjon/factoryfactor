// Mercado local: livro em memória, fábricas rivais simuladas e as duas pontas
// institucionais da economia.
//
// POR QUE EXISTEM PARTICIPANTES INSTITUCIONAIS
// Uma economia fechada só entre jogadores não tem de onde tirar matéria-prima
// nem para onde escoar produto acabado — sem fonte e sem ralo, o dinheiro
// circula até estagnar. Duas contrapartes resolvem isso:
//
//   Fornecedor Industrial — vende insumos primários. É a origem da matéria.
//   Mercado Consumidor    — compra produto acabado. É a origem do dinheiro.
//
// Ambos operam a preços piores que os praticados entre jogadores, e reagem à
// pressão agregada: comprar muito insumo encarece o insumo; despejar produto
// acabado derruba o preço que o consumidor paga. Negociar com gente de verdade
// é sempre melhor — os institucionais são só o piso de liquidez que mantém a
// partida jogável com poucos jogadores online.

import {
  EQUIPMENT_MODELS,
  ITEM_MODELS,
  PRODUCTS,
  TOOL_MODELS,
  itemModel,
} from '../content';
import {
  bestQuote,
  cancelOrder as cancelInBook,
  createBook,
  depth,
  ordersOf,
  placeOrder as placeInBook,
} from '../../shared/orderBook';
import type {
  MarketOrder,
  MarketTrade,
  OrderBook,
  PlaceOrderInput,
} from '../../shared/orderBook';
import { MarketError, type MarketService } from './MarketService';
import {
  parseSymbol,
  symbolFor,
  type AssetListing,
  type ListAssetRequest,
  type MarketEvent,
  type MarketSnapshot,
  type MarketSymbol,
  type OrderOutcome,
  type PlaceOrderRequest,
  type PlayerIdentity,
  type RivalSummary,
  type SymbolSnapshot,
} from './types';

const SUPPLIER = { playerId: 'npc-fornecedor', company: 'Fornecedor Industrial' };
const CONSUMER = { playerId: 'npc-consumidor', company: 'Mercado Consumidor' };

/** Intervalo de atualização do mercado, em ms reais. */
const REFRESH_MS = 6000;
/** Validade padrão de uma ordem do jogador, em minutos reais. */
const DEFAULT_TTL_MINUTES = 30;

interface Rival {
  playerId: string;
  company: string;
  productId: string;
  /** Unidades por dia que a fábrica rival consegue despejar. */
  output: number;
  /** Agressividade na precificação: <1 vende barato, >1 segura o preço. */
  aggression: number;
  reputation: number;
  cash: number;
}

const RIVALS: Rival[] = [
  { playerId: 'sim-1', company: 'Metalfort Indústria', productId: 'sup-100', output: 120, aggression: 0.94, reputation: 62, cash: 180000 },
  { playerId: 'sim-2', company: 'Precisão Sul', productId: 'sup-100', output: 70, aggression: 1.06, reputation: 74, cash: 240000 },
  { playerId: 'sim-3', company: 'Oficina Bandeirantes', productId: 'gab-200', output: 45, aggression: 0.98, reputation: 55, cash: 96000 },
  { playerId: 'sim-4', company: 'Usimaq Componentes', productId: 'red-300', output: 18, aggression: 1.12, reputation: 81, cash: 420000 },
];

export class LocalMarketService implements MarketService {
  readonly mode = 'local' as const;

  private books = new Map<MarketSymbol, OrderBook>();
  private listings: AssetListing[] = [];
  private handlers = new Set<(event: MarketEvent) => void>();
  private identity: PlayerIdentity | null = null;
  private timer: number | null = null;
  /** Pressão de preço por símbolo, em [-1, 1]. Decai para zero com o tempo. */
  private pressure = new Map<MarketSymbol, number>();

  // ---------------------------------------------------------------- Ciclo

  async connect(identity: PlayerIdentity): Promise<MarketSnapshot> {
    this.identity = identity;
    this.emit({ type: 'status', status: 'conectando' });

    for (const item of ITEM_MODELS) this.books.set(symbolFor('item', item.itemId), createBook());
    for (const product of PRODUCTS) this.books.set(symbolFor('bem', product.id), createBook());

    this.refresh();
    this.seedListings();

    this.timer = window.setInterval(() => this.refresh(), REFRESH_MS);
    this.emit({ type: 'status', status: 'online' });
    return this.snapshot();
  }

  disconnect(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.identity = null;
    this.emit({ type: 'status', status: 'offline' });
  }

  subscribe(handler: (event: MarketEvent) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  private emit(event: MarketEvent): void {
    for (const handler of this.handlers) handler(event);
  }

  private me(): PlayerIdentity {
    if (!this.identity) throw new MarketError('Mercado não conectado.');
    return this.identity;
  }

  private book(symbol: MarketSymbol): OrderBook {
    const book = this.books.get(symbol);
    if (!book) throw new MarketError(`Instrumento desconhecido: ${symbol}`);
    return book;
  }

  // ---------------------------------------------------------------- Operações

  async placeOrder(request: PlaceOrderRequest): Promise<OrderOutcome> {
    const identity = this.me();
    const book = this.book(request.symbol);
    if (request.qty < 1) throw new MarketError('Quantidade mínima é 1 unidade.');
    if (request.price <= 0) throw new MarketError('Preço precisa ser maior que zero.');

    const ttl = (request.ttlMinutes ?? DEFAULT_TTL_MINUTES) * 60_000;
    const result = placeInBook(
      book,
      {
        orderId: request.orderId,
        symbol: request.symbol,
        side: request.side,
        playerId: identity.playerId,
        company: identity.company,
        price: request.price,
        qty: request.qty,
        expiresAt: Date.now() + ttl,
        meta: request.quality !== undefined ? { quality: request.quality } : null,
      },
      Date.now(),
    );

    this.registerPressure(request.symbol, request.side, result.trades);
    this.publishFills(result.trades);
    for (const order of result.expired) {
      if (order.playerId === identity.playerId) this.emit({ type: 'order', order });
    }
    this.emit({ type: 'order', order: result.order });
    this.publishQuotes([request.symbol]);

    return { order: result.order, trades: result.trades };
  }

  async cancelOrder(orderId: string): Promise<void> {
    const identity = this.me();
    for (const [symbol, book] of this.books) {
      const cancelled = cancelInBook(book, orderId, identity.playerId);
      if (cancelled) {
        this.emit({ type: 'order', order: cancelled });
        this.publishQuotes([symbol]);
        return;
      }
    }
    throw new MarketError('Ordem não encontrada ou pertence a outro jogador.');
  }

  async listAsset(request: ListAssetRequest): Promise<AssetListing> {
    const identity = this.me();
    const listing: AssetListing = {
      listingId: `lst_${Math.random().toString(36).slice(2, 10)}`,
      kind: request.kind,
      modelId: request.modelId,
      sellerId: identity.playerId,
      sellerCompany: identity.company,
      price: Math.round(request.price * 100) / 100,
      condition: request.condition,
      hoursRun: request.hoursRun,
      createdAt: Date.now(),
      status: 'anunciado',
    };
    this.listings = [listing, ...this.listings];
    this.emit({ type: 'listings', listings: this.listings });
    return listing;
  }

  async buyListing(listingId: string): Promise<AssetListing> {
    const identity = this.me();
    const listing = this.listings.find((l) => l.listingId === listingId);
    if (!listing) throw new MarketError('Anúncio não encontrado.');
    if (listing.status !== 'anunciado') throw new MarketError('Este anúncio já foi encerrado.');
    if (listing.sellerId === identity.playerId)
      throw new MarketError('Você não pode comprar o próprio anúncio.');

    listing.status = 'vendido';
    this.listings = [...this.listings];
    this.emit({ type: 'listings', listings: this.listings });
    return listing;
  }

  async withdrawListing(listingId: string): Promise<void> {
    const identity = this.me();
    const listing = this.listings.find((l) => l.listingId === listingId);
    if (!listing || listing.sellerId !== identity.playerId)
      throw new MarketError('Anúncio não encontrado.');
    listing.status = 'retirado';
    this.listings = [...this.listings];
    this.emit({ type: 'listings', listings: this.listings });
  }

  // ---------------------------------------------------------------- Fotografia

  private symbolSnapshots(symbols?: MarketSymbol[]): SymbolSnapshot[] {
    const keys = symbols ?? [...this.books.keys()];
    return keys.map((symbol) => ({
      symbol,
      quote: bestQuote(this.book(symbol)),
      depth: depth(this.book(symbol)),
    }));
  }

  private snapshot(): MarketSnapshot {
    const identity = this.me();
    const myOrders: MarketOrder[] = [];
    const recentTrades: MarketTrade[] = [];
    for (const book of this.books.values()) {
      myOrders.push(...ordersOf(book, identity.playerId));
      recentTrades.push(...book.trades);
    }
    recentTrades.sort((a, b) => b.at - a.at);

    return {
      serverTime: Date.now(),
      symbols: this.symbolSnapshots(),
      myOrders,
      listings: this.listings.filter((l) => l.status === 'anunciado'),
      recentTrades: recentTrades.slice(0, 40),
      rivals: this.rivalSummaries(),
    };
  }

  private rivalSummaries(): RivalSummary[] {
    return [
      {
        playerId: SUPPLIER.playerId,
        company: SUPPLIER.company,
        kind: 'institucional',
        reputation: 100,
        dailyOutput: 0,
        online: true,
      },
      {
        playerId: CONSUMER.playerId,
        company: CONSUMER.company,
        kind: 'institucional',
        reputation: 100,
        dailyOutput: 0,
        online: true,
      },
      ...RIVALS.map((rival) => ({
        playerId: rival.playerId,
        company: rival.company,
        kind: 'simulado' as const,
        reputation: rival.reputation,
        dailyOutput: rival.output,
        online: true,
      })),
    ];
  }

  private publishQuotes(symbols?: MarketSymbol[]): void {
    this.emit({
      type: 'quotes',
      symbols: this.symbolSnapshots(symbols),
      serverTime: Date.now(),
    });
  }

  private publishFills(trades: MarketTrade[]): void {
    const identity = this.identity;
    if (!identity) return;
    for (const trade of trades) {
      if (trade.buyerId === identity.playerId) {
        this.emit({ type: 'fill', trade, side: 'compra', orderId: trade.buyOrderId });
      } else if (trade.sellerId === identity.playerId) {
        this.emit({ type: 'fill', trade, side: 'venda', orderId: trade.sellOrderId });
      }
    }
  }

  // ---------------------------------------------------------------- Economia

  /** Compras empurram o preço para cima; vendas, para baixo. */
  private registerPressure(symbol: MarketSymbol, side: string, trades: MarketTrade[]): void {
    const volume = trades.reduce((sum, t) => sum + t.qty, 0);
    if (volume === 0) return;
    const current = this.pressure.get(symbol) ?? 0;
    const impact = Math.min(0.35, volume / 400) * (side === 'compra' ? 1 : -1);
    this.pressure.set(symbol, Math.max(-1, Math.min(1, current + impact)));
  }

  private decayPressure(): void {
    for (const [symbol, value] of this.pressure) {
      this.pressure.set(symbol, value * 0.88);
    }
  }

  /**
   * Repõe a liquidez do ciclo: limpa as ordens dos participantes automáticos
   * e recoloca cotações novas segundo a pressão acumulada.
   */
  private refresh(): void {
    if (!this.identity) return;
    this.decayPressure();

    const automated = new Set([SUPPLIER.playerId, CONSUMER.playerId, ...RIVALS.map((r) => r.playerId)]);
    const now = Date.now();
    // Uma recotacao automatica pode cruzar uma ordem que o jogador deixou no
    // livro. Sem coletar e publicar essas execucoes, a mercadoria sairia da
    // custodia sem que o cliente creditasse o pagamento.
    const trades: MarketTrade[] = [];
    const expired: MarketOrder[] = [];

    for (const [symbol, book] of this.books) {
      for (const order of [...book.bids, ...book.asks]) {
        if (automated.has(order.playerId)) cancelInBook(book, order.orderId);
      }

      const parsed = parseSymbol(symbol);
      const pressure = this.pressure.get(symbol) ?? 0;

      if (parsed.kind === 'item') {
        this.quoteSupplier(symbol, parsed.id, pressure, now, trades, expired);
      } else {
        this.quoteConsumer(symbol, parsed.id, pressure, now, trades, expired);
        this.quoteRivals(symbol, parsed.id, pressure, now, trades, expired);
      }
    }

    this.publishFills(trades);
    for (const order of expired) {
      if (order.playerId === this.identity.playerId) this.emit({ type: 'order', order });
    }
    this.publishQuotes();
  }

  /** Aplica uma cotacao automatica acumulando o que ela produziu. */
  private quote(
    book: OrderBook,
    input: PlaceOrderInput,
    now: number,
    trades: MarketTrade[],
    expired: MarketOrder[],
  ): void {
    const result = placeInBook(book, input, now);
    trades.push(...result.trades);
    expired.push(...result.expired);
  }

  /** Fornecedor institucional: oferta de insumo, sempre acima do custo tabelado. */
  private quoteSupplier(
    symbol: MarketSymbol,
    itemId: string,
    pressure: number,
    now: number,
    trades: MarketTrade[],
    expired: MarketOrder[],
  ): void {
    const model = itemModel(itemId);
    const price = model.unitCost * (1.06 + pressure * 0.45);
    const book = this.book(symbol);

    // Três degraus de profundidade: quanto mais fundo, mais caro.
    for (let level = 0; level < 3; level += 1) {
      this.quote(
        book,
        {
          symbol,
          side: 'venda',
          playerId: SUPPLIER.playerId,
          company: SUPPLIER.company,
          price: Math.round(price * (1 + level * 0.05) * 100) / 100,
          qty: 400,
          expiresAt: now + REFRESH_MS * 3,
        },
        now,
        trades,
        expired,
      );
    }

    // Compra de sobras a preço baixo: dá saída para quem quer liquidar estoque.
    this.quote(
      book,
      {
        symbol,
        side: 'compra',
        playerId: SUPPLIER.playerId,
        company: SUPPLIER.company,
        price: Math.round(model.unitCost * 0.62 * 100) / 100,
        qty: 300,
        expiresAt: now + REFRESH_MS * 3,
      },
      now,
      trades,
      expired,
    );
  }

  /** Consumidor institucional: demanda final por produto acabado. */
  private quoteConsumer(
    symbol: MarketSymbol,
    productId: string,
    pressure: number,
    now: number,
    trades: MarketTrade[],
    expired: MarketOrder[],
  ): void {
    const product = PRODUCTS.find((p) => p.id === productId);
    if (!product) return;
    const book = this.book(symbol);

    // Pressão negativa = despejo de produto; o consumidor abaixa o que paga.
    const price = product.referencePrice * (0.9 + pressure * 0.3);
    const dailyAppetite = Math.round(product.baseDemand * 1.4);

    for (let level = 0; level < 3; level += 1) {
      this.quote(
        book,
        {
          symbol,
          side: 'compra',
          playerId: CONSUMER.playerId,
          company: CONSUMER.company,
          price: Math.round(price * (1 - level * 0.06) * 100) / 100,
          qty: Math.max(10, Math.round(dailyAppetite / 3)),
          expiresAt: now + REFRESH_MS * 3,
        },
        now,
        trades,
        expired,
      );
    }
  }

  /** Fábricas rivais: ofertam produto acabado e disputam preço com o jogador. */
  private quoteRivals(
    symbol: MarketSymbol,
    productId: string,
    pressure: number,
    now: number,
    trades: MarketTrade[],
    expired: MarketOrder[],
  ): void {
    const product = PRODUCTS.find((p) => p.id === productId);
    if (!product) return;
    const book = this.book(symbol);

    for (const rival of RIVALS) {
      if (rival.productId !== productId) continue;
      const noise = 0.94 + Math.random() * 0.14;
      const price = product.referencePrice * rival.aggression * noise * (1 + pressure * 0.12);
      const qty = Math.max(5, Math.round((rival.output / 24) * (2 + Math.random() * 3)));

      this.quote(
        book,
        {
          symbol,
          side: 'venda',
          playerId: rival.playerId,
          company: rival.company,
          price: Math.round(price * 100) / 100,
          qty,
          expiresAt: now + REFRESH_MS * 3,
          meta: { quality: Math.round(58 + rival.reputation * 0.35) },
        },
        now,
        trades,
        expired,
      );
    }
  }

  /** Alguns rivais já chegam com maquinário usado à venda. */
  private seedListings(): void {
    const now = Date.now();
    const picks: AssetListing[] = [
      {
        listingId: 'lst_seed_1',
        kind: 'equipamento',
        modelId: EQUIPMENT_MODELS[1].modelId,
        sellerId: RIVALS[0].playerId,
        sellerCompany: RIVALS[0].company,
        price: Math.round(EQUIPMENT_MODELS[1].price * 0.58),
        condition: 61,
        hoursRun: 840,
        createdAt: now,
        status: 'anunciado',
      },
      {
        listingId: 'lst_seed_2',
        kind: 'equipamento',
        modelId: EQUIPMENT_MODELS[2].modelId,
        sellerId: RIVALS[3].playerId,
        sellerCompany: RIVALS[3].company,
        price: Math.round(EQUIPMENT_MODELS[2].price * 0.72),
        condition: 83,
        hoursRun: 310,
        createdAt: now,
        status: 'anunciado',
      },
      {
        listingId: 'lst_seed_3',
        kind: 'ferramenta',
        modelId: TOOL_MODELS[1].modelId,
        sellerId: RIVALS[1].playerId,
        sellerCompany: RIVALS[1].company,
        price: Math.round(TOOL_MODELS[1].price * 0.55),
        condition: 47,
        hoursRun: 0,
        createdAt: now,
        status: 'anunciado',
      },
    ];
    this.listings = [...picks, ...this.listings];
    this.emit({ type: 'listings', listings: this.listings });
  }
}
