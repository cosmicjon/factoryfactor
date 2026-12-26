import {fits} from '../warehouse'
import {stored} from '../kanban'
import {counterStock,withdrawFinished} from '../finished-goods';
// Ações de mercado aplicadas ao estado do jogo.
//
// MODELO DE RESERVA — a assimetria é proposital:
//
//   VENDA  reserva MERCADORIA de verdade. As unidades saem do estoque no
//          instante em que a ordem é postada, senão daria para prometer o mesmo
//          lote ao mercado e a um contrato ao mesmo tempo.
//   COMPRA reserva CAIXA apenas como compromisso. O dinheiro só sai na
//          execução; até lá fica indisponível via `availableCash`, o que impede
//          gastar duas vezes sem inventar saída de caixa que não aconteceu.
//
// Execuções são idempotentes: `appliedTrades` guarda os ids já contabilizados,
// então reenvio na reconexão ou entrega duplicada não credita nada de novo.

import { ITEM_MODELS, PRODUCTS, itemModel } from '../content';
import { post, pushEvent, receiveStock } from '../engine';
import { dayOf, availableCash } from '../selectors';
import type { GameState, EscrowEntry } from '../types';
import { parseSymbol, type MarketSymbol } from './types';
import type {
  AssetListing,
  MarketSnapshot,
  OrderSide,
  PlayerIdentity,
  RivalSummary,
  SymbolSnapshot,
} from './types';
import type { MarketOrder, MarketTrade } from '../../shared/orderBook';

export type MarketAction =
  | { type: 'MP_ENABLE'; identity: PlayerIdentity; mode: 'local' | 'remoto' }
  | { type: 'MP_STATUS'; status: GameState['multiplayer']['status']; detail?: string }
  | { type: 'MP_SNAPSHOT'; snapshot: MarketSnapshot }
  | { type: 'MP_QUOTES'; symbols: SymbolSnapshot[]; serverTime: number }
  | { type: 'MP_ORDER'; order: MarketOrder }
  | { type: 'MP_LISTINGS'; listings: AssetListing[] }
  | { type: 'MP_RIVALS'; rivals: RivalSummary[] }
  | { type: 'MP_FILL'; trade: MarketTrade; side: OrderSide; orderId: string }
  | {
      type: 'MP_RESERVE';
      orderId: string;
      symbol: MarketSymbol;
      side: OrderSide;
      price: number;
      qty: number;
    }
  | { type: 'MP_RELEASE'; orderId: string }
  | { type: 'MP_ASSET_LISTED'; listing: AssetListing; localRef: string }
  | { type: 'MP_ASSET_RETURNED'; listing: AssetListing }
  | { type: 'MP_LISTING_BOUGHT'; listing: AssetListing }
  | { type: 'MP_LISTING_SOLD'; listing: AssetListing }
  | { type: 'SET_AUTO_SELL'; patch: Partial<GameState['autoSell']> };

// ---------------------------------------------------------------- Auxiliares

/** Caixa livre: o total menos o que está comprometido em ordens de compra. */
export { availableCash };
function validOrder(state:GameState,symbol:string,qty:number,price:number){
  if(!Number.isFinite(qty*price)||qty<=0||price<=0)return false;
  const {kind,id}=parseSymbol(symbol);
  return symbol===kind+':'+id && (kind==='bem'
    ? Number.isSafeInteger(qty)&&state.products.some(p=>p.id===id)
    : ITEM_MODELS.some(i=>i.itemId===id));
}

export function symbolLabel(symbol: MarketSymbol): string {
  const { kind, id } = parseSymbol(symbol);
  if (kind === 'bem') {
    const product = PRODUCTS.find((p) => p.id === id);
    return product ? `${product.sku} — ${product.name}` : id;
  }
  return itemModel(id).name;
}

export function symbolUnit(symbol: MarketSymbol): string {
  const { kind, id } = parseSymbol(symbol);
  return kind === 'bem' ? 'un.' : itemModel(id).unit;
}

const entryFor = (state: GameState, orderId: string): EscrowEntry | undefined =>
  state.escrow.entries.find((e) => e.orderId === orderId);

/**
 * Verifica se há lastro para uma ordem. Devolve a mensagem do impedimento ou
 * null quando está tudo certo. Usada pela camada de rede para abortar antes de
 * chamar o servidor e pela interface para desabilitar o botão.
 */
export function canReserve(
  state: GameState,
  side: OrderSide,
  symbol: MarketSymbol,
  price: number,
  qty: number,
): string | null {
  if (qty <= 0) return 'Quantidade precisa ser maior que zero.';
  if (price <= 0) return 'Preço precisa ser maior que zero.';
  if (!validOrder(state,symbol,qty,price)) return 'Confira o produto, o preço e a quantidade. Peças exigem unidades inteiras.';
  if (side === 'venda') {
    const available = sellableQty(state, symbol);
    if (available < qty)
      return `Você tem ${available.toFixed(0)} ${symbolUnit(symbol)} disponíveis.`;
    return null;
  }
  if(!fits(state,symbol,qty))return symbol.startsWith('bem:')?'Porta-pallets sem espaço':'Almoxarifado sem espaço'
  const free = availableCash(state);
  if (free < price * qty)
    return `Caixa livre de ${free.toFixed(2)} não cobre ${(price * qty).toFixed(2)}.`;
  return null;
}

/** Quanto o jogador tem disponível para vender de um símbolo. */
export function sellableQty(state: GameState, symbol: MarketSymbol): number {
  const { kind, id } = parseSymbol(symbol);
  if (kind === 'bem') return counterStock(state,id);
  return Math.max(0,(state.stock.find((s) => s.itemId === id)?.qty ?? 0)-stored(state,id));
}

/** Devolve ao estoque o que sobrou de uma ordem de venda encerrada. */
function returnEscrow(state: GameState, entry: EscrowEntry): void {
  if (entry.side !== 'venda' || entry.qty <= 0) return;
  const { kind, id } = parseSymbol(entry.symbol);
  if (kind === 'bem') {
    state.finishedGoods[id] = (state.finishedGoods[id] ?? 0) + entry.qty;
    if (entry.quality !== null) {
      const before = Object.values(state.finishedGoods).reduce((s, q) => s + q, 0) - entry.qty;
      const total = before + entry.qty;
      state.finishedQuality =
        total > 0
          ? (before * state.finishedQuality + entry.qty * entry.quality) / total
          : entry.quality;
    }
  } else {
    receiveStock(state, id, entry.qty, itemModel(id).unitCost);
  }
}

function dropEntry(state: GameState, orderId: string): void {
  state.escrow.entries = state.escrow.entries.filter((e) => e.orderId !== orderId);
}

// ---------------------------------------------------------------- Handlers

export function applyMarketAction(state: GameState, action: MarketAction): boolean {
  switch (action.type) {
    case 'MP_ENABLE':
      state.multiplayer.enabled = true;
      state.multiplayer.identity = action.identity;
      state.multiplayer.mode = action.mode;
      if (!state.unlocked.includes('mercado')) state.unlocked.push('mercado');
      pushEvent(
        state,
        `${action.identity.company} entrou no mercado aberto (${action.mode === 'local' ? 'partida local' : 'servidor'}).`,
        'sucesso',
      );
      return true;

    case 'MP_STATUS':
      state.multiplayer.status = action.status;
      state.multiplayer.detail = action.detail ?? null;
      if (action.status === 'erro' && action.detail) {
        pushEvent(state, `Mercado: ${action.detail}`, 'erro');
      }
      return true;

    case 'MP_SNAPSHOT': {
      const snapshot = action.snapshot;
      state.market.quotes = Object.fromEntries(snapshot.symbols.map((s) => [s.symbol, s]));
      state.market.myOrders = snapshot.myOrders;
      state.market.listings = snapshot.listings;
      state.market.trades = snapshot.recentTrades;
      state.market.rivals = snapshot.rivals;
      state.market.serverTime = snapshot.serverTime;

      // Ordens que sumiram do servidor liberam a reserva presa no cliente.
      const alive = new Set(snapshot.myOrders.map((o) => o.orderId));
      for (const entry of [...state.escrow.entries]) {
        if (!alive.has(entry.orderId)) {
          returnEscrow(state, entry);
          dropEntry(state, entry.orderId);
        }
      }
      return true;
    }

    case 'MP_QUOTES':
      for (const snapshot of action.symbols) {
        state.market.quotes[snapshot.symbol] = snapshot;
      }
      state.market.serverTime = action.serverTime;
      return true;

    case 'MP_ORDER': {
      const order = action.order;
      const mine = state.multiplayer.identity?.playerId === order.playerId;
      if (!mine) return false;

      state.market.myOrders = [
        order,
        ...state.market.myOrders.filter((o) => o.orderId !== order.orderId),
      ];

      const closed =
        order.status === 'cancelada' || order.status === 'expirada' || order.status === 'executada';
      if (closed) {
        const entry = entryFor(state, order.orderId);
        if (entry) {
          returnEscrow(state, entry);
          dropEntry(state, order.orderId);
        }
        state.market.myOrders = state.market.myOrders.filter(
          (o) => o.orderId !== order.orderId || order.status === 'executada',
        );
        if (order.status === 'expirada') {
          pushEvent(
            state,
            `Ordem de ${order.side} de ${symbolLabel(order.symbol)} expirou sem execução total.`,
            'alerta',
          );
        }
      }
      return true;
    }

    case 'MP_LISTINGS':
      state.market.listings = action.listings.filter((l) => l.status === 'anunciado');
      return true;

    case 'MP_RIVALS':
      state.market.rivals = action.rivals;
      return true;

    // ------------------------------------------------------------ Reserva
    case 'MP_RESERVE': {
      const { orderId, symbol, side, price, qty } = action;
      if (!validOrder(state,symbol,qty,price)||entryFor(state,orderId)) return false;

      if (side === 'venda') {
        const available = sellableQty(state, symbol);
        if (available < qty) {
          pushEvent(
            state,
            `Estoque insuficiente para vender ${qty} ${symbolUnit(symbol)} de ${symbolLabel(symbol)}: você tem ${available.toFixed(0)}.`,
            'erro',
          );
          return false;
        }
        const { kind, id } = parseSymbol(symbol);
        let quality: number | null = null;
        if (kind === 'bem') {
          quality = state.finishedQuality;
          if(!withdrawFinished(state,id,qty,'balcao').length)return false;
        } else {
          const line = state.stock.find((s) => s.itemId === id);
          if (line) line.qty = Math.max(0, line.qty - qty);
        }
        state.escrow.entries.push({
          orderId,
          symbol,
          side,
          limitPrice: price,
          cash: 0,
          qty,
          quality,
        });
      } else {
        if(!fits(state,symbol,qty))return false
        const commitment = price * qty;
        if (availableCash(state) < commitment) {
          pushEvent(
            state,
            `Caixa livre insuficiente para a ordem: precisa de ${commitment.toFixed(2)} e há ${availableCash(state).toFixed(2)}.`,
            'erro',
          );
          return false;
        }
        state.escrow.entries.push({
          orderId,
          symbol,
          side,
          limitPrice: price,
          cash: commitment,
          qty,
          quality: null,
        });
      }
      return true;
    }

    case 'MP_RELEASE': {
      const entry = entryFor(state, action.orderId);
      if (!entry) return false;
      returnEscrow(state, entry);
      dropEntry(state, action.orderId);
      return true;
    }

    // ------------------------------------------------------------ Execução
    case 'MP_FILL': {
      const { trade, side, orderId } = action;
      if (!validOrder(state,trade.symbol,trade.qty,trade.price)||state.market.appliedTrades.includes(trade.tradeId)) return false;
      state.market.appliedTrades = [trade.tradeId, ...state.market.appliedTrades].slice(0, 300);
      state.market.trades = [trade, ...state.market.trades].slice(0, 60);

      const entry = entryFor(state, orderId);
      const { kind, id } = parseSymbol(trade.symbol);
      const value = trade.price * trade.qty;

      if (side === 'venda') {
        if (entry) entry.qty = Math.max(0, entry.qty - trade.qty);
        post(
          state,
          'venda',
          `Mercado: ${trade.qty} ${symbolUnit(trade.symbol)} de ${symbolLabel(trade.symbol)} para ${trade.buyerCompany}`,
          value,
        );
        state.today.sold += trade.qty;
        pushEvent(
          state,
          `Venda executada: ${trade.qty} ${symbolUnit(trade.symbol)} a ${trade.price.toFixed(2)} para ${trade.buyerCompany}.`,
          'sucesso',
        );
      } else {
        // Libera o compromisso pelo preço LIMITE: executar mais barato que o
        // limite devolve a diferença ao caixa livre automaticamente.
        if (entry) {
          entry.cash = Math.max(0, entry.cash - entry.limitPrice * trade.qty);
          entry.qty = Math.max(0, entry.qty - trade.qty);
        }
        post(
          state,
          kind === 'item' ? 'insumo' : 'outros',
          `Mercado: ${trade.qty} ${symbolUnit(trade.symbol)} de ${symbolLabel(trade.symbol)} de ${trade.sellerCompany}`,
          -value,
        );
        // A carga não teleporta: entra pela logística como qualquer recebimento.
        const transit = kind === 'item' ? Math.max(4, Math.round((itemModel(id).leadTimeDays * 24) / 2)) : 8;
        state.shipments.push({
          id: `shp-mp-${trade.tradeId}`,
          kind: 'recebimento',
          description: `${trade.qty} ${symbolUnit(trade.symbol)} de ${symbolLabel(trade.symbol)} (${trade.sellerCompany})`,
          itemId: kind === 'item' ? id : `bem:${id}`,
          qty: trade.qty,
          arrivesAtHour: state.hour + transit,
          departedAtHour: state.hour,
          contractId: null,
          vehicleId: null,
          value,
          status: 'em_transito',
          quality: typeof trade.meta?.quality === 'number' && Number.isFinite(trade.meta.quality) ? Math.max(0,Math.min(100,trade.meta.quality)) : undefined,
        });
        pushEvent(
          state,
          `Compra executada: ${trade.qty} ${symbolUnit(trade.symbol)} a ${trade.price.toFixed(2)} de ${trade.sellerCompany}. Chega em ${transit}h.`,
          'sucesso',
        );
      }

      if (entry && entry.qty <= 0) dropEntry(state, orderId);
      return true;
    }

    // ------------------------------------------------------------ Classificados
    case 'MP_ASSET_LISTED': {
      const { listing, localRef } = action;
      if (listing.kind === 'equipamento') {
        const machine = state.equipment.find((e) => e.id === localRef);
        if (!machine) return false;
        if (machine.status === 'operando') {
          pushEvent(state, 'Pare o equipamento antes de anunciá-lo.', 'erro');
          return false;
        }
        // Devolve operadores e ferramentas ao pátio antes de despachar a máquina.
        for (const employeeId of machine.operators) {
          const employee = state.employees.find((e) => e.id === employeeId);
          if (employee) employee.station = null;
        }
        for (const toolId of machine.tools) {
          const tool = state.tools.find((t) => t.id === toolId);
          if (tool) tool.installedOn = null;
        }
        state.equipment = state.equipment.filter((e) => e.id !== localRef);
      } else {
        const tool = state.tools.find((t) => t.id === localRef);
        if (!tool) return false;
        if (tool.installedOn) {
          const host = state.equipment.find((e) => e.id === tool.installedOn);
          if (host) host.tools = host.tools.filter((id) => id !== tool.id);
        }
        state.tools = state.tools.filter((t) => t.id !== localRef);
      }
      state.market.listings = [listing, ...state.market.listings];
      pushEvent(state, `Anúncio publicado por ${listing.price.toFixed(2)}.`, 'sucesso');
      return true;
    }

    case 'MP_ASSET_RETURNED': {
      const { listing } = action;
      state.market.listings = state.market.listings.filter((l) => l.listingId !== listing.listingId);
      if (listing.kind === 'equipamento') {
        state.equipment.push({
          id: `eq-${listing.listingId}`,
          modelId: listing.modelId,
          integrity: listing.condition,
          status: 'parado',
          operators: [],
          tools: [],
          hoursRun: listing.hoursRun,
          maintenanceUntil: null,
          speed: 1,
          nightShift: false,
          resumeAfterMaintenance: false,
        });
      } else {
        state.tools.push({
          id: `tool-${listing.listingId}`,
          modelId: listing.modelId,
          durability: listing.condition,
          installedOn: null,
        });
      }
      pushEvent(state, 'Anúncio retirado; o ativo voltou ao pátio.', 'info');
      return true;
    }

    case 'MP_LISTING_BOUGHT': {
      const { listing } = action;
      if (availableCash(state) < listing.price) {
        pushEvent(
          state,
          `Caixa livre insuficiente: o anúncio custa ${listing.price.toFixed(2)}.`,
          'erro',
        );
        return false;
      }
      post(
        state,
        'investimento',
        `Compra de ${listing.kind} usado de ${listing.sellerCompany}`,
        -listing.price,
      );
      if (listing.kind === 'equipamento') {
        state.equipment.push({
          id: `eq-${listing.listingId}`,
          modelId: listing.modelId,
          integrity: listing.condition,
          status: 'parado',
          operators: [],
          tools: [],
          hoursRun: listing.hoursRun,
          maintenanceUntil: null,
          speed: 1,
          nightShift: false,
          resumeAfterMaintenance: false,
        });
      } else {
        state.tools.push({
          id: `tool-${listing.listingId}`,
          modelId: listing.modelId,
          durability: listing.condition,
          installedOn: null,
        });
      }
      state.market.listings = state.market.listings.filter((l) => l.listingId !== listing.listingId);
      pushEvent(
        state,
        `Ativo usado adquirido de ${listing.sellerCompany} por ${listing.price.toFixed(2)} (condição ${listing.condition.toFixed(0)}%). Dia ${dayOf(state.hour)}.`,
        'sucesso',
      );
      return true;
    }

    case 'MP_LISTING_SOLD': {
      const { listing } = action;
      // O ativo ja saiu do patio quando o anuncio foi publicado; aqui entra
      // apenas o dinheiro da venda.
      post(
        state,
        'investimento',
        `Venda de ${listing.kind} usado no mercado`,
        listing.price,
      );
      state.market.listings = state.market.listings.filter(
        (l) => l.listingId !== listing.listingId,
      );
      pushEvent(
        state,
        `Seu anuncio foi comprado por ${listing.price.toFixed(2)}.`,
        'sucesso',
      );
      return true;
    }

    case 'SET_AUTO_SELL':
      state.autoSell = { ...state.autoSell, ...action.patch };
      return true;

    default:
      return false;
  }
}
