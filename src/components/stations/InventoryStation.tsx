import {effectiveLeadTime} from '../../game/properties'
import { ItemCatalog } from '../ui/ItemCatalog';
import {propertyModel} from '../../game/properties'
import {rackUsage,rackByPlant,expeditionPallets} from '../../visual/expedition-model'
import {storageAreas,points} from '../../game/warehouse'
import {KanbanPanel} from '../KanbanPanel'
import { ItemIcon } from '../ui/ItemIcon';
import {forecast,atHour} from '../../game/engine';
import { HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';
import { useState } from 'react';

import { ITEM_MODELS, itemModel } from '../../game/content';
import { useGame } from '../../game/context';
import {
  dayOf,
  formatInt,
  formatMoney,
  roleCount,
  stockLine,
  stockValue,
} from '../../game/selectors';
import type { ItemCategory } from '../../game/types';
import { Badge, Bar, Button, Card, Empty, NumberField, PageTitle, Row, Stat } from '../ui/kit';

const groups: Record<ItemCategory, string> = {
  insumo: 'Matéria-prima',
  componente: 'Componentes',
  suprimento: 'Suprimentos',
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
    <div tabIndex={-1} data-notice={"stock-"+itemId} className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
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
        <span>Previsão · {atHour(state.hour+24*effectiveLeadTime(state,model.leadTimeDays))}</span>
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
  const pallets=expeditionPallets(state);
  const racks=rackUsage(state,pallets);
  const plants=rackByPlant(state,pallets);
  const pos=areas.positions;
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
<HorizontalPanels label="Seções do painel" tabs={[{label:"Resumo",content:<><PanelActions actions={[{"tab": "Materiais", "label": "Comprar e repor materiais"}, {"tab": "Entregas", "label": "Ver entregas"}]}/>
<section className="my-3 rounded-xl border border-slate-600 p-3 text-sm">
  <b>Porta-paletes · {pos.occupied}/{pos.slots} posições ocupadas</b>
  <div className="my-2 flex h-2 overflow-hidden rounded-full bg-slate-600">
    <i style={{background:pos.free?'#36cbb1':'#fb936e',width:100*pos.occupied/Math.max(1,pos.slots)+'%'}}/>
    <i style={{background:'#fbb954',width:100*pos.reserved/Math.max(1,pos.slots)+'%'}}/>
  </div>
  <p>Estoque misto · {areas.mixed.slots} vagas incluídas no total</p>
  <p>{areas.mixed.materials} com insumos · {areas.mixed.products} com produtos · {areas.mixed.reserved} reservadas · {areas.mixed.free} livres</p>
  <p>{pos.free} disponíveis · {pos.reserved} reservadas · {pos.units} peças em {pos.pallets} pallets</p>
  {racks.floorPallets>0&&<p className="mt-2 text-amber-300">No piso · {racks.floorPallets} pallets com {racks.floorUnits} peças fora dos racks</p>}
  {!pos.free&&<p className="my-2 text-amber-300">Sem vaga para outro pallet. Venda, despache ou instale um porta-paletes (+6 posições).</p>}
  {plants.map(({unit,slots,occupied,units})=><div className="mt-2 flex flex-wrap justify-between gap-1 border-t border-slate-600 pt-2" key={unit.id}>
    <b>{propertyModel(unit.propertyId).name}</b><span>{slots?occupied+'/'+slots+' posições · '+units+' peças':'Sem porta-paletes'}</span>
  </div>)}
  <p className="mt-2 text-xs">Cada pallet ocupa uma posição, mesmo parcial. Peças do mesmo lote e destino podem completar um pallet aberto.</p>
  <p className="mt-2">Expedição · {areas.dispatch} peças na doca, fora dos racks</p>
</section>
<section className="supply-plan">
  <strong>Consumo previsto · próximas 24 h</strong>
  {ITEM_MODELS.filter(m=>plan.usage[m.itemId]||plan.incoming.some(s=>s.itemId===m.itemId)||stockLine(state,m.itemId)).map(m=>
    <div key={m.itemId}><b><ItemIcon id={m.itemId} size={24} />{m.name}</b> · {(stockLine(state,m.itemId)?.qty??0).toLocaleString('pt-BR')} {m.unit} no estoque
    <br/>Previsão de uso {(plan.usage[m.itemId]??0).toLocaleString('pt-BR')} {m.unit} · {plan.incoming.filter(s=>s.itemId===m.itemId).map(s=>s.arrivesAtHour<=state.hour?`${s.qty} aguardando descarga`:`+${s.qty} em ${atHour(s.arrivesAtHour)}`).join(' · ')||'Sem compra em trânsito'}
    {plan.risks.filter(r=>r.itemId===m.itemId).map(r=><p key={r.product}>Risco de parada · {r.product} em {atHour(r.hour)}</p>)}</div>)}
</section><label className="cash-reserve-setting"><span>Reserva para reposição (R$)</span><input aria-label="Reserva mínima de caixa para reposição automática" type="number" min="0" step="100" value={state.autoReorderCashFloor??5000} onChange={e=>dispatch({type:'SET_CASH_RESERVE',value:Number(e.target.value)})}/><small>Compras automáticas preservam este saldo. Compras manuais seguem sua decisão.</small></label><div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Insumos · inclui vagas mistas"
          value={points(Math.max(0,areas.materialFree))+' pts'}
          sub={points(areas.warehouse.reserved)+' pts já reservados'}
          tone={areas.materialFree<=0?'bad':'good'}
        />
        <Stat
          label="Dinheiro parado em material"
          value={formatMoney(stockValue(state))}
          sub="já pago, ainda não virou peça"
        />
        <Stat label="Peças prontas no depósito" value={`${formatInt(pos.units)} un.`} />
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
        hint="O excedente de insumos e produtos compartilha as vagas MX-1 a MX-5. As reservas já descontam espaço livre."
      >
        {hasKeeper&&<p className="mb-3 text-xs">Almoxarife · +15% nos pontos de insumos. A quantidade de posições de pallets é fixa.</p>}
        <div className="mb-3 flex flex-wrap gap-3 text-xs">
          <span style={{color:'#62dec6'}}>● Em estoque</span><span style={{color:'#ffcb70'}}>● Reservado</span><span>○ Livre</span>
        </div>
        {areas.zones.filter(z=>z!==areas.production).map(z=><section className="mb-4" key={z.name}>
          <div className="flex flex-wrap justify-between gap-1 text-sm"><b>{z.name}</b>
            <span>{z.capacity ? points(z.used)+' / '+points(z.capacity)+' pts' : 'Sem instalação'}</span>
          </div>
          {z.capacity>0&&<>
            <div className="my-1 flex h-2 overflow-hidden rounded-full bg-slate-600" aria-hidden="true">
              <i style={{background:'#36cbb1',width:Math.min(100,100*z.used/z.capacity)+'%'}}/>
              <i style={{background:'#fbb954',width:Math.max(0,Math.min(100*z.reserved/z.capacity,100-100*z.used/z.capacity))+'%'}}/>
            </div>
            <small>{points(100*z.used/z.capacity)}% ocupado · {z.reserved>0&&points(z.reserved)+' pts reservados · '}{points(Math.max(0,z.free))} pts livres</small>
          </>}
          {z.free < -1e-8 && <strong className="block text-rose-300">Capacidade excedida · {points(-z.free)} pts</strong>}
        </section>)}
        <p className="my-3">Rack de almoxarifado · R$ 3.200 por +{hasKeeper?'172,5':'150'} pts de insumos. Porta-paletes · R$ 4.800 por 6 posições de produtos acabados.</p>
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
              hint={`comprado em ${atHour(s.departedAtHour)}`}
              value={s.arrivesAtHour<=state.hour?"Aguarda descarga":`chega em ${atHour(s.arrivesAtHour)}`}
            />
          ))
        )}
      </Card></>},
{label:"Materiais",content:<><ItemCatalog label="Compra de materiais" items={ITEM_MODELS.map(model => ({
        id: model.itemId, name: model.name, group: groups[model.category],
        notice: 'stock-' + model.itemId, detail: <ItemRow itemId={model.itemId} />,
      }))}/>
      <KanbanPanel/></>}]}/></div>
  );
}
