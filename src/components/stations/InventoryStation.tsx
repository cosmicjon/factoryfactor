import {storageAreas} from '../../game/warehouse'
import {KanbanPanel} from '../KanbanPanel'
import { ItemIcon } from '../ui/ItemIcon';
import {forecast,atHour} from '../../game/engine';
import { HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';
import {inventory} from '../../game/modular';
import { useState } from 'react';

import { ITEM_MODELS, itemModel } from '../../game/content';
import { useGame } from '../../game/context';
import {
  dayOf,
  finishedTotal,
  formatInt,
  formatMoney,
  roleCount,
  stockLine,
  stockValue,
  storageCapacity,
  storageUsed,
} from '../../game/selectors';
import type { ItemCategory } from '../../game/types';
import { Badge, Bar, Button, Card, Empty, NumberField, PageTitle, Row, Stat } from '../ui/kit';

const CATEGORY_TITLES: Record<ItemCategory, { title: string; hint: string }> = {
  insumo: {
    title: 'Matéria-prima',
    hint: 'O que vira peça na máquina. Sem isso a linha para em poucas horas.',
  },
  componente: {
    title: 'Peças compradas prontas',
    hint: 'Custam mais caro, mas poupam uma etapa de produção dentro da fábrica.',
  },
  suprimento: {
    title: 'Material de apoio',
    hint: 'Embalagem, lubrificante e equipamento de segurança. Não viram produto, mas travam tudo quando faltam.',
  },
};

function ItemRow({ itemId }: { itemId: string }) {
  const { state, dispatch } = useGame();
  const model = itemModel(itemId);
  const line = stockLine(state, itemId);
  const qty = line?.qty ?? 0;
  // O padrão de 100 para tudo pedia R$ 9.500 de EPI e pouca chapa de aço.
  // Agora cada item sugere o que faz sentido para ele.
  const [orderQty, setOrderQty] = useState(model.suggestedOrder);

  const cost = orderQty * model.unitCost;
  const minimum = line?.reorderPoint ?? 0;
  const auto = line?.autoReorder ?? false;
  const belowPoint = minimum > 0 && qty <= minimum;
  const incoming = state.shipments
    .filter((s) => s.kind === 'recebimento' && s.itemId === itemId && s.status === 'em_transito')
    .reduce((sum, s) => sum + s.qty, 0);

  return (
    <div data-notice={"stock-"+itemId} className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-medium text-slate-100">
            <ItemIcon id={model.itemId} size={36} />{model.name}
            {belowPoint && <Badge tone="amber">acabando</Badge>}
            {auto && <Badge tone="emerald">reposição automática</Badge>}
          </h4>
          <p className="mt-0.5 text-xs text-slate-400">{model.description}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold tabular-nums text-slate-100">
            {formatInt(qty)} <span className="text-xs text-slate-400">{model.unit}</span>
          </p>
          {incoming > 0 && (
            <p className="text-[11px] text-sky-400">+{formatInt(incoming)} a caminho</p>
          )}
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400 sm:grid-cols-4">
        <span>
          {formatMoney(model.unitCost)} por {model.unit}
        </span>
        <span>Você pagou em média {line && line.qty > 0 ? formatMoney(line.avgCost) : '—'}</span>
        <span>Chega em {model.leadTimeDays} dia(s)</span>
        <span>Ocupa {model.volume} de espaço por {model.unit}</span>
      </div>

      <div className="mt-3 grid items-end gap-3 sm:grid-cols-3">
        <NumberField
          label="Quanto comprar"
          value={orderQty}
          min={1}
          step={10}
          suffix={model.unit}
          onChange={(value) => {
            setOrderQty(value);
            // Com a reposição automática ligada, este é também o tamanho de cada
            // recompra: antes o campo mudava e o automático seguia no valor antigo.
            if (auto && value >= 1) {
              dispatch({ type: 'SET_AUTO_REORDER', itemId, enabled: true, qty: value });
            }
          }}
        />
        <NumberField
          label="Avisar quando cair abaixo de"
          value={minimum}
          min={0}
          step={10}
          suffix={model.unit}
          onChange={(value) => dispatch({ type: 'SET_REORDER_POINT', itemId, value })}
        />
        <Button
          disabled={orderQty < 1 || state.cash < cost}
          onClick={() => dispatch({ type: 'ORDER_STOCK', itemId, qty: orderQty })}
        >
          Comprar · {formatMoney(cost)}
        </Button>
      </div>

      <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-md bg-slate-800/60 px-3 py-2">
        <input
          type="checkbox"
          checked={auto}
          onChange={(e) =>
            dispatch({
              type: 'SET_AUTO_REORDER',
              itemId,
              enabled: e.target.checked,
              qty: orderQty,
            })
          }
          className="mt-0.5 h-4 w-4 shrink-0 accent-sky-500"
        />
        <span className="text-xs leading-relaxed text-slate-300">
          Repor sozinho: sempre que o saldo (mais o que está a caminho) cair até o mínimo, a
          fábrica compra {formatInt(line?.autoReorderQty ?? orderQty)} {model.unit}{' '}
          automaticamente, se houver caixa.
        </span>
      </label>
    </div>
  );
}

export function InventoryStation() {
  const { state, dispatch, setView } = useGame();
  const areas=storageAreas(state);
  const used = areas.used;
  const total = areas.capacity;
  const plan=forecast(state);
  const hasKeeper = roleCount(state, 'almoxarife') > 0;

  const incoming = state.shipments.filter(
    (s) => s.kind === 'recebimento' && s.status === 'em_transito',
  );

  return (
    <div className="station-paged"><PageTitle
        title="📦 Estoque"
        subtitle="Tudo o que entra no galpão. Cada item ocupa espaço, demora a chegar e pode ser reposto sozinho quando estiver acabando."
      />
<HorizontalPanels label="Seções do painel" tabs={[{label:"Resumo",content:<><PanelActions actions={[{"tab": "Materiais", "label": "Comprar e repor materiais"}, {"tab": "Entregas", "label": "Ver entregas"}]}/><section className="supply-plan">
  <strong>Consumo previsto · próximas 24 h</strong>
  {ITEM_MODELS.filter(m=>plan.usage[m.itemId]||plan.incoming.some(s=>s.itemId===m.itemId)||stockLine(state,m.itemId)).map(m=>
    <div key={m.itemId}><b><ItemIcon id={m.itemId} size={24} />{m.name}</b> · {(stockLine(state,m.itemId)?.qty??0).toLocaleString('pt-BR')} {m.unit} no estoque
    <br/>Previsão de uso {(plan.usage[m.itemId]??0).toLocaleString('pt-BR')} {m.unit} · {plan.incoming.filter(s=>s.itemId===m.itemId).map(s=>s.arrivesAtHour<=state.hour?`${s.qty} aguardando descarga`:`+${s.qty} em ${atHour(s.arrivesAtHour)}`).join(' · ')||'Sem compra em trânsito'}
    {plan.risks.filter(r=>r.itemId===m.itemId).map(r=><p key={r.product}>Risco de parada · {r.product} em {atHour(r.hour)}</p>)}</div>)}
</section><label className="cash-reserve-setting"><span>Reserva para reposição (R$)</span><input aria-label="Reserva mínima de caixa para reposição automática" type="number" min="0" step="100" value={state.autoReorderCashFloor??5000} onChange={e=>dispatch({type:'SET_CASH_RESERVE',value:Number(e.target.value)})}/><small>Compras automáticas preservam este saldo. Compras manuais seguem sua decisão.</small></label><div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Ocupação total"
          value={`${((used / total) * 100).toFixed(0)}%`}
          sub={`${formatInt(used)} de ${formatInt(total)}`}
          tone={used / total > 0.9 ? 'bad' : used / total > 0.7 ? 'warn' : 'good'}
        />
        <Stat
          label="Dinheiro parado em material"
          value={formatMoney(stockValue(state))}
          sub="já pago, ainda não virou peça"
        />
        <Stat label="Peças prontas no depósito" value={`${formatInt(finishedTotal(state)-areas.dispatch)} un.`} />
        <Stat
          label="Tem almoxarife?"
          value={hasKeeper ? 'Sim' : 'Não'}
          sub={hasKeeper ? 'perdas 80% menores' : 'material estragando no ritmo natural'}
          tone={hasKeeper ? 'good' : 'warn'}
        />
      </div>
<details open className="panel-details"><summary>Capacidade por setor</summary><Card
        className="mb-5"
        title={<><ItemIcon id="porta-paletes" />Armazenagem</>}
        hint="Cada setor tem seu próprio limite em pontos."

      >
        {areas.zones.map(z=><div className="mb-3" key={z.name}>
          <Bar label={z.name} value={z.used} max={z.capacity||1} display={formatInt(z.used)+' / '+formatInt(z.capacity)} />
          {z.reserved>0&&<small>{formatInt(z.reserved)} pts reservados · </small>}
          {z.free < -1e-8 && <strong>Capacidade excedida · {formatInt(-z.free)} pts</strong>}
        </div>)}
        <p>Expedição · {formatInt(areas.dispatch)} un. separadas para contratos</p>
        <p className="my-3">Rack de almoxarifado · R$ 3.200 por +150 pts de insumos. Para produtos acabados, instale um porta-pallets.</p>
        <button className="rounded bg-teal-700 p-3 text-white" onClick={()=>setView('imoveis')}>Construção modular</button>
        {!hasKeeper && (
          <p className="mt-3 text-xs text-amber-400">
            Sem almoxarife contratado, o material que estraga vai sumindo hora a hora e você perde o bônus de 15% nos racks.
          </p>
        )}
      </Card></details></>},
{label:"Entregas",content:<><Card className="mb-5" title="A caminho" hint="Pedidos já pagos, esperando a entrega.">
        {incoming.length === 0 ? (
          <Empty>Nenhum pedido a caminho.</Empty>
        ) : (
          incoming.map((s) => (
            <Row
              key={s.id}
              label={s.description}
              hint={`comprado no dia ${dayOf(s.departedAtHour)}`}
              value={s.arrivesAtHour<=state.hour?"Aguarda descarga":`chega no dia ${dayOf(s.arrivesAtHour)}`}
            />
          ))
        )}
      </Card></>},
{label:"Materiais",content:<><KanbanPanel/>{(['insumo', 'componente', 'suprimento'] as ItemCategory[]).map((category) => (
        <Card
          key={category}
          className="mb-5"
          title={CATEGORY_TITLES[category].title}
          hint={CATEGORY_TITLES[category].hint}
        >
          <div className="space-y-3">
            {ITEM_MODELS.filter((m) => m.category === category).map((model) => (
              <ItemRow key={model.itemId} itemId={model.itemId} />
            ))}
          </div>
        </Card>
      ))}</>}]}/></div>
  );
}
