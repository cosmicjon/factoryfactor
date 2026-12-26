import {BalanceSummary} from './ClosingPanel'
import { ItemIcon } from '../ui/ItemIcon';
import { finishedAllocation } from '../../visual/dock-model';
import { HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';
import { useState } from 'react';

import { itemModel } from '../../game/content';
import { estimatedUnitCost, missingForUnlock } from '../../game/engine';
import { useGame } from '../../game/context';
import {
  buildableUnits,
  demandFor, counterPrice, priceResponse,
  formatInt,
  formatMoney,
  plantQuality,
  unitMaterialCost,
} from '../../game/selectors';
import type { Positioning, Product } from '../../game/types';
import { Badge, Button, Card, Empty, NumberField, PageTitle, Row, Slider, Stat } from '../ui/kit';

const POSITIONING: { id: Positioning; label: string; hint: string }[] = [
  {
    id: 'custo',
    label: 'Vender mais barato',
    hint: 'Preço 10% abaixo do que o mercado costuma pagar. Vende muito, sobra pouco por peça.',
  },
  {
    id: 'equilibrado',
    label: 'Acompanhar o mercado',
    hint: 'Preço na média do que os concorrentes cobram.',
  },
  {
    id: 'premium',
    label: 'Vender mais caro',
    hint: 'Preço 22% acima da média. Só se sustenta com acabamento alto — senão a procura some.',
  },
];

function ProductCard({ product }: { product: Product }) {
  const { state, dispatch } = useGame();
  const [draftPrice, setDraftPrice] = useState(product.price);

  const material = unitMaterialCost(state, product);
  const fullCost = estimatedUnitCost(state, product.id);
  const effective = counterPrice(product.price, state.strategy.discount);
  const proposed = counterPrice(draftPrice, state.strategy.discount);
  const valid = draftPrice >= 1 && Number.isSafeInteger(Math.round(draftPrice * 100));
  const margin = effective > 0 ? (effective - fullCost) / effective : 0;
  const demand = demandFor(state, product);
  const inStock = state.finishedGoods[product.id] ?? 0;
  const buildable = buildableUnits(state, product);

  if (!product.unlocked) {
    return (
      <div className="rounded-lg border border-dashed border-slate-700 bg-slate-900/30 p-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-medium text-slate-400">
            <ItemIcon id={product.id} size={32} />{product.name} <span className="text-xs">({product.sku})</span>
          </h4>
          <Badge tone="amber">ainda bloqueado</Badge>
        </div>
        <p className="mt-1 text-xs text-slate-500">{product.description}</p>
        {product.unlockHint && (
          <p className="mt-2 text-xs text-slate-400">{product.unlockHint}</p>
        )}
        {missingForUnlock(state, product).length > 0 && (
          <ul className="mt-2 space-y-1">
            {missingForUnlock(state, product).map((item) => (
              <li key={item} className="text-xs text-amber-300">
                ▸ falta {item}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-medium text-slate-100">
            <ItemIcon id={product.id} size={32} />{product.name} <span className="text-xs text-slate-400">({product.sku})</span>
          </h4>
          <p className="mt-0.5 text-xs text-slate-400">{product.description}</p>
        </div>
        <Button
          size="sm"
          variant={product.active ? 'success' : 'ghost'}
          onClick={() => dispatch({ type: 'TOGGLE_PRODUCT', productId: product.id })}
        >
          {product.active ? 'Em linha' : 'Fora de linha'}
        </Button>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Seu preço"
          value={formatMoney(product.price)}
          sub={`o mercado paga por volta de ${formatMoney(product.referencePrice)}`}
        />
        <Stat
          label="Custo para fazer"
          value={formatMoney(fullCost)}
          sub={`sendo ${formatMoney(material)} de material`}
        />
        <Stat
          label="Sobra por peça"
          value={formatMoney(effective - fullCost)}
          sub={`${(margin * 100).toFixed(0)}% do preço`}
          tone={margin > 0.15 ? 'good' : margin > 0 ? 'warn' : 'bad'}
        />
        <Stat
          label="Procura estimada"
          value={`${demand.toFixed(0)} peças/dia`}
          sub={
            product.machineLoad === 1
              ? 'ocupa 1 vaga de máquina por peça'
              : `ocupa ${product.machineLoad} vagas de máquina por peça`
          }
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
            O que entra em cada peça
          </p>
          {product.bom.map((line) => {
            const model = itemModel(line.itemId);
            return (
              <Row
                key={line.itemId}
                label={<> <ItemIcon id={model.itemId} size={26} />{model.name}</>}
                value={`${line.qty} ${model.unit}/un.`}
              />
            );
          })}
          <Row label="Dá para fazer com o material de hoje" value={`${formatInt(buildable)} peças`} />
          <Row label="Prontas no depósito" value={`${formatInt(inStock)} peças`} />
        </div>

        <div className="flex flex-col justify-end gap-3">
          <NumberField
            label="Mudar o preço para"
            value={draftPrice}
            min={1}
            step={0.01}
            suffix="R$/un."
            onChange={setDraftPrice}
          />
          <Button
            disabled={draftPrice === product.price || !valid}
            onClick={() => dispatch({ type: 'SET_PRICE', productId: product.id, price: draftPrice })}
          >
            Confirmar preço
          </Button>
          <p className="text-[11px] text-slate-500">
            {!valid ? 'Informe um preço válido a partir de R$ 1,00.' :
              !priceResponse(proposed, product.referencePrice) ?
              'Sem novos compradores nesse preço. Os pedidos anteriores mantêm o valor combinado.' :
              `Novos pedidos a ${formatMoney(proposed)} por peça após o desconto.`}
          </p>
        </div>
      </div>
    </div>
  );
}

export function SalesStation() {
  const { state, dispatch } = useGame();
  const quality = plantQuality(state);
  const inLine = state.products.filter((p) => p.unlocked && p.active);
  const allocation = finishedAllocation(state);
  const totalDemand = inLine.reduce((s, p) => s + demandFor(state, p), 0);

  return (
    <div className="station-paged"><PageTitle
        title="📈 Vendas"
        subtitle="O que a fábrica vende, por quanto, e quanto fica reservado para os contratos. Preço mexe direto na procura."
      />
<HorizontalPanels label="Seções do painel" tabs={[{label:"Resumo",content:<><BalanceSummary sales/><PanelActions actions={[{"tab": "Catálogo", "label": "Ajustar preços e produtos"}, {"tab": "Estratégia", "label": "Ajustar estratégia"}]}/><div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Produtos à venda"
          value={`${inLine.length} de ${state.products.length}`}
          sub="os bloqueados dizem o que falta"
        />
        <Stat label="Procura somada" value={`${totalDemand.toFixed(0)} peças/dia`} />
        <Stat
          label="Acabamento entregue"
          value={quality > 0 ? quality.toFixed(0) : '—'}
          sub="de 0 a 100"
          tone={quality >= 80 ? 'good' : quality >= 65 ? 'warn' : 'bad'}
        />
        <Stat
          label="Estratégia de preço"
          value={POSITIONING.find((p) => p.id === state.strategy.positioning)?.label ?? '—'}
        />
      </div><Card title="Disponível no balcão" hint="Peças já reservadas para contratos ficam fora deste saldo."><div className="compact-list">{inLine.map(product=><article key={product.id}><div><strong><ItemIcon id={product.id} size={32} />{product.name}</strong><small>{formatMoney(counterPrice(product.price, state.strategy.discount))} por peça · procura de {Math.round(demandFor(state,product))}/dia</small></div><span className="list-value">{Math.floor((allocation.find(a=>a.productId===product.id)?.counter??0)+1e-8)} un.</span></article>)}</div>{inLine.length===0&&<Empty>Nenhum produto ativo. Abra o catálogo para escolher.</Empty>}</Card></>},
{label:"Estratégia",content:<><Card
        className="mb-5"
        title="Estratégia de preço"
        hint="Vale para todo o catálogo e reajusta todos os preços de uma vez."
      >
        <div className="grid gap-2 md:grid-cols-3">
          {POSITIONING.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => dispatch({ type: 'SET_STRATEGY', patch: { positioning: option.id } })}
              className={`rounded-lg border p-3 text-left transition ${
                state.strategy.positioning === option.id
                  ? 'border-sky-500 bg-sky-950/40'
                  : 'border-slate-700 bg-slate-900/50 hover:border-slate-600'
              }`}
            >
              <p className="text-sm font-medium text-slate-100">{option.label}</p>
              <p className="mt-1 text-xs text-slate-400">{option.hint}</p>
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <Slider
            label="Desconto no balcão"
            min={0}
            max={30}
            step={1}
            value={state.strategy.discount * 100}
            display={`${(state.strategy.discount * 100).toFixed(0)}% — vende mais rápido, sobra menos por peça`}
            onChange={(value) => dispatch({ type: 'SET_STRATEGY', patch: { discount: value / 100 } })}
          />
          <Slider
            label="Guardar para os contratos"
            min={0}
            max={100}
            step={5}
            value={state.strategy.contractShare * 100}
            display={`${(state.strategy.contractShare * 100).toFixed(0)}% reservado — o resto vai para o balcão`}
            onChange={(value) =>
              dispatch({ type: 'SET_STRATEGY', patch: { contractShare: value / 100 } })
            }
          />
        </div>
      </Card></>},
{label:"Catálogo",content:<><Card
        title="Catálogo"
        hint="Preço, receita da peça, custo e procura de cada produto. Produto bloqueado entra sozinho assim que a fábrica cumpre o requisito."
      >
        {state.products.length === 0 ? (
          <Empty>Nenhum produto no catálogo.</Empty>
        ) : (
          <div className="space-y-3">
            {state.products.map((product) => (
              // A chave inclui o preco: reprecificacao global remonta o campo de edicao.
              <ProductCard key={`${product.id}-${product.price}`} product={product} />
            ))}
          </div>
        )}
      </Card></>}]}/></div>
  );
}
