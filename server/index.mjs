// Servidor de mercado do FactoryFactor.
//
// Autoridade sobre o LIVRO: casamento de ordens, prioridade preço-tempo,
// expiração e classificados acontecem aqui, e ninguém consegue forjar uma
// execução que o servidor não tenha registrado.
//
// LIMITE DE CONFIANÇA CONHECIDO
// A fábrica de cada jogador continua simulada no cliente: caixa, estoque e
// produção não são verificados aqui. Um cliente modificado pode, portanto,
// postar uma ordem sem lastro real. Fechar essa brecha significa mover o razão
// e o inventário para o servidor — o formato do protocolo já comporta isso, mas
// a mudança não está feita. Não rode isto como partida pública valendo alguma
// coisa antes de resolver esse ponto.
//
// Uso:  cd server && npm install && npm start
// Porta padrão 8787, sobrescrita por PORT.

import { WebSocketServer } from 'ws';

import {
  bestQuote,
  cancelOrder,
  createBook,
  depth,
  ordersOf,
  placeOrder,
  purgeExpired,
} from '../src/shared/orderBook.js';
import {
  CONSUMER,
  REFRESH_MS,
  SUPPLIER,
  TRADABLE_ITEMS,
  TRADABLE_PRODUCTS,
  allSymbols,
} from './economy.mjs';

const PORT = Number(process.env.PORT ?? 8787);
const PROTOCOL_VERSION = 1;
const MAX_ORDER_QTY = 100000;

/** @type {Map<string, ReturnType<typeof createBook>>} */
const books = new Map();
for (const symbol of allSymbols()) books.set(symbol, createBook());

/** @type {Map<string, { ws: import('ws').WebSocket, company: string, lastSeen: number }>} */
const players = new Map();
/** @type {Map<import('ws').WebSocket, string>} */
const socketToPlayer = new Map();

let listings = [];
/** Pressão de preço por símbolo, em [-1, 1]. */
const pressure = new Map();

// ------------------------------------------------------------------ Utilidades

const send = (ws, message) => {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
};

const broadcast = (message) => {
  const payload = JSON.stringify(message);
  for (const { ws } of players.values()) {
    if (ws.readyState === ws.OPEN) ws.send(payload);
  }
};

const sendToPlayer = (playerId, message) => {
  const entry = players.get(playerId);
  if (entry) send(entry.ws, message);
};

const ackOk = (ws, reqId, payload) => send(ws, { t: 'ack', reqId, ok: true, payload });
const ackFail = (ws, reqId, error) => send(ws, { t: 'ack', reqId, ok: false, error });

function symbolSnapshots(symbols) {
  return (symbols ?? [...books.keys()]).map((symbol) => {
    const book = books.get(symbol);
    return { symbol, quote: bestQuote(book), depth: depth(book) };
  });
}

function rivalSummaries() {
  return [
    { playerId: SUPPLIER.playerId, company: SUPPLIER.company, kind: 'institucional', reputation: 100, dailyOutput: 0, online: true },
    { playerId: CONSUMER.playerId, company: CONSUMER.company, kind: 'institucional', reputation: 100, dailyOutput: 0, online: true },
    ...[...players.entries()].map(([playerId, entry]) => ({
      playerId,
      company: entry.company,
      kind: 'jogador',
      reputation: 50,
      dailyOutput: 0,
      online: entry.ws.readyState === entry.ws.OPEN,
    })),
  ];
}

function snapshotFor(playerId) {
  const myOrders = [];
  const recentTrades = [];
  for (const book of books.values()) {
    myOrders.push(...ordersOf(book, playerId));
    recentTrades.push(...book.trades);
  }
  recentTrades.sort((a, b) => b.at - a.at);

  return {
    serverTime: Date.now(),
    symbols: symbolSnapshots(),
    myOrders,
    listings: listings.filter((l) => l.status === 'anunciado'),
    recentTrades: recentTrades.slice(0, 40),
    rivals: rivalSummaries(),
  };
}

/** Avisa as duas pontas de cada execução. */
function publishTrades(trades) {
  for (const trade of trades) {
    sendToPlayer(trade.buyerId, { t: 'fill', trade, side: 'compra', orderId: trade.buyOrderId });
    sendToPlayer(trade.sellerId, { t: 'fill', trade, side: 'venda', orderId: trade.sellOrderId });
  }
}

/** Ordens que expiraram devolvem o lastro no cliente que as postou. */
function publishExpired(expired) {
  for (const order of expired) {
    sendToPlayer(order.playerId, { t: 'order', order });
  }
}

function registerPressure(symbol, side, trades) {
  const volume = trades.reduce((sum, t) => sum + t.qty, 0);
  if (volume === 0) return;
  const current = pressure.get(symbol) ?? 0;
  const impact = Math.min(0.35, volume / 400) * (side === 'compra' ? 1 : -1);
  pressure.set(symbol, Math.max(-1, Math.min(1, current + impact)));
}

// ------------------------------------------------------------------ Institucionais

function refreshInstitutional() {
  const now = Date.now();
  // Uma recotacao institucional pode cruzar a ordem de um jogador. Sem coletar
  // e publicar essas execucoes, o cliente perderia a mercadoria em custodia sem
  // receber o pagamento correspondente.
  const trades = [];

  for (const [symbol, book] of books) {
    const expired = purgeExpired(book, now);
    publishExpired(expired.filter((o) => players.has(o.playerId)));

    // Retira as cotações antigas dos automáticos antes de recolocar.
    for (const order of [...book.bids, ...book.asks]) {
      if (order.playerId === SUPPLIER.playerId || order.playerId === CONSUMER.playerId) {
        cancelOrder(book, order.orderId);
      }
    }

    const p = (pressure.get(symbol) ?? 0) * 0.88;
    pressure.set(symbol, p);

    if (symbol.startsWith('item:')) {
      const itemId = symbol.slice(5);
      const model = TRADABLE_ITEMS.find((i) => i.itemId === itemId);
      if (!model) continue;
      const price = model.unitCost * (1.06 + p * 0.45);
      for (let level = 0; level < 3; level += 1) {
        trades.push(
          ...placeOrder(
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
          ).trades,
        );
      }
      trades.push(
        ...placeOrder(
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
        ).trades,
      );
    } else {
      const productId = symbol.slice(4);
      const model = TRADABLE_PRODUCTS.find((x) => x.id === productId);
      if (!model) continue;
      const price = model.referencePrice * (0.9 + p * 0.3);
      const appetite = Math.max(10, Math.round((model.baseDemand * 1.4) / 3));
      for (let level = 0; level < 3; level += 1) {
        trades.push(
          ...placeOrder(
            book,
            {
              symbol,
              side: 'compra',
              playerId: CONSUMER.playerId,
              company: CONSUMER.company,
              price: Math.round(price * (1 - level * 0.06) * 100) / 100,
              qty: appetite,
              expiresAt: now + REFRESH_MS * 3,
            },
            now,
          ).trades,
        );
      }
    }
  }

  publishTrades(trades);

  if (players.size > 0) {
    broadcast({ t: 'quotes', symbols: symbolSnapshots(), serverTime: now });
    broadcast({ t: 'rivals', rivals: rivalSummaries() });
  }
}

// ------------------------------------------------------------------ Handlers

function handleOrder(ws, playerId, company, message) {
  const book = books.get(message.symbol);
  if (!book) return ackFail(ws, message.reqId, `Instrumento desconhecido: ${message.symbol}`);

  const qty = Math.floor(Number(message.qty));
  const price = Number(message.price);
  if (!Number.isFinite(qty) || qty < 1 || qty > MAX_ORDER_QTY) {
    return ackFail(ws, message.reqId, 'Quantidade inválida.');
  }
  if (!Number.isFinite(price) || price <= 0) {
    return ackFail(ws, message.reqId, 'Preço inválido.');
  }

  const ttlMinutes = Math.min(240, Math.max(1, Number(message.ttlMinutes ?? 30)));
  const now = Date.now();

  const result = placeOrder(
    book,
    {
      orderId: message.orderId,
      symbol: message.symbol,
      side: message.side === 'compra' ? 'compra' : 'venda',
      playerId,
      company,
      price,
      qty,
      expiresAt: now + ttlMinutes * 60_000,
      meta: typeof message.quality === 'number' ? { quality: message.quality } : null,
    },
    now,
  );

  registerPressure(message.symbol, message.side, result.trades);
  publishExpired(result.expired.filter((o) => players.has(o.playerId)));
  publishTrades(result.trades);
  broadcast({ t: 'quotes', symbols: symbolSnapshots([message.symbol]), serverTime: now });

  return ackOk(ws, message.reqId, { order: result.order, trades: result.trades });
}

function handleCancel(ws, playerId, message) {
  for (const [symbol, book] of books) {
    const cancelled = cancelOrder(book, message.orderId, playerId);
    if (cancelled) {
      sendToPlayer(playerId, { t: 'order', order: cancelled });
      broadcast({ t: 'quotes', symbols: symbolSnapshots([symbol]), serverTime: Date.now() });
      return ackOk(ws, message.reqId, cancelled);
    }
  }
  return ackFail(ws, message.reqId, 'Ordem não encontrada ou de outro jogador.');
}

function handleList(ws, playerId, company, message) {
  const price = Number(message.price);
  if (!Number.isFinite(price) || price <= 0) {
    return ackFail(ws, message.reqId, 'Preço do anúncio inválido.');
  }
  const listing = {
    listingId: `lst_${Math.random().toString(36).slice(2, 10)}`,
    kind: message.kind === 'ferramenta' ? 'ferramenta' : 'equipamento',
    modelId: String(message.modelId),
    sellerId: playerId,
    sellerCompany: company,
    price: Math.round(price * 100) / 100,
    condition: Math.max(0, Math.min(100, Number(message.condition) || 0)),
    hoursRun: Math.max(0, Number(message.hoursRun) || 0),
    createdAt: Date.now(),
    status: 'anunciado',
  };
  listings = [listing, ...listings].slice(0, 300);
  broadcast({ t: 'listings', listings: listings.filter((l) => l.status === 'anunciado') });
  return ackOk(ws, message.reqId, listing);
}

function handleBuyListing(ws, playerId, message) {
  const listing = listings.find((l) => l.listingId === message.listingId);
  if (!listing) return ackFail(ws, message.reqId, 'Anúncio não encontrado.');
  if (listing.status !== 'anunciado') return ackFail(ws, message.reqId, 'Anúncio já encerrado.');
  if (listing.sellerId === playerId) {
    return ackFail(ws, message.reqId, 'Você não pode comprar o próprio anúncio.');
  }

  listing.status = 'vendido';
  listing.buyerId = playerId;
  broadcast({ t: 'listings', listings: listings.filter((l) => l.status === 'anunciado') });
  // Mensagem dedicada ao vendedor: e o unico gatilho que credita o valor da
  // venda no razao dele.
  sendToPlayer(listing.sellerId, { t: 'listingSold', listing });
  return ackOk(ws, message.reqId, listing);
}

function handleWithdraw(ws, playerId, message) {
  const listing = listings.find((l) => l.listingId === message.listingId);
  if (!listing || listing.sellerId !== playerId) {
    return ackFail(ws, message.reqId, 'Anúncio não encontrado.');
  }
  listing.status = 'retirado';
  broadcast({ t: 'listings', listings: listings.filter((l) => l.status === 'anunciado') });
  return ackOk(ws, message.reqId, listing);
}

// ------------------------------------------------------------------ Servidor

const wss = new WebSocketServer({ port: PORT });

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (!message || typeof message.t !== 'string') return;

    if (message.t === 'hello') {
      if (message.version !== PROTOCOL_VERSION) {
        send(ws, { t: 'ack', reqId: 'hello', ok: false, error: 'Versão de protocolo incompatível.' });
        ws.close();
        return;
      }
      const playerId = String(message.playerId ?? '').slice(0, 64);
      const company = String(message.company ?? '').slice(0, 40).trim() || 'Empresa sem nome';
      if (!playerId) {
        ws.close();
        return;
      }

      // Reconexão com o mesmo id substitui a sessão antiga.
      const previous = players.get(playerId);
      if (previous && previous.ws !== ws) previous.ws.close();

      players.set(playerId, { ws, company, lastSeen: Date.now() });
      socketToPlayer.set(ws, playerId);

      send(ws, { t: 'welcome', version: PROTOCOL_VERSION, playerId, snapshot: snapshotFor(playerId) });
      broadcast({ t: 'rivals', rivals: rivalSummaries() });
      console.log(`[mercado] ${company} (${playerId}) entrou. Online: ${players.size}`);
      return;
    }

    const playerId = socketToPlayer.get(ws);
    if (!playerId) return;
    const entry = players.get(playerId);
    if (!entry) return;
    entry.lastSeen = Date.now();
    const company = entry.company;

    switch (message.t) {
      case 'order':
        handleOrder(ws, playerId, company, message);
        return;
      case 'cancel':
        handleCancel(ws, playerId, message);
        return;
      case 'list':
        handleList(ws, playerId, company, message);
        return;
      case 'buyListing':
        handleBuyListing(ws, playerId, message);
        return;
      case 'withdrawListing':
        handleWithdraw(ws, playerId, message);
        return;
      case 'ping':
        ackOk(ws, message.reqId, { serverTime: Date.now() });
        return;
      default:
        return;
    }
  });

  ws.on('close', () => {
    const playerId = socketToPlayer.get(ws);
    socketToPlayer.delete(ws);
    if (!playerId) return;
    const entry = players.get(playerId);
    // Só remove se o socket ainda for o desta sessão (evita derrubar reconexão).
    if (entry && entry.ws === ws) {
      players.delete(playerId);
      console.log(`[mercado] ${entry.company} saiu. Online: ${players.size}`);
      broadcast({ t: 'rivals', rivals: rivalSummaries() });
    }
  });
});

setInterval(refreshInstitutional, REFRESH_MS);
refreshInstitutional();

console.log(`[mercado] Servidor FactoryFactor no ar em ws://localhost:${PORT}`);
console.log(`[mercado] ${books.size} instrumentos negociáveis.`);
