// Livro de ofertas com prioridade preço-tempo.
//
// Este arquivo é JavaScript puro de propósito: o cliente (Vite) e o servidor
// autoritativo (Node) importam exatamente o mesmo módulo, de modo que a
// simulação local e a partida online casam ordens pela mesma regra. Os tipos
// vivem em `orderBook.d.ts`, ao lado.
//
// Regras:
//  - Compra casa com venda quando preçoCompra >= preçoVenda.
//  - A execução sai pelo preço da ordem que já estava no livro (resting order),
//    premiando quem forneceu liquidez.
//  - Empate de preço se resolve pela ordem mais antiga.
//  - Ordens expiradas são purgadas antes de qualquer operação.

/** @returns {import('./orderBook.js').OrderBook} */
export function createBook() {
  return { bids: [], asks: [], lastPrice: null, trades: [] };
}

let sequence = 0;
function nextId(prefix) {
  sequence += 1;
  return `${prefix}_${sequence.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Remove ordens vencidas. Devolve as que foram retiradas. */
export function purgeExpired(book, now) {
  const expired = [];
  const keep = (list) =>
    list.filter((order) => {
      if (order.expiresAt && order.expiresAt <= now) {
        order.status = 'expirada';
        expired.push(order);
        return false;
      }
      return true;
    });
  book.bids = keep(book.bids);
  book.asks = keep(book.asks);
  return expired;
}

/** Quantidade ainda aberta de uma ordem. */
export function remaining(order) {
  return Math.max(0, order.qty - order.filled);
}

function insertSorted(list, order, descending) {
  // Melhor preço primeiro; entre iguais, o mais antigo na frente.
  const index = list.findIndex((other) =>
    descending
      ? other.price < order.price ||
        (other.price === order.price && other.createdAt > order.createdAt)
      : other.price > order.price ||
        (other.price === order.price && other.createdAt > order.createdAt),
  );
  if (index === -1) list.push(order);
  else list.splice(index, 0, order);
}

/**
 * Insere uma ordem, casando o que for possível na entrada.
 * @returns {{ order: import('./orderBook.js').MarketOrder, trades: import('./orderBook.js').MarketTrade[], expired: import('./orderBook.js').MarketOrder[] }}
 */
export function placeOrder(book, input, now) {
  const expired = purgeExpired(book, now);

  /** @type {import('./orderBook.js').MarketOrder} */
  const order = {
    orderId: input.orderId || nextId('ord'),
    symbol: input.symbol,
    side: input.side,
    playerId: input.playerId,
    company: input.company,
    price: Math.max(0.01, Math.round(input.price * 100) / 100),
    qty: Math.max(1, Math.floor(input.qty)),
    filled: 0,
    createdAt: now,
    expiresAt: input.expiresAt ?? null,
    status: 'aberta',
    // Atributos livres (ex.: qualidade do lote ofertado).
    meta: input.meta ?? null,
  };

  const opposite = order.side === 'compra' ? book.asks : book.bids;
  const trades = [];

  while (remaining(order) > 0 && opposite.length > 0) {
    const best = opposite[0];
    // Nunca casa com a própria contraparte: evita lavagem de preço.
    if (best.playerId === order.playerId) break;

    const crosses =
      order.side === 'compra' ? best.price <= order.price : best.price >= order.price;
    if (!crosses) break;

    const qty = Math.min(remaining(order), remaining(best));
    if (qty <= 0) {
      opposite.shift();
      continue;
    }

    const price = best.price; // preço de quem já estava no livro
    order.filled += qty;
    best.filled += qty;

    const buyer = order.side === 'compra' ? order : best;
    const seller = order.side === 'compra' ? best : order;

    /** @type {import('./orderBook.js').MarketTrade} */
    const trade = {
      tradeId: nextId('trd'),
      symbol: order.symbol,
      price,
      qty,
      buyerId: buyer.playerId,
      buyerCompany: buyer.company,
      sellerId: seller.playerId,
      sellerCompany: seller.company,
      buyOrderId: buyer.orderId,
      sellOrderId: seller.orderId,
      at: now,
      // A qualidade viaja com o lote vendido, não com a intenção de compra.
      meta: seller.meta ?? null,
    };
    trades.push(trade);
    book.lastPrice = price;

    if (remaining(best) === 0) {
      best.status = 'executada';
      opposite.shift();
    } else {
      best.status = 'parcial';
    }
  }

  if (remaining(order) === 0) {
    order.status = 'executada';
  } else {
    order.status = order.filled > 0 ? 'parcial' : 'aberta';
    insertSorted(order.side === 'compra' ? book.bids : book.asks, order, order.side === 'compra');
  }

  book.trades = [...trades, ...book.trades].slice(0, 120);
  return { order, trades, expired };
}

/** Cancela uma ordem do jogador informado. Devolve a ordem ou null. */
export function cancelOrder(book, orderId, playerId) {
  for (const list of [book.bids, book.asks]) {
    const index = list.findIndex((o) => o.orderId === orderId);
    if (index === -1) continue;
    if (playerId && list[index].playerId !== playerId) return null;
    const [order] = list.splice(index, 1);
    order.status = 'cancelada';
    return order;
  }
  return null;
}

/** Melhor compra, melhor venda e o spread entre elas. */
export function bestQuote(book) {
  const bid = book.bids.length > 0 ? book.bids[0].price : null;
  const ask = book.asks.length > 0 ? book.asks[0].price : null;
  return {
    bid,
    ask,
    spread: bid !== null && ask !== null ? Math.round((ask - bid) * 100) / 100 : null,
    lastPrice: book.lastPrice,
    bidDepth: book.bids.reduce((sum, o) => sum + remaining(o), 0),
    askDepth: book.asks.reduce((sum, o) => sum + remaining(o), 0),
  };
}

/** Profundidade agregada por nível de preço, para a tela de mercado. */
export function depth(book, levels = 6) {
  const aggregate = (list) => {
    const map = new Map();
    for (const order of list) {
      const open = remaining(order);
      if (open <= 0) continue;
      map.set(order.price, (map.get(order.price) ?? 0) + open);
    }
    return [...map.entries()].map(([price, qty]) => ({ price, qty }));
  };
  return {
    bids: aggregate(book.bids).sort((a, b) => b.price - a.price).slice(0, levels),
    asks: aggregate(book.asks).sort((a, b) => a.price - b.price).slice(0, levels),
  };
}

/** Todas as ordens abertas de um jogador. */
export function ordersOf(book, playerId) {
  return [...book.bids, ...book.asks].filter((o) => o.playerId === playerId);
}
