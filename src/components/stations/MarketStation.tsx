import { ItemIcon } from '../ui/ItemIcon';
import { useMemo, useState } from 'react';

import { ITEM_MODELS, PRODUCTS, equipmentModel, toolModel } from '../../game/content';
import { useGame as useBaseGame } from '../../game/context';
import { createContext, useContext } from 'react';
import type { MarketService } from '../../game/market/MarketService';

type MarketControls = Pick<MarketService,'placeOrder'|'listAsset'|'cancelOrder'|'withdrawListing'|'buyListing'> & {
  enter(company:string,mode:MarketService['mode']):Promise<void>;
  leave():void;
};
export const MarketControlsContext=createContext<MarketControls|null>(null);
function useGame(){
  const game=useBaseGame();
  const market=useContext(MarketControlsContext);
  if(!market)throw new Error('Conexão de mercado ausente');
  return {...game,market};
}
import {
  availableCash,
  canReserve,
  sellableQty,
  symbolLabel,
  symbolUnit,
} from '../../game/market/marketReducer';
import { parseSymbol, symbolFor, type MarketSymbol } from '../../game/market/types';
import { formatInt, formatMoney } from '../../game/selectors';
import { Badge, Button, Card, Empty, NumberField, PageTitle, Row, Slider, Stat } from '../ui/kit';

const ALL_SYMBOLS: MarketSymbol[] = [
  ...PRODUCTS.map((p) => symbolFor('bem', p.id)),
  ...ITEM_MODELS.map((i) => symbolFor('item', i.itemId)),
];

// ---------------------------------------------------------------- Registro

function Registration() {
  const { state, market } = useGame();
  const [company, setCompany] = useState('');
  const [mode, setMode] = useState<'local' | 'remoto'>('local');
  const [busy, setBusy] = useState(false);

  return (
    <div>
      <PageTitle
        title="🏪 Mercado Aberto"
        subtitle="Terminado o tutorial, não existe mais demanda automática. Quem compra o que você produz são os outros jogadores."
      />

      <Card className="mb-5" title="Como a economia funciona a partir daqui">
        <div className="space-y-2 text-sm leading-relaxed text-slate-300">
          <p>
            <strong className="text-slate-100">Produtos e insumos</strong> são negociados em livro de
            ofertas com prioridade preço-tempo. Você posta uma ordem; ela casa com a de outro jogador
            quando os preços se cruzam, e a execução sai pelo preço de quem chegou primeiro.
          </p>
          <p>
            <strong className="text-slate-100">Maquinário e ferramentas usados</strong> vão para
            classificados, porque cada peça carrega sua própria integridade e horas de uso — não são
            intercambiáveis.
          </p>
          <p>
            <strong className="text-slate-100">Duas contrapartes institucionais</strong> sustentam o
            piso de liquidez: o Fornecedor Industrial vende matéria-prima e o Mercado Consumidor
            compra produto acabado. Ambos trabalham a preços piores que os praticados entre
            jogadores, e reagem à pressão agregada — comprar muito encarece, despejar derruba.
            Negociar com gente de verdade compensa sempre.
          </p>
        </div>
      </Card>

      <Card title="Registre sua empresa" hint="O nome aparece para os outros jogadores em cada ordem e anúncio.">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="text-xs text-slate-400">Razão social</span>
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Ex.: Ferragens Aurora Ltda."
              maxLength={40}
              className="mt-1 w-full rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
            />
          </label>

          <div>
            <span className="text-xs text-slate-400">Onde jogar</span>
            <div className="mt-1 grid gap-2">
              <button
                type="button"
                onClick={() => setMode('local')}
                className={`rounded-lg border p-2.5 text-left text-sm transition ${
                  mode === 'local'
                    ? 'border-sky-500 bg-sky-950/40'
                    : 'border-slate-700 bg-slate-900/50 hover:border-slate-600'
                }`}
              >
                <span className="font-medium text-slate-100">Partida local</span>
                <span className="mt-0.5 block text-xs text-slate-400">
                  Mercado no seu navegador, com fábricas rivais simuladas. Não precisa de servidor.
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMode('remoto')}
                className={`rounded-lg border p-2.5 text-left text-sm transition ${
                  mode === 'remoto'
                    ? 'border-sky-500 bg-sky-950/40'
                    : 'border-slate-700 bg-slate-900/50 hover:border-slate-600'
                }`}
              >
                <span className="font-medium text-slate-100">Servidor compartilhado</span>
                <span className="mt-0.5 block text-xs text-slate-400">
                  Jogadores reais no mesmo livro. Exige o servidor de mercado no ar.
                </span>
              </button>
            </div>
          </div>
        </div>

        {state.multiplayer.detail && (
          <p className="mt-3 rounded-md bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
            {state.multiplayer.detail}
          </p>
        )}

        <div className="mt-4 flex justify-end">
          <Button
            disabled={company.trim().length < 3 || busy}
            onClick={() => {
              setBusy(true);
              void market.enter(company, mode).finally(() => setBusy(false));
            }}
          >
            {busy ? 'Conectando…' : 'Entrar no mercado'}
          </Button>
        </div>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Livro

function OrderBookView({ symbol }: { symbol: MarketSymbol }) {
  const { state } = useGame();
  const snapshot = state.market.quotes[symbol];
  const quote = snapshot?.quote;
  const depth = snapshot?.depth;
  const maxQty = Math.max(
    1,
    ...(depth?.bids.map((l) => l.qty) ?? [1]),
    ...(depth?.asks.map((l) => l.qty) ?? [1]),
  );

  if (!depth) return <Empty>Aguardando cotações do mercado…</Empty>;

  const Side = ({ levels, tone }: { levels: { price: number; qty: number }[]; tone: 'bid' | 'ask' }) => (
    <div>
      <p
        className={`mb-1 text-[11px] font-semibold uppercase tracking-wide ${
          tone === 'bid' ? 'text-emerald-400' : 'text-rose-400'
        }`}
      >
        {tone === 'bid' ? 'Compra' : 'Venda'}
      </p>
      {levels.length === 0 ? (
        <p className="text-xs text-slate-500">Sem ofertas.</p>
      ) : (
        levels.map((level) => (
          <div key={level.price} className="relative mb-0.5 overflow-hidden rounded">
            <div
              className={`absolute inset-y-0 ${tone === 'bid' ? 'left-0 bg-emerald-900/40' : 'right-0 bg-rose-900/40'}`}
              style={{ width: `${(level.qty / maxQty) * 100}%` }}
            />
            <div className="relative flex justify-between px-2 py-1 text-xs tabular-nums">
              <span className={tone === 'bid' ? 'text-emerald-300' : 'text-rose-300'}>
                {formatMoney(level.price)}
              </span>
              <span className="text-slate-300">{formatInt(level.qty)}</span>
            </div>
          </div>
        ))
      )}
    </div>
  );

  return (
    <div>
      <div className="mb-3 grid gap-3 sm:grid-cols-4">
        <Stat label="Melhor compra" value={quote?.bid ? formatMoney(quote.bid) : '—'} tone="good" />
        <Stat label="Melhor venda" value={quote?.ask ? formatMoney(quote.ask) : '—'} tone="bad" />
        <Stat label="Spread" value={quote?.spread !== null && quote?.spread !== undefined ? formatMoney(quote.spread) : '—'} />
        <Stat label="Último negócio" value={quote?.lastPrice ? formatMoney(quote.lastPrice) : '—'} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Side levels={depth.bids} tone="bid" />
        <Side levels={depth.asks} tone="ask" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Boleta

function OrderTicket({ symbol }: { symbol: MarketSymbol }) {
  const { state, market } = useGame();
  const [side, setSide] = useState<'compra' | 'venda'>('venda');
  const [price, setPrice] = useState(0);
  const [qty, setQty] = useState(10);
  const [busy, setBusy] = useState(false);

  const quote = state.market.quotes[symbol]?.quote;
  const suggestion = side === 'venda' ? quote?.bid ?? quote?.lastPrice : quote?.ask ?? quote?.lastPrice;
  const effectivePrice = price > 0 ? price : suggestion ?? 0;
  const holding = sellableQty(state, symbol);
  const blocked = canReserve(state, side, symbol, effectivePrice, qty);
  const total = effectivePrice * qty;

  return (
    <div>
      <div className="mb-3 flex gap-2">
        <Button variant={side === 'compra' ? 'primary' : 'ghost'} onClick={() => setSide('compra')}>
          Comprar
        </Button>
        <Button variant={side === 'venda' ? 'success' : 'ghost'} onClick={() => setSide('venda')}>
          Vender
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <NumberField
          label={`Preço limite${suggestion ? ` (mercado: ${formatMoney(suggestion)})` : ''}`}
          value={price}
          min={0}
          step={0.5}
          suffix="R$"
          onChange={setPrice}
        />
        <NumberField
          label={`Quantidade (disponível: ${formatInt(holding)} ${symbolUnit(symbol)})`}
          value={qty}
          min={1}
          step={5}
          suffix={symbolUnit(symbol)}
          onChange={setQty}
        />
      </div>

      <div className="mt-3 rounded-lg bg-slate-900/60 p-3">
        <Row label="Preço aplicado" value={formatMoney(effectivePrice)} />
        <Row label="Valor total" value={formatMoney(total)} />
        <Row
          label={side === 'compra' ? 'Caixa livre após reserva' : 'Estoque após reserva'}
          value={
            side === 'compra'
              ? formatMoney(availableCash(state) - total)
              : `${formatInt(holding - qty)} ${symbolUnit(symbol)}`
          }
        />
      </div>

      {blocked && <p className="mt-2 text-xs text-rose-400">{blocked}</p>}
      {price === 0 && suggestion && (
        <p className="mt-2 text-xs text-slate-500">
          Preço em zero usa a melhor cotação do livro. Defina um limite para não aceitar qualquer preço.
        </p>
      )}

      <div className="mt-3 flex justify-end">
        <Button
          variant={side === 'venda' ? 'success' : 'primary'}
          disabled={Boolean(blocked) || busy || effectivePrice <= 0}
          onClick={() => {
            setBusy(true);
            void market
              .placeOrder({
                symbol,
                side,
                price: effectivePrice,
                qty,
                quality: parseSymbol(symbol).kind === 'bem' ? state.finishedQuality : undefined,
              })
              .finally(() => setBusy(false));
          }}
        >
          {busy ? 'Enviando…' : `Enviar ordem de ${side}`}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Classificados

function Classifieds() {
  const { state, market } = useGame();
  const identity = state.multiplayer.identity;
  const [assetRef, setAssetRef] = useState('');
  const [askPrice, setAskPrice] = useState(0);

  const sellable = [
    ...state.equipment
      .filter((e) => e.status !== 'operando' && e.status !== 'manutencao')
      .map((e) => ({
        ref: e.id,
        kind: 'equipamento' as const,
        modelId: e.modelId,
        label: `${equipmentModel(e.modelId).name} — integridade ${e.integrity.toFixed(0)}%`,
        condition: e.integrity,
        hoursRun: e.hoursRun,
        newPrice: equipmentModel(e.modelId).price,
      })),
    ...state.tools
      .filter((t) => !t.installedOn)
      .map((t) => ({
        ref: t.id,
        kind: 'ferramenta' as const,
        modelId: t.modelId,
        label: `${toolModel(t.modelId).name} — vida útil ${t.durability.toFixed(0)}%`,
        condition: t.durability,
        hoursRun: 0,
        newPrice: toolModel(t.modelId).price,
      })),
  ];

  const chosen = sellable.find((a) => a.ref === assetRef);
  const suggested = chosen ? Math.round(chosen.newPrice * (chosen.condition / 100) * 0.75) : 0;

  return (
    <>
      <Card
        className="mb-5"
        title="Classificados — maquinário e ferramentas usados"
        hint="Cada peça é um lote único: o comprador recebe exatamente a integridade e as horas anunciadas."
      >
        {state.market.listings.length === 0 ? (
          <Empty>Nenhum anúncio ativo no momento.</Empty>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {state.market.listings.map((listing) => {
              const model =
                listing.kind === 'equipamento'
                  ? equipmentModel(listing.modelId)
                  : toolModel(listing.modelId);
              const mine = listing.sellerId === identity?.playerId;
              const discount = 1 - listing.price / model.price;
              return (
                <div
                  key={listing.listingId}
                  className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-medium text-slate-100"><ItemIcon id={model.modelId} size={36} />{model.name}</h4>
                      <p className="text-xs text-slate-400">
                        {mine ? 'Seu anúncio' : listing.sellerCompany}
                      </p>
                    </div>
                    <Badge tone={listing.condition > 70 ? 'emerald' : listing.condition > 40 ? 'amber' : 'rose'}>
                      {listing.condition.toFixed(0)}%
                    </Badge>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400">
                    <span>Novo: {formatMoney(model.price)}</span>
                    <span>Desconto: {(discount * 100).toFixed(0)}%</span>
                    <span>{listing.hoursRun.toFixed(0)} h de uso</span>
                    <span>{listing.kind}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-200">
                      {formatMoney(listing.price)}
                    </span>
                    {mine ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void market.withdrawListing(listing.listingId)}
                      >
                        Retirar
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={availableCash(state) < listing.price}
                        onClick={() => void market.buyListing(listing.listingId)}
                      >
                        Comprar
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card
        className="mb-5"
        title="Anunciar um ativo seu"
        hint="Só entram máquinas paradas e ferramentas fora de uso. O ativo sai do pátio ao publicar."
      >
        {sellable.length === 0 ? (
          <Empty>Nenhum ativo disponível para anúncio. Pare uma máquina ou retire uma ferramenta.</Empty>
        ) : (
          <div className="grid items-end gap-3 md:grid-cols-3">
            <label className="block md:col-span-2">
              <span className="text-xs text-slate-400">Ativo</span>
              <select
                value={assetRef}
                onChange={(e) => {
                  setAssetRef(e.target.value);
                  setAskPrice(0);
                }}
                className="mt-1 w-full rounded-md border border-slate-600 bg-slate-900 px-2 py-2 text-sm text-slate-100"
              >
                <option value="">Escolha o que anunciar…</option>
                {sellable.map((asset) => (
                  <option key={asset.ref} value={asset.ref}>
                    {asset.label}
                  </option>
                ))}
              </select>
            </label>
            <NumberField
              label={chosen ? `Preço (sugerido ${formatMoney(suggested)})` : 'Preço'}
              value={askPrice}
              min={0}
              step={100}
              suffix="R$"
              onChange={setAskPrice}
            />
            <div className="md:col-span-3 flex justify-end">
              <Button
                disabled={!chosen || (askPrice <= 0 && suggested <= 0)}
                onClick={() => {
                  if (!chosen) return;
                  void market.listAsset({
                    kind: chosen.kind,
                    modelId: chosen.modelId,
                    price: askPrice > 0 ? askPrice : suggested,
                    condition: chosen.condition,
                    hoursRun: chosen.hoursRun,
                    localRef: chosen.ref,
                  });
                  setAssetRef('');
                  setAskPrice(0);
                }}
              >
                Publicar anúncio
              </Button>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- Conexão

/**
 * Sem isto, quem clica em "Sair do mercado" fica offline sem caminho de volta,
 * e a troca entre partida local e servidor compartilhado seria impossível
 * depois do registro inicial.
 */
function ConnectionBar() {
  const { state, market } = useGame();
  const identity = state.multiplayer.identity;
  const status = state.multiplayer.status;
  const [busy, setBusy] = useState(false);

  if (!identity || status === 'online') return null;

  const reconnect = (mode: 'local' | 'remoto') => {
    setBusy(true);
    void market.enter(identity.company, mode).finally(() => setBusy(false));
  };

  return (
    <Card
      className="mb-5"
      title={status === 'conectando' ? 'Conectando ao mercado…' : 'Você está fora do mercado'}
      hint={
        state.multiplayer.detail ??
        'Enquanto estiver desconectado, nenhuma ordem sua fica no livro e nada é negociado.'
      }
    >
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy || status === 'conectando'}
          onClick={() => reconnect('local')}
        >
          Entrar na partida local
        </Button>
        <Button
          variant="ghost"
          disabled={busy || status === 'conectando'}
          onClick={() => reconnect('remoto')}
        >
          Conectar ao servidor compartilhado
        </Button>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        O servidor compartilhado precisa estar no ar (pasta <code>server/</code>). Sem ele, a
        conexão falha e você continua podendo jogar na partida local.
      </p>
    </Card>
  );
}

// ---------------------------------------------------------------- Estação

export function MarketStation() {
  const controls=useContext(MarketControlsContext);
  return controls ? <ConnectedMarket/> : <p>Mercado indisponível nesta sessão.</p>;
}
function ConnectedMarket() {
  const { state, dispatch, market } = useGame();
  const [symbol, setSymbol] = useState<MarketSymbol>(ALL_SYMBOLS[0]);

  const committed = useMemo(
    () => state.escrow.entries.reduce((sum, e) => sum + e.cash, 0),
    [state.escrow.entries],
  );
  const escrowedGoods = useMemo(
    () => state.escrow.entries.filter((e) => e.side === 'venda').reduce((sum, e) => sum + e.qty, 0),
    [state.escrow.entries],
  );

  if (!state.multiplayer.enabled || !state.multiplayer.identity) return <Registration />;

  const openOrders = state.market.myOrders.filter(
    (o) => o.status === 'aberta' || o.status === 'parcial',
  );
  const status = state.multiplayer.status;

  return (
    <div>
      <PageTitle
        title="🏪 Mercado Aberto"
        subtitle={`${state.multiplayer.identity.company} · ${
          state.multiplayer.mode === 'local' ? 'partida local' : 'servidor compartilhado'
        }`}
      />

      <ConnectionBar />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Conexão"
          value={status === 'online' ? 'No ar' : status === 'conectando' ? 'Conectando' : status === 'erro' ? 'Falha' : 'Offline'}
          sub={state.multiplayer.detail ?? undefined}
          tone={status === 'online' ? 'good' : status === 'erro' ? 'bad' : 'warn'}
        />
        <Stat label="Caixa livre" value={formatMoney(availableCash(state))} sub={`${formatMoney(committed)} comprometidos`} />
        <Stat label="Ordens abertas" value={`${openOrders.length}`} sub={`${formatInt(escrowedGoods)} un. em custódia`} />
        <Stat label="Participantes" value={`${state.market.rivals.length}`} />
      </div>

      <Card
        className="mb-5"
        title="Livro de ofertas"
        hint="Prioridade preço-tempo. A execução sai pelo preço de quem já estava no livro."
        action={
          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="rounded-md border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-slate-100"
          >
            <optgroup label="Produto acabado">
              {PRODUCTS.map((p) => (
                <option key={p.id} value={symbolFor('bem', p.id)}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Almoxarifado">
              {ITEM_MODELS.map((i) => (
                <option key={i.itemId} value={symbolFor('item', i.itemId)}>
                  {i.name}
                </option>
              ))}
            </optgroup>
          </select>
        }
      >
        <OrderBookView symbol={symbol} />
      </Card>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Card title={`Boleta — ${symbolLabel(symbol)}`}>
          <OrderTicket symbol={symbol} />
        </Card>

        <Card title="Minhas ordens abertas">
          {openOrders.length === 0 ? (
            <Empty>Nenhuma ordem no livro.</Empty>
          ) : (
            <div className="space-y-2">
              {openOrders.map((order) => (
                <div
                  key={order.orderId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/50 bg-slate-900/50 p-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm text-slate-100">
                      <span className={order.side === 'compra' ? 'text-emerald-400' : 'text-rose-400'}>
                        {order.side === 'compra' ? 'C' : 'V'}
                      </span>{' '}
                      {symbolLabel(order.symbol)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatInt(order.qty - order.filled)} de {formatInt(order.qty)}{' '}
                      {symbolUnit(order.symbol)} a {formatMoney(order.price)}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => void market.cancelOrder(order.orderId)}>
                    Cancelar
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card
        className="mb-5"
        title="Venda automática"
        hint="Posta uma ordem de venda sozinha quando o estoque acabado passa do lote mínimo."
      >
        <div className="mb-3 flex items-center gap-3">
          <Button
            variant={state.autoSell.enabled ? 'success' : 'ghost'}
            onClick={() => dispatch({ type: 'SET_AUTO_SELL', patch: { enabled: !state.autoSell.enabled } })}
          >
            {state.autoSell.enabled ? 'Ativa' : 'Desligada'}
          </Button>
          <span className="text-xs text-slate-400">
            Sem ela, produto acabado só sai do galpão se você postar as ordens à mão.
          </span>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <Slider
            label="Preço em relação à melhor compra"
            min={80}
            max={140}
            step={1}
            value={(state.autoSell.markup??1) * 100}
            display={`${((state.autoSell.markup??1) * 100).toFixed(0)}% — acima de 100% espera comprador melhor`}
            onChange={(value) => dispatch({ type: 'SET_AUTO_SELL', patch: { markup: value / 100 } })}
          />
          <Slider
            label="Lote mínimo"
            min={5}
            max={300}
            step={5}
            value={(state.autoSell.minLot??5)}
            display={`${(state.autoSell.minLot??5)} un.`}
            onChange={(value) => dispatch({ type: 'SET_AUTO_SELL', patch: { minLot: value } })}
          />
        </div>
      </Card>

      <Classifieds />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Negócios recentes" hint="Todo o fluxo do mercado, não só o seu.">
          {state.market.trades.length === 0 ? (
            <Empty>Nenhum negócio fechado ainda.</Empty>
          ) : (
            <div className="max-h-72 overflow-y-auto pr-1">
              {state.market.trades.slice(0, 25).map((trade) => (
                <Row
                  key={trade.tradeId}
                  label={`${symbolLabel(trade.symbol)}`}
                  hint={`${trade.sellerCompany} → ${trade.buyerCompany}`}
                  value={`${formatInt(trade.qty)} × ${formatMoney(trade.price)}`}
                />
              ))}
            </div>
          )}
        </Card>

        <Card title="Participantes do mercado">
          {state.market.rivals.length === 0 ? (
            <Empty>Nenhum participante listado.</Empty>
          ) : (
            state.market.rivals.map((rival) => (
              <Row
                key={rival.playerId}
                label={rival.company}
                hint={
                  rival.kind === 'institucional'
                    ? 'contraparte institucional'
                    : rival.kind === 'simulado'
                      ? 'fábrica simulada'
                      : 'jogador'
                }
                value={
                  rival.kind === 'institucional'
                    ? '—'
                    : `${rival.dailyOutput} u/dia · rep. ${rival.reputation}`
                }
              />
            ))
          )}
        </Card>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Sair desconecta o livro, mas mantém sua empresa registrada: dá para voltar a qualquer
          momento, aqui mesmo.
        </p>
        <Button variant="danger" onClick={() => market.leave()}>
          Sair do mercado
        </Button>
      </div>
    </div>
  );
}
