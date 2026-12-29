import { ItemIcon } from '../ui/ItemIcon';
import {allocateFinishedLots,contractStage,needsDispatch,inTransit,counterStock, contractStock } from '../../game/finished-goods';
import { ExpeditionInventory } from '../ui/ExpeditionInventory';
import { ItemCatalog } from '../ui/ItemCatalog';
import { HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';
import { useEffect, useRef, useState } from 'react';

import { shortDate } from '../../game/calendar';
import {
  CLIENTS,
  SECTOR_LABEL,
  clientModel,
  clientTrust,
  missingForClient,
  relationWith,
} from '../../game/clients';
import { SPOT_FREIGHT_PER_UNIT } from '../../game/content';
import {
  CONTRACT_KINDS,
  NEGOTIATION_BOUNDS,
  contractKind,
  contractPenalty,
  missingForKind,
  evaluateNegotiatedContract,
} from '../../game/contracts';
import { delegateFor, isDelegated } from '../../game/delegation';
import { useGame } from '../../game/context';
import {
  clockLabel,
  dailyOutputEstimate,
  dayOf,
  finishedTotal,
  formatInt,
  formatMoney,
  isUnlocked,
  plantQuality,
} from '../../game/selectors';
import type { Contract, ContractKind, NegotiableTerms, Shipment } from '../../game/types';
import { Badge, Bar, Button, Card, Empty, PageTitle, Row, Slider, Stat } from '../ui/kit';

const VEHICLE_PRICE = 38000;


const KIND_TONE: Record<ContractKind, 'sky' | 'emerald' | 'violet' | 'amber'> = {
  avulso: 'sky',
  recorrente: 'emerald',
  exclusivo: 'violet',
  consignado: 'amber',
};

const VEHICLE_LABEL: Record<string, string> = {
  disponivel: 'na garagem',
  em_rota: 'na estrada',
  manutencao: 'na oficina',
};

/** Contrato já assinado: acompanhamento, sem controles de negociação. */
function ContractCard({ contract }: { contract: Contract }) {
  const { state } = useGame();
  const product = state.products.find((p) => p.id === contract.productId);
  const model = contractKind(contract.kind);
  const total = contract.unitsPerDelivery * contract.pricePerUnit * contract.deliveriesTotal;
  const stockUnits = contractStock(state,contract.productId,contract.id);
  const transit=inTransit(state,contract.id);
  const linked=new Map<string,number>();
  if(contract.kind==='exclusivo'&&contract.status==='ativo'){
    for(const lot of allocateFinishedLots(state))if(lot.exclusiveContractId===contract.id)
      linked.set(lot.id,(linked.get(lot.id)??0)+lot.qty);
  }

  return (
    <div className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-medium text-slate-100">{contract.client}</h4>
          <p className="text-xs text-slate-400">
            {product?.name ?? contract.productId} · {contract.deliveriesTotal} entregas de{' '}
            {formatInt(contract.unitsPerDelivery)} peças, uma a cada {contract.intervalDays} dia(s)
          </p>
        </div>
        <span className="flex items-center gap-1.5">
          <Badge tone={KIND_TONE[contract.kind]}>{model.name}</Badge>
          <Badge
            tone={
              contract.status === 'ativo'
                ? 'emerald'
                : contract.status === 'rompido'
                  ? 'rose'
                  : 'slate'
            }
          >
            {contractStage(state,contract)}
          </Badge>
        </span>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400 sm:grid-cols-4">
        <span>Paga {formatMoney(contract.pricePerUnit)} por peça</span>
        <span>Acabamento mínimo {contract.qualityRequired}</span>
        <span>Multa por atraso {formatMoney(contract.penalty)}</span>
        <span>Total {formatMoney(total)}</span>
      </div>

      {contract.signedDay !== null && (
        <p className="mt-1.5 text-[11px] text-slate-500">
          Assinado em {shortDate(contract.signedDay)}
          {contract.signedBy ? ` por ${contract.signedBy}, da mesa comercial.` : ' por você.'}
        </p>
      )}

      <div className="mt-3 space-y-2">
        <Bar
          label="Entregas feitas"
          value={contract.deliveriesDone}
          max={contract.deliveriesTotal}
          display={`${contract.deliveriesDone} / ${contract.deliveriesTotal}`}
          tone="blue"
        />
        {contract.status === 'ativo' && (
          <>
            {needsDispatch(state,contract)&&<p>{shortDate(contract.nextDueDay)} · {stockUnits} de {Math.ceil(contract.unitsPerDelivery)} reservadas · {counterStock(state,contract.productId)} livres no balcão</p>}
            {transit.map(t=><p key={t.id}>Em trânsito · {t.qty} peças · chegada {shortDate(dayOf(t.arrivesAtHour))} às {t.arrivesAtHour%24}h</p>)}
            {contract.lateDays > 0 && (
              <p className="rounded-md bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
                {contract.lateDays} dia(s) de atraso acumulado. Ao chegar a {model.lateTolerance},{' '}
                {contract.client} rompe o contrato.
              </p>
            )}
            {contract.kind==='exclusivo' && (
              <div className="rounded-md bg-violet-950/40 px-3 py-2 text-xs text-violet-200">
                <strong>Exclusividade por lote</strong>
                {[...linked].map(([id,qty])=><p className="break-all" key={id}>{id} · {qty} un.</p>)}
                {!linked.size&&<p>Nenhum lote vinculado em estoque.</p>}
                <p>Os demais lotes continuam disponíveis para outros clientes e para o balcão.</p>
              </div>
            )}
            {model.settlementDays && (
              <p className="rounded-md bg-amber-950/40 px-3 py-2 text-xs text-amber-300">
                Consignação: cada carga entregue só vira dinheiro {model.settlementDays} dias
                depois de chegar.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Proposta aberta: aqui o jogador negocia antes de assinar. */
const baseValue=(base:number,value:number)=>base>0?(base-value)/base:0;
function ProposalCard({ contract }: { contract: Contract }) {
  const { state, dispatch } = useGame();
  const model = contractKind(contract.kind);
  const product = state.products.find((p) => p.id === contract.productId);
  const [terms, setTerms] = useState<NegotiableTerms>({ ...contract.proposed });

  if (!product) return null;

  const client = clientModel(contract.clientId);
  const relation = relationWith(state, contract.clientId);
  const trust = clientTrust(state, contract.clientId);

  const {deal,price,fit,blockingReason:bloqueio}=evaluateNegotiatedContract(state,contract,terms);
  const negotiationCosts = [
    { label:'Volume', value:(baseValue(contract.proposed.unitsPerDelivery, terms.unitsPerDelivery))*55 },
    { label:'Prazo', value:(terms.intervalDays-contract.proposed.intervalDays)*9 },
    { label:'Acabamento', value:(contract.proposed.qualityRequired-terms.qualityRequired)*1.8 },
  ];
  const penalty = contractPenalty(contract.kind, terms.unitsPerDelivery, price);
  const total = terms.unitsPerDelivery * price * contract.deliveriesTotal;

  const base = contract.proposed;
  const volumeMin = Math.max(1, Math.round(base.unitsPerDelivery * NEGOTIATION_BOUNDS.volume[0]));
  const volumeMax = Math.round(base.unitsPerDelivery * NEGOTIATION_BOUNDS.volume[1]);
  const intervalMin = Math.max(1, base.intervalDays + NEGOTIATION_BOUNDS.interval[0]);
  const intervalMax = base.intervalDays + NEGOTIATION_BOUNDS.interval[1];
  const qualityMin = Math.max(40, base.qualityRequired + NEGOTIATION_BOUNDS.quality[0]);
  const qualityMax = Math.min(99, base.qualityRequired + NEGOTIATION_BOUNDS.quality[1]);

  const changed =
    terms.unitsPerDelivery !== base.unitsPerDelivery ||
    terms.intervalDays !== base.intervalDays ||
    terms.qualityRequired !== base.qualityRequired;

  const usedPct = deal.power > 0 ? Math.max(0, Math.min(1, deal.used / deal.power)) : 1;

  return (
    <div className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-medium text-slate-100">{contract.client}</h4>
          <p className="text-xs text-slate-400">
            {SECTOR_LABEL[client.sector]} · <ItemIcon id={product.id} size={24} />{product.name} · {contract.deliveriesTotal}{' '}
            {contract.deliveriesTotal === 1 ? 'entrega' : 'entregas'}
          </p>
        </div>
        <span className="flex items-center gap-1.5">
          {relation.contractsDone > 0 && (
            <Badge tone="emerald">
              {relation.contractsDone} {relation.contractsDone===1?'contrato':'contratos'} com você
            </Badge>
          )}
          {relation.contractsBroken > 0 && (
            <Badge tone="rose">{relation.contractsBroken} rompido(s)</Badge>
          )}
          <Badge tone={KIND_TONE[contract.kind]}>{model.name}</Badge>
        </span>
      </div>

      <div className="primary-card-actions mt-3 flex flex-wrap items-center justify-end gap-2">
        {bloqueio && <span className="mr-auto text-xs text-rose-300">{bloqueio}</span>}
        {changed && (
          <Button variant="ghost" onClick={() => setTerms({ ...contract.proposed })}>
            Voltar à proposta original
          </Button>
        )}
        <Button
          disabled={!deal.accepted || bloqueio !== null}
          title={bloqueio ?? undefined}
          onClick={() => dispatch({ type: 'ACCEPT_CONTRACT', contractId: contract.id, terms })}
        >
          {changed ? 'Fechar nos meus termos' : 'Fechar negócio'}
        </Button>
      </div>
      {fit.duplicated && (
        <p className="mt-2 rounded-md bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
          Já existe um contrato em andamento com {contract.client}. Um comprador só assina o
          próximo depois que a fábrica cumpre o atual.
        </p>
      )}

      <p className="mt-2 text-xs leading-relaxed text-slate-400">{client.description}</p>
      <p className="mt-2 text-xs leading-relaxed text-slate-400">{model.howItWorks}</p>
      <p className="mt-1 text-xs leading-relaxed text-amber-300/80">⚠ {model.risk}</p>
      {Math.abs(trust) > 0.05 && (
        <p
          className={`mt-1 text-xs ${trust > 0 ? 'text-emerald-300/80' : 'text-rose-300/80'}`}
        >
          {trust > 0
            ? `Histórico bom com este comprador: ele pede volume maior e paga ${(trust * 10).toFixed(0)}% acima da tabela dele.`
            : 'Histórico ruim com este comprador: ele encolheu o pedido e cobra desconto.'}
        </p>
      )}

      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Negocie os termos
          </p>
          <Slider
            label="Peças por entrega"
            min={volumeMin}
            max={volumeMax}
            step={1}
            value={terms.unitsPerDelivery}
            display={`${formatInt(terms.unitsPerDelivery)} (proposto: ${formatInt(base.unitsPerDelivery)})`}
            onChange={(v) => setTerms({ ...terms, unitsPerDelivery: Math.round(v) })}
          />
          <Slider
            label="Dias entre entregas"
            min={intervalMin}
            max={intervalMax}
            step={1}
            value={terms.intervalDays}
            display={`${terms.intervalDays} dia(s) (proposto: ${base.intervalDays})`}
            onChange={(v) => setTerms({ ...terms, intervalDays: Math.round(v) })}
          />
          <Slider
            label="Acabamento que ele exige"
            min={qualityMin}
            max={qualityMax}
            step={1}
            value={terms.qualityRequired}
            display={`${terms.qualityRequired} (proposto: ${base.qualityRequired})`}
            onChange={(v) => setTerms({ ...terms, qualityRequired: Math.round(v) })}
          />
        </div>

        <div className="space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Como fica o negócio
          </p>
          <Row label="Preço por peça" value={formatMoney(price)} />
          <Row label="Valor total do contrato" value={formatMoney(total)} />
          <Row label="Multa por entrega atrasada" value={formatMoney(penalty)} />
          <Row
            label="Tolerância de atraso"
            value={`${model.lateTolerance} dia(s)`}
            hint="depois disso ele rompe"
          />
          <Row
            label="Nota da proposta"
            hint="margem, acabamento e folga de produção"
            value={
              <span
                className={
                  fit.viable
                    ? fit.score >= 70
                      ? 'text-emerald-400'
                      : 'text-slate-100'
                    : 'text-rose-400'
                }
              >
                {fit.score.toFixed(0)} de 100
              </span>
            }
          />

          <div>
            <div className="mb-2 text-xs text-slate-300">{negotiationCosts.map(c=><p key={c.label}>{c.label}: {c.value>=0?'+':''}{c.value.toFixed(1)} pts</p>)}<p>Reduzir 10% do volume custa 5,5 pts; +1 dia custa 9 pts; −1 de acabamento custa 1,8 pts. Concessões devolvem pontos.</p></div>
            {deal.used>deal.power&&<p role="status" className="mb-2 text-sm text-rose-300">Excede o orçamento em {(deal.used-deal.power).toFixed(1)} pontos. Reduza os ajustes para assinar.</p>}
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-slate-400">Custo dos ajustes / orçamento</span>
              <span
                className={`font-medium tabular-nums ${deal.accepted ? 'text-slate-200' : 'text-rose-400'}`}
              >
                {Math.max(0, deal.used).toFixed(1)} pts / {deal.power.toFixed(0)} pts
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-700/70">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${
                  deal.accepted ? 'bg-sky-500' : 'bg-rose-500'
                }`}
                style={{ width: `${usedPct * 100}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {deal.sources.map((s) => `${s.label}: ${s.value}`).join(' · ')}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-2" aria-live="polite">
        <p className={`rounded-md px-3 py-2 text-sm ${bloqueio?'bg-rose-950/40 text-rose-300':fit.warnings.length?'bg-amber-950/40 text-amber-300':'bg-emerald-950/40 text-emerald-300'}`}>
          <strong>{bloqueio?'Assinatura bloqueada':fit.warnings.length?'Pode assinar, com riscos':'Pode assinar · capacidade suficiente'}</strong>
          {bloqueio&&<span className="block mt-1">{bloqueio}</span>}
          {fit.warnings.map(w=><span className="block mt-1" key={w}>{w}</span>)}
        </p>
        <p className="text-sm text-slate-300">Primeira entrega: {terms.unitsPerDelivery} peças em {shortDate(fit.firstDueDay)}. Estoque livre para ela: {fit.stockAvailable} peças.</p>
        <p className="text-sm text-slate-400">Capacidade reservada: equivalente a {fit.availablePerDay.toFixed(1)} peças de {product.sku}/dia. Os produtos dos outros contratos são convertidos pelo tempo de máquina que consomem.</p>
        <p className="text-xs text-slate-400">A projeção verifica os prazos dos contratos assinados e destes termos, usando o estoque uma única vez. Depende de manter insumos, equipe e máquinas disponíveis; não inclui horas extras ainda não aprovadas.</p>
      </div>


    </div>
  );
}

/** Os quatro tipos e o que falta para cada um aparecer na mesa. */
function ContractKindsCard() {
  const { state } = useGame();
  return (
    <Card
      className="mb-5"
      title="Tipos de contrato"
      hint="Vão sendo liberados pelo seu histórico. Quanto mais adiante na lista, melhor paga e maior o risco."
    >
      <div className="space-y-2">
        {CONTRACT_KINDS.map((model) => {
          const missing = missingForKind(state, model);
          const liberado = missing.length === 0;
          return (
            <div
              key={model.kind}
              className={`rounded-lg border p-3 ${
                liberado
                  ? 'border-slate-700/50 bg-slate-900/50'
                  : 'border-dashed border-slate-700 bg-slate-900/30'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className={`text-sm font-medium ${liberado ? 'text-slate-100' : 'text-slate-400'}`}>
                  {model.name}
                </h4>
                <Badge tone={liberado ? KIND_TONE[model.kind] : 'slate'}>
                  {liberado ? 'disponível' : 'bloqueado'}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-slate-400">{model.summary}</p>
              {!liberado && (
                <p className="mt-1 text-xs text-amber-300">▸ falta {missing.join(' · ')}</p>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Contratos cumpridos até o fim: {state.contractsCompleted} · reputação{' '}
        {state.reputation.toFixed(0)} de 100
      </p>
    </Card>
  );
}

/**
 * A carteira inteira, com quem já atende a fábrica e o que falta para os
 * demais. É a régua de progresso da estação: reputação não é um número solto,
 * é a lista de quem atende o seu telefone.
 */
function ClientBaseCard() {
  const { state } = useGame();

  return (
    <Card
      className="mb-5"
      title="Carteira de clientes"
      hint="A base é fixa e cresce com a sua reputação e o seu histórico de contratos cumpridos. Comprador maior pede mais volume, paga melhor e exige mais acabamento."
    >
      <div className="space-y-2">
        {CLIENTS.map((client) => {
          const missing = missingForClient(state, client);
          const liberado = missing.length === 0;
          const relation = relationWith(state, client.clientId);

          return (
            <div
              key={client.clientId}
              className={`rounded-lg border p-3 ${
                liberado
                  ? 'border-slate-700/50 bg-slate-900/50'
                  : 'border-dashed border-slate-700 bg-slate-900/30'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4
                  className={`text-sm font-medium ${liberado ? 'text-slate-100' : 'text-slate-400'}`}
                >
                  {client.name}
                  <span className="ml-2 text-xs font-normal text-slate-500">
                    {SECTOR_LABEL[client.sector]}
                  </span>
                </h4>
                <span className="flex items-center gap-1.5">
                  {relation.contractsDone > 0 && (
                    <Badge tone="emerald">{relation.contractsDone} cumprido(s)</Badge>
                  )}
                  {relation.contractsBroken > 0 && (
                    <Badge tone="rose">{relation.contractsBroken} rompido(s)</Badge>
                  )}
                  <Badge tone={liberado ? 'sky' : 'slate'}>
                    {liberado ? 'atende você' : `reputação ${client.requiresReputation}`}
                  </Badge>
                </span>
              </div>

              <p className="mt-1 text-xs text-slate-400">{client.description}</p>

              <p className="mt-1.5 text-[11px] text-slate-500">
                Porte {client.sizeFactor.toFixed(1)}× · paga{' '}
                {((client.priceFactor - 1) * 100).toFixed(0)}% sobre a tabela · exigência de
                acabamento {client.qualityBias >= 0 ? '+' : ''}
                {client.qualityBias} · trabalha com{' '}
                {client.kinds.map((k) => contractKind(k).name.toLowerCase()).join(', ')}
              </p>

              {!liberado && (
                <p className="mt-1 text-xs text-amber-300">▸ falta {missing.join(' · ')}</p>
              )}
              {liberado && relation.billed > 0 && (
                <p className="mt-1 text-[11px] text-emerald-400/80">
                  Já faturou {formatMoney(relation.billed)} com este comprador
                  {relation.lastDeliveryDay !== null &&
                    ` · última entrega em ${shortDate(relation.lastDeliveryDay)}`}
                  .
                </p>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/** Aviso de que a mesa de contratos está no automático — e com quem. */
function CommercialDeskBanner() {
  const { state } = useGame();
  const ligada = isDelegated(state, 'comercial');
  const rep = delegateFor(state, 'comercial');
  if (!ligada || !rep) return null;

  return (
    <div className="mb-5 rounded-xl border border-emerald-800/60 bg-emerald-950/25 p-3">
      <p className="text-sm text-emerald-200">
        <span className="font-medium">{rep.name}</span> está com a mesa de contratos. Ela assina
        as propostas aprovadas na avaliação comercial. A experiência influencia a negociação de volume e prazo.
      </p>
      <p className="mt-1 text-xs text-emerald-300/70">
        Você continua podendo fechar qualquer proposta manualmente. Para retomar a mesa, desligue a
        delegação de "Mesa de contratos" na estação Equipe.
      </p>
    </div>
  );
}

function ShipmentRow({ shipment }: { shipment: Shipment }) {
  const { state } = useGame();
  const remaining = shipment.arrivesAtHour - state.hour;
  return (
    <Row
      label={`${shipment.kind === 'entrega' ? '⬆' : '⬇'} ${shipment.description}`}
      hint={shipment.kind === 'entrega' ? 'saindo para o cliente' : 'material chegando'}
      value={
        shipment.status === 'em_transito'
          ? remaining<=0?'Doca 1 · aguarda descarga':`chega em ${shortDate(dayOf(shipment.arrivesAtHour))} ${clockLabel(shipment.arrivesAtHour)} (${remaining}h)`
          : `concluído · ${formatMoney(shipment.value)}`
      }
    />
  );
}

export function LogisticsStation({pending=[]}:{pending?:import('../../visual/model').PendingSale[]}={}) {
  const { state, dispatch } = useGame();
  const canContract = isUnlocked(state, 'contratos');
  const canFleet = isUnlocked(state, 'frota');

  const open = state.contracts.filter((c) => c.status === 'aberto');
  const activeContracts = state.contracts.filter((c) => c.status === 'ativo')
    .sort((a, b) => a.nextDueDay - b.nextDueDay);
  const nextDispatch=activeContracts.find(c=>needsDispatch(state,c));
  const engaged = state.contracts.filter((c) => c.status !== 'aberto' && c.status !== 'ativo');
  const inTransit = state.shipments.filter((s) => s.status === 'em_transito');
  const recent = state.shipments.filter((s) => s.status === 'concluido').slice(-8).reverse();

  // A mesa se renova sozinha a cada dia no motor. Aqui só cobrimos o caso de
  // entrar na estação antes do primeiro fechamento, com a mesa ainda vazia.
  //
  // Só na montagem, de propósito. Antes o efeito observava `open.length` e
  // disparava sempre que a lista esvaziava — inclusive logo depois de assinar,
  // que é justamente quando ela deve ficar vazia. O resultado é que fechar
  // negócio parecia não fazer nada: a mesa do dia era regerada idêntica.
  const buscouNaMontagem = useRef(false);
  useEffect(() => {
    if (!canContract || buscouNaMontagem.current) return;
    buscouNaMontagem.current = true;
    if (open.length === 0) dispatch({ type: 'REFRESH_CONTRACTS' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canContract]);

  return (
    <div className="station-paged"><PageTitle
        title="🚚 Logística"
        subtitle="Clientes fixos, caminhões e o rastreio de tudo que está na estrada — o que sai para o cliente e o que vem do fornecedor."
      />
<HorizontalPanels label="Seções do painel" tabs={[{label:"Resumo",content:<><PanelActions actions={[{"tab": "Contratos", "label": "Avaliar contratos"}, {"tab": "Expedição", "label": "Organizar expedição"}]}/><div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Caminhões próprios" value={`${state.vehicles.length}`} />
        <Stat
          label="Clientes fixos"
          value={`${state.contracts.filter((c) => c.status === 'ativo').length}`}
          sub="contratos em andamento"
        />
        <Stat label="Cargas na estrada" value={`${inTransit.length}`} />
        <Stat
          label="Custo de entrega"
          value={state.vehicles.length > 0 ? 'Caminhão próprio' : `${formatMoney(SPOT_FREIGHT_PER_UNIT)} por peça`}
          sub={state.vehicles.length > 0 ? 'sem cobrança por peça' : 'transportadora contratada'}
          tone={state.vehicles.length > 0 ? 'good' : 'warn'}
        />
      </div>{activeContracts[0]&&<p className="panel-summary-note">{nextDispatch?`Próximo despacho em ${shortDate(nextDispatch.nextDueDay)}.`:"Todas as cargas estão em trânsito."} Há {activeContracts.length} {activeContracts.length===1?'contrato em andamento':'contratos em andamento'}.</p>}<PanelActions actions={[{tab:'Em trânsito',label:`Acompanhar ${inTransit.length} ${inTransit.length===1?'carga':'cargas'}`}]} /></>},
{label:"Contratos",content:<>{canContract && (
        <>
          <Card
            className="mb-5"
            title="Clientes querendo comprar"
            hint="Ajuste os termos antes de assinar: o cliente aceita o que couber no seu poder de barganha. Fechar com um dispensa os outros desta rodada, e quem já tem contrato com você não volta à mesa até cumpri-lo."
            action={
              <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'REFRESH_CONTRACTS' })}>
                Buscar novas
              </Button>
            }
          >
            {open.length === 0 ? (
              <Empty>
                A mesa do dia está fechada. Compradores com contrato em andamento não mandam
                proposta nova, e uma rodada só produz um negócio — a próxima chega na virada do
                dia.
              </Empty>
            ) : (
              <ItemCatalog label="Propostas de clientes" items={open.map(contract => ({
                id:contract.id, icon:contract.productId, name:contract.client, notice:'offer-'+contract.id,
                detail:<div tabIndex={-1} data-notice={'offer-'+contract.id}><ProposalCard contract={contract}/></div>
              }))} />
            )}
          </Card>

          <Card className="mb-5" title="Contratos em andamento" hint="As próximas entregas aparecem primeiro.">
            {activeContracts.length === 0 ? (
              <Empty>Nenhum contrato em andamento.</Empty>
            ) : (
              <ItemCatalog label="Acompanhar contratos" items={activeContracts.map(contract => ({
                id:contract.id, icon:contract.productId, name:contract.client,
                status:needsDispatch(state,contract) ? 'Prazo · '+shortDate(contract.nextDueDay) : 'Em trânsito',
                detail:<ContractCard contract={contract}/>
              }))} />
            )}
          </Card>

          <details className="panel-details"><summary>Histórico de contratos encerrados</summary><Card className="mb-5" title="Contratos que você já assinou" hint="Histórico de contratos encerrados. Os ativos estão na seção acima.">
            {engaged.length === 0 ? (
              <Empty>Nenhum contrato encerrado ainda.</Empty>
            ) : (
              <div className="space-y-3">
                {engaged.map((contract) => (
                  <ContractCard key={contract.id} contract={contract} />
                ))}
              </div>
            )}
          </Card>

          </details>
          <details className="panel-details"><summary>Relacionamento e tipos de contrato</summary>
          <CommercialDeskBanner />
          <ClientBaseCard />
          <ContractKindsCard />
          </details>
        </>
      )}{!canContract && <p>Contratos serão liberados pelo roteiro de abertura.</p>}</>},
{label:"Expedição",content:<ExpeditionInventory state={state} pending={pending}/>},
{label:"Entregas",content:<><Card
        className="mb-5"
        title="Com que pressa você entrega"
        hint="Entrega rápida custa mais caro e evita multa; entrega lenta economiza e aumenta o risco."
      >
        <div className="flex flex-wrap gap-2">
          {(['baixa', 'media', 'alta'] as const).map((priority) => (
            <Button
              key={priority}
              variant={state.strategy.deliveryPriority === priority ? 'primary' : 'ghost'}
              onClick={() => dispatch({ type: 'SET_STRATEGY', patch: { deliveryPriority: priority } })}
            >
              {priority === 'baixa' ? 'Baixa · 40h' : priority === 'media' ? 'Média · 24h' : 'Alta · 12h'}
            </Button>
          ))}
        </div>
      </Card></>},
{label:"Frota",content:<><Card className="mb-5" title="Empilhadeiras" hint="Suspender o equipamento mantém as tarefas na fila até a reativação.">
        {(['gas','electric'] as const).map(kind=>{
          const enabled=state.forklifts?.[kind]!==false;
          return <div key={kind} className="flex items-center justify-between gap-3 py-2">
            <span><ItemIcon id={kind==='gas'?'empilhadeira-gas':'empilhadeira-eletrica'} size={36} />{kind==='gas'?'A gás · recebimento':'Elétrica · produção e separação'}</span>
            <Button size="sm" variant={enabled?'ghost':'primary'} onClick={()=>dispatch({type:'SET_FORKLIFT',kind,enabled:!enabled})}>{enabled?'Suspender':'Reativar'}</Button>
          </div>;
        })}
      </Card><Card
        className="mb-5"
        title={<><ItemIcon id="caminhao" size={32}/>Caminhões</>}
        hint="Sem caminhão disponível, a expedição usa frete terceirizado."
        action={
          canFleet ? (
            <Button
              disabled={state.cash < VEHICLE_PRICE}
              onClick={() => dispatch({ type: 'BUY_VEHICLE' })}
            >
              Comprar caminhão · {formatMoney(VEHICLE_PRICE)}
            </Button>
          ) : undefined
        }
      >
        {state.vehicles.length === 0 ? (
          <Empty>
            {canFleet
              ? 'Nenhum caminhão. As entregas saem por transportadora, cobrada por peça.'
              : 'A compra de caminhão é liberada mais adiante no roteiro.'}
          </Empty>
        ) : (
          <div className="space-y-3">
            {state.vehicles.map((vehicle) => (
              <div key={vehicle.id} className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-medium text-slate-100"><ItemIcon id={'caminhao'} size={36} />{vehicle.name}</h4>
                    <p className="text-xs text-slate-400">
                      Leva {vehicle.capacity} peças por viagem · custa{' '}
                      {formatMoney(vehicle.costPerDay)} por dia, rodando ou parado
                    </p>
                  </div>
                  <Badge tone={vehicle.status === 'disponivel' ? 'emerald' : 'amber'}>
                    {VEHICLE_LABEL[vehicle.status] ?? vehicle.status}
                  </Badge>
                </div>
                <div className="mt-2">
                  <Bar
                    label="Estado do caminhão"
                    value={vehicle.condition}
                    display={`${vehicle.condition.toFixed(0)}%`}
                  />
                </div>
                <div className="mt-3 flex justify-end">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => dispatch({ type: 'SERVICE_VEHICLE', vehicleId: vehicle.id })}
                  >
                    Revisar · {formatMoney(900 + (100 - vehicle.condition) * 26)}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card></>},
{label:"Em trânsito",content:<><Card
        className="mb-5"
        title="Na estrada agora"
        hint="Peças indo para o cliente e material vindo do fornecedor, com hora de chegada."
      >
        {inTransit.length === 0 ? (
          <Empty>Nada na estrada. Peças prontas no depósito: {formatInt(finishedTotal(state))}.</Empty>
        ) : (
          inTransit.map((s) => <ShipmentRow key={s.id} shipment={s} />)
        )}
      </Card></>},
{label:"Histórico",content:<><Card title="O que já chegou">
        {recent.length === 0 ? (
          <Empty>Nenhuma carga entregue ainda.</Empty>
        ) : (
          recent.map((s) => <ShipmentRow key={s.id} shipment={s} />)
        )}
      </Card></>}]}/></div>
  );
}
