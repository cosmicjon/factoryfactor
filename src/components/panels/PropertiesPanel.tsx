import { HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';
import { useState } from 'react';

import { shortDate } from '../../game/calendar';
import { useGame } from '../../game/context';
import { installmentFor } from '../../game/finance';
import {
  DOWN_PAYMENT,
  MARKET_PROPERTIES,
  PROPERTY_CREDIT_DAY,
  PROPERTY_RATE,
  PROPERTY_TERMS,
  SIZE_LABEL,
  TENURE_LABEL,
  downPaymentFor,
  financedAmount,
  logisticsProfile,
  machineSlots,
  missingForPropertyCredit,
  monthlyRent,
  occupies,
  propertyCapacity,
  propertyModel,
  regionFootprint,
  rentDeposit,
  type PropertyModel,
} from '../../game/properties';
import { REGIONS, regionModel } from '../../game/regions';
import { canRelease, dayOf, formatInt, formatMoney, storageUsed } from '../../game/selectors';
import type { Property } from '../../game/types';
import { Badge, Bar, Button, Card, Empty, PageTitle, Row, Stat } from '../ui/kit';

const REGION_TONE: Record<string, 'violet' | 'sky' | 'emerald'> = {
  metropole: 'violet',
  interior: 'sky',
  rural: 'emerald',
};

/**
 * O mapa. Três regiões, e o que cada uma cobra em dinheiro e devolve em tempo.
 * A operação não fica "numa" região: ela se espalha, e o desempenho logístico é
 * a média das unidades ponderada pelo tamanho de cada uma.
 */
function RegionMap() {
  const { state } = useGame();
  const footprint = regionFootprint(state);
  const perfil = logisticsProfile(state);
  const dominante = regionModel(perfil.dominant);

  return (
    <Card
      className="mb-5"
      title="Onde a fábrica está"
      hint="A região decide quanto tempo a carga leva para chegar ao cliente e quanto o material demora para chegar a você. Metro quadrado barato e prazo curto não moram no mesmo lugar."
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Entrega ao cliente"
          value={`${perfil.deliveryFactor.toFixed(2)}×`}
          sub={
            perfil.deliveryFactor < 1
              ? `${((1 - perfil.deliveryFactor) * 100).toFixed(0)}% mais rápida que a referência`
              : perfil.deliveryFactor > 1
                ? `${((perfil.deliveryFactor - 1) * 100).toFixed(0)}% mais lenta que a referência`
                : 'no padrão de referência'
          }
          tone={perfil.deliveryFactor <= 1 ? 'good' : 'warn'}
        />
        <Stat
          label="Chegada de material"
          value={`${perfil.supplyFactor.toFixed(2)}×`}
          sub="multiplica o prazo do fornecedor"
          tone={perfil.supplyFactor <= 1 ? 'good' : 'warn'}
        />
        <Stat
          label="Frete por peça"
          value={`${perfil.freightFactor.toFixed(2)}×`}
          sub="quando não há caminhão próprio"
          tone={perfil.freightFactor <= 1 ? 'good' : 'warn'}
        />
      </div>

      <p className="mb-3 text-xs text-slate-400">
        A operação é predominantemente de <strong className="text-slate-200">{dominante.name}</strong> —{' '}
        {dominante.logistics}.
      </p>

      <div className="space-y-2">
        {REGIONS.map((region) => {
          const dados = footprint.find((f) => f.region === region.regionId);
          const presente = (dados?.units ?? 0) > 0;

          return (
            <div
              key={region.regionId}
              className={`rounded-lg border p-3 ${
                presente
                  ? 'border-slate-600 bg-slate-900/60'
                  : 'border-dashed border-slate-700 bg-slate-900/30'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className={`text-sm font-medium ${presente ? 'text-slate-100' : 'text-slate-400'}`}>
                  {region.name}
                </h4>
                <Badge tone={presente ? REGION_TONE[region.regionId] : 'slate'}>
                  {presente
                    ? `${dados?.units} unidade(s) · ${formatInt(dados?.capacity ?? 0)} pontos`
                    : 'sem unidade'}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-slate-400">{region.description}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Logística: {region.logistics} · metro quadrado{' '}
                {region.priceFactor === 1
                  ? 'na referência'
                  : region.priceFactor > 1
                    ? `${region.priceFactor.toFixed(1)}× mais caro`
                    : `${(1 / region.priceFactor).toFixed(1)}× mais barato`}
              </p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/** Uma unidade que a fábrica ocupa hoje. */
function UnitCard({ unit, onLocateUnit }: { unit: Property; onLocateUnit?: (id: string) => void }) {
  const { state, dispatch } = useGame();
  const model = propertyModel(unit.propertyId);
  const region = regionModel(model.region);
  const loan = unit.loanId ? state.loans.find((l) => l.id === unit.loanId) : null;
  const impedimento = canRelease(state, unit);

  return (
    <div className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-medium text-slate-100">{model.name}</h4>
          <p className="text-xs text-slate-400">
            {region.name} · porte {SIZE_LABEL[model.size].toLowerCase()} · ocupada desde{' '}
            {shortDate(unit.acquiredDay)}
          </p>
        </div>
        <Badge
          tone={
            unit.tenure === 'alugado' ? 'amber' : unit.tenure === 'financiado' ? 'sky' : 'emerald'
          }
        >
          {TENURE_LABEL[unit.tenure]}
        </Badge>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400 sm:grid-cols-4">
        <span>{formatInt(model.capacity)} pontos de armazenagem</span>
        <span>{model.machineSlots} vaga(s) de máquina</span>
        <span>
          {unit.tenure === 'alugado'
            ? `${formatMoney(model.monthlyRent)}/mês`
            : unit.tenure === 'financiado' && loan
              ? `parcela ${formatMoney(loan.installment)}`
              : 'sem custo mensal'}
        </span>
        <span>{region.short}</span>
      </div>

      {unit.tenure === 'financiado' && loan && (
        <div className="mt-2">
          <Bar
            label="Financiamento"
            value={loan.installmentsPaid}
            max={loan.termMonths}
            display={`${loan.installmentsPaid} de ${loan.termMonths} parcelas · saldo ${formatMoney(loan.outstanding)}`}
            tone="blue"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Ao quitar, a unidade passa a ser da fábrica e a parcela some.
          </p>
        </div>
      )}

      {onLocateUnit && <div className="mt-3"><Button size="sm" variant="ghost" onClick={() => onLocateUnit(unit.id)}>Localizar planta</Button></div>}

      {unit.tenure === 'alugado' && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">{impedimento ?? 'Pode ser devolvido.'}</span>
          <Button
            size="sm"
            variant="ghost"
            disabled={impedimento !== null}
            title={impedimento ?? 'Encerra a locação e a mensalidade.'}
            onClick={() => dispatch({ type: 'RELEASE_PROPERTY', unitId: unit.id })}
          >
            Devolver
          </Button>
        </div>
      )}
    </div>
  );
}

/** Um imóvel do mercado, com as três formas de entrar nele. */
function MarketCard({ model }: { model: PropertyModel }) {
  const { state, dispatch } = useGame();
  const [term, setTerm] = useState(PROPERTY_TERMS[0]);

  const region = regionModel(model.region);
  const ocupado = occupies(state, model.propertyId);
  const caucao = rentDeposit(model);
  const entrada = downPaymentFor(model);
  const parcela = installmentFor(financedAmount(model), PROPERTY_RATE, term);
  const faltaCredito = missingForPropertyCredit(state);

  return (
    <div
      className={`rounded-lg border p-3 ${
        ocupado ? 'border-emerald-800/60 bg-emerald-950/20' : 'border-slate-700/50 bg-slate-900/50'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-medium text-slate-100">{model.name}</h4>
          <p className="text-xs text-slate-400">
            {region.name} · porte {SIZE_LABEL[model.size].toLowerCase()}
          </p>
        </div>
        <span className="flex items-center gap-1.5">
          <Badge tone={REGION_TONE[model.region]}>{region.short}</Badge>
          {ocupado && <Badge tone="emerald">já é sua</Badge>}
        </span>
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{model.description}</p>

      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400 sm:grid-cols-4">
        <span>{formatInt(model.capacity)} pontos</span>
        <span>{model.machineSlots} vaga(s) de máquina</span>
        <span>{formatMoney(model.monthlyRent)}/mês de aluguel</span>
        <span>{formatMoney(model.price)} à vista</span>
      </div>

      {!ocupado && (
        <details className="panel-details"><summary>Alugar, financiar ou comprar</summary><div className="mt-3 grid gap-2 md:grid-cols-3">
          {/* Locação */}
          <div className="rounded-md border border-slate-700/60 bg-slate-900/60 p-2.5">
            <p className="text-xs font-medium text-slate-200">Alugar</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
              {formatMoney(model.monthlyRent)} por mês. Caução de {formatMoney(caucao)} na
              assinatura. Entra rápido e nunca vira seu.
            </p>
            <div className="mt-2">
              <Button
                size="sm"
                variant="ghost"
                disabled={state.cash < caucao}
                title={state.cash < caucao ? 'Caixa insuficiente para a caução' : undefined}
                onClick={() => dispatch({ type: 'RENT_PROPERTY', propertyId: model.propertyId })}
              >
                Alugar · {formatMoney(caucao)}
              </Button>
            </div>
          </div>

          {/* Financiamento */}
          <div className="rounded-md border border-slate-700/60 bg-slate-900/60 p-2.5">
            <p className="text-xs font-medium text-slate-200">Financiar</p>
            {faltaCredito.length > 0 ? (
              <p className="mt-0.5 text-[11px] leading-relaxed text-amber-300">
                Abre com {PROPERTY_CREDIT_DAY} dias de operação — falta {faltaCredito.join(' · ')}.
              </p>
            ) : (
              <>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                  {(DOWN_PAYMENT * 100).toFixed(0)}% de entrada ({formatMoney(entrada)}) e{' '}
                  {term} parcelas de {formatMoney(parcela)} a{' '}
                  {(PROPERTY_RATE * 100).toFixed(1)}% ao mês.
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {PROPERTY_TERMS.map((option) => (
                    <Button
                      key={option}
                      size="sm"
                      variant={term === option ? 'primary' : 'ghost'}
                      onClick={() => setTerm(option)}
                    >
                      {option}m
                    </Button>
                  ))}
                </div>
                <div className="mt-2">
                  <Button
                    size="sm"
                    disabled={state.cash < entrada}
                    title={state.cash < entrada ? 'Caixa insuficiente para a entrada' : undefined}
                    onClick={() =>
                      dispatch({
                        type: 'FINANCE_PROPERTY',
                        propertyId: model.propertyId,
                        termMonths: term,
                      })
                    }
                  >
                    Financiar · {formatMoney(entrada)}
                  </Button>
                </div>
              </>
            )}
          </div>

          {/* Aquisição */}
          <div className="rounded-md border border-slate-700/60 bg-slate-900/60 p-2.5">
            <p className="text-xs font-medium text-slate-200">Comprar</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
              {formatMoney(model.price)} à vista. Depois disso, nem aluguel nem parcela — só o
              imóvel no patrimônio da empresa.
            </p>
            <div className="mt-2">
              <Button
                size="sm"
                variant="ghost"
                disabled={state.cash < model.price}
                title={state.cash < model.price ? 'Caixa insuficiente' : undefined}
                onClick={() => dispatch({ type: 'BUY_PROPERTY', propertyId: model.propertyId })}
              >
                Comprar
              </Button>
            </div>
          </div>
        </div></details>
      )}
    </div>
  );
}

export function PropertiesPanel({ onLocateUnit }: { onLocateUnit?: (id: string) => void } = {}) {
  const { state } = useGame();
  const [regiao, setRegiao] = useState<'todas' | string>('todas');

  const capacidade = propertyCapacity(state) + (state.storageExpansion ?? 0);
  const usado = storageUsed(state);
  const vagas = machineSlots(state);
  const aluguel = monthlyRent(state);
  const dia = dayOf(state.hour);

  const mercado = MARKET_PROPERTIES.filter(
    (m) => regiao === 'todas' || m.region === regiao,
  );

  return (
    <div className="station-paged">
      <PageTitle
        title="🏢 Imóveis"
        subtitle="A unidade de operação e as filiais. O imóvel é o que dá espaço de depósito, vaga de máquina e o endereço de onde a carga sai — e cada região cobra por isso de um jeito."
      />

      <HorizontalPanels label="Imóveis" tabs={[
        {label:'Resumo',content:<><PanelActions actions={[{tab:'Unidades',label:'Gerenciar plantas'},{tab:'Ofertas',label:'Comparar imóveis'}]}/>      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Unidades"
          value={`${state.properties.length}`}
          sub={state.properties.length === 1 ? 'só a matriz' : 'matriz e filiais'}
        />
        <Stat
          label="Armazenagem"
          value={`${formatInt(usado)} / ${formatInt(capacidade)}`}
          sub={`${((usado / Math.max(1, capacidade)) * 100).toFixed(0)}% ocupado`}
          tone={usado / Math.max(1, capacidade) > 0.9 ? 'bad' : 'good'}
        />
        <Stat
          label="Vagas de máquina"
          value={`${state.equipment.length} de ${vagas}`}
          sub={state.equipment.length >= vagas ? 'sem vaga livre' : 'há vaga no chão'}
          tone={state.equipment.length >= vagas ? 'warn' : 'good'}
        />
        <Stat
          label="Aluguel mensal"
          value={formatMoney(aluguel)}
          sub={aluguel > 0 ? 'cobrado por dia no fechamento' : 'nenhuma unidade locada'}
          tone={aluguel > 0 ? 'warn' : 'good'}
        />
      </div>

</>},
        {label:'Unidades',content:<>      <Card
        className="mb-5"
        title="Suas unidades"
        hint="Cada unidade soma armazenagem e vagas de máquina. A logística da operação é a média delas, ponderada pelo tamanho."
      >
        {state.properties.length === 0 ? (
          <Empty>Nenhuma unidade — a fábrica não tem onde operar.</Empty>
        ) : (
          <div className="space-y-3">
            {state.properties.map((unit) => (
              <UnitCard key={unit.id} unit={unit} onLocateUnit={onLocateUnit} />
            ))}
          </div>
        )}

        <div className="mt-3 border-t border-slate-700/40 pt-3">
          <Row
            label="Ampliações internas já feitas"
            hint="mezanino e porta-paletes, na estação Estoque"
            value={`${formatInt(state.storageExpansion ?? 0)} pontos`}
          />
        </div>
      </Card>

</>},
        {label:'Ofertas',content:<>      <Card
        title="Mercado imobiliário"
        hint="Três formas de entrar em cada imóvel: alugar (mensalidade), financiar (entrada e parcela, com 90 dias de operação) ou comprar à vista."
        action={
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant={regiao === 'todas' ? 'primary' : 'ghost'}
              onClick={() => setRegiao('todas')}
            >
              Todas
            </Button>
            {REGIONS.map((r) => (
              <Button
                key={r.regionId}
                size="sm"
                variant={regiao === r.regionId ? 'primary' : 'ghost'}
                onClick={() => setRegiao(r.regionId)}
              >
                {r.short}
              </Button>
            ))}
          </div>
        }
      >
        {dia < PROPERTY_CREDIT_DAY && (
          <p className="mb-3 rounded-md bg-slate-900/60 px-3 py-2 text-xs text-slate-400">
            O financiamento imobiliário abre com {PROPERTY_CREDIT_DAY} dias de operação — faltam{' '}
            {PROPERTY_CREDIT_DAY - dia}. Até lá, alugar é o caminho de quem não tem o valor à vista.
          </p>
        )}

        <div className="space-y-3">
          {mercado.map((model) => (
            <MarketCard key={model.propertyId} model={model} />
          ))}
        </div>
      </Card>
</>},
        {label:'Regiões',content:<RegionMap/>}
      ]}/>
    </div>
  );
}
