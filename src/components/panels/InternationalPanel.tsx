import {shortDate} from '../../game/calendar'
import { ItemIcon } from '../ui/ItemIcon';
import { HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';
import { MARKETS, market as marketById } from '../../game/content';
import { useGame } from '../../game/context';
import { activeProducts, demandFor, formatMoney } from '../../game/selectors';
import { Badge, Bar, Button, Card, Empty, PageTitle, Row, Stat } from '../ui/kit';

export function InternationalPanel() {
  const { state, dispatch } = useGame();

  const localDemand = activeProducts(state).reduce((s, p) => s + demandFor(state, p), 0);
  const avgOutput =
    state.history.length > 0
      ? state.history.slice(-3).reduce((s, h) => s + h.produced, 0) /
        Math.min(3, state.history.length)
      : 0;

  return (
    <div className="station-paged">
      <PageTitle
        title="🌍 Expansão Internacional"
        subtitle="A operação começa e continua no Brasil. Exportar exige reputação construída e volume comprovado — não só caixa."
      />

      <HorizontalPanels label="Mercados internacionais" tabs={[
        {label:'Resumo',content:<><PanelActions actions={[{tab:'Oportunidades',label:'Comparar mercados'},{tab:'Operações',label:'Ver mercados ativos'}]}/>      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Mercados ativos" value={`${1 + state.activeMarkets.length}`} sub="incluindo o Brasil" />
        <Stat
          label="Reputação"
          value={`${state.reputation.toFixed(0)} / 100`}
          tone={state.reputation >= 55 ? 'good' : 'warn'}
        />
        <Stat
          label="Produção média (3 dias)"
          value={`${avgOutput.toFixed(0)} u/dia`}
          sub={avgOutput === 0 ? 'sem histórico ainda' : undefined}
        />
        <Stat label="Demanda local" value={`${localDemand.toFixed(0)} u/dia`} />
      </div>

</>},
        {label:'Oportunidades',content:<>      <Card title="Oportunidades de expansão" hint="Os requisitos são verificados no momento da decisão.">
        <div className="space-y-3">
          {MARKETS.map((model) => {
            const active = state.activeMarkets.some((m) => m.marketId === model.marketId);
            const repOk = state.reputation >= model.requiresReputation;
            const outputOk = avgOutput >= model.requiresDailyOutput;
            const cashOk = state.cash >= model.entryCost;
            const ready = repOk && outputOk && cashOk;

            return (
              <div
                key={model.marketId}
                className={`rounded-lg border p-3 ${
                  active ? 'border-emerald-800/60 bg-emerald-950/25' : 'border-slate-700/50 bg-slate-900/50'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="flex items-center gap-2 text-sm font-medium text-slate-100">
                      <ItemIcon id={model.marketId} size={36} /> {model.name}
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-400">{model.description}</p>
                  </div>
                  {active ? <Badge tone="emerald">ativo</Badge> : <Badge>{formatMoney(model.entryCost)}</Badge>}
                </div>

                {!active && (
                  <>
                    <div className="mt-3 space-y-2">
                      <Bar
                        label={`Reputação (mínimo ${model.requiresReputation})`}
                        value={state.reputation}
                        max={model.requiresReputation}
                        display={`${state.reputation.toFixed(0)} / ${model.requiresReputation}`}
                        tone={repOk ? 'green' : 'rose'}
                      />
                      <Bar
                        label={`Produção média (mínimo ${model.requiresDailyOutput} u/dia)`}
                        value={avgOutput}
                        max={model.requiresDailyOutput}
                        display={`${avgOutput.toFixed(0)} / ${model.requiresDailyOutput}`}
                        tone={outputOk ? 'green' : 'rose'}
                      />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">
                        Operação {formatMoney(model.dailyCost)}/dia · margem{' '}
                        {(model.margin * 100).toFixed(0)}% · demanda {model.demand} u/dia
                      </span>
                      <Button
                        size="sm"
                        disabled={!ready}
                        title={
                          ready
                            ? undefined
                            : !cashOk
                              ? 'Caixa insuficiente'
                              : !repOk
                                ? 'Reputação abaixo do exigido'
                                : 'Volume de produção abaixo do exigido'
                        }
                        onClick={() => dispatch({ type: 'ENTER_MARKET', marketId: model.marketId })}
                      >
                        Expandir
                      </Button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
        {state.history.length === 0 && (
          <Empty>
            Nenhum dia encerrado ainda: a produção média só passa a contar depois do primeiro
            fechamento diário.
          </Empty>
        )}
      </Card>
</>},
        {label:'Operações',content:<>      <Card className="mb-5" title="Mercado de origem">
        <div className="rounded-lg border border-emerald-800/50 bg-emerald-950/25 p-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-2 text-sm font-medium text-slate-100">
              <span className="text-xl">🇧🇷</span> Brasil — mercado local
            </h4>
            <Badge tone="emerald">ativo</Badge>
          </div>
          <div className="mt-3">
            <Row label="Demanda estimada" value={`${localDemand.toFixed(0)} u/dia`} />
            <Row label="Produtos em linha" value={`${activeProducts(state).length}`} />
            <Row label="Reputação no mercado" value={`${state.reputation.toFixed(0)} / 100`} />
          </div>
        </div>
      </Card>

      {state.activeMarkets.length > 0 && (
        <Card className="mb-5" title="Operações no exterior">
          <div className="space-y-3">
            {state.activeMarkets.map((active) => {
              const model = marketById(active.marketId);
              if (!model) return null;
              return (
                <div key={active.marketId} className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="flex items-center gap-2 text-sm font-medium text-slate-100">
                      <ItemIcon id={model.marketId} size={36} /> {model.name}
                    </h4>
                    <Badge tone="sky">desde {shortDate(active.enteredDay)}</Badge>
                  </div>
                  <div className="mt-2">
                    <Row label="Demanda adicional" value={`${model.demand} u/dia`} />
                    <Row label="Custo de operação" value={`${formatMoney(model.dailyCost)}/dia`} />
                    <Row label="Margem do mercado" value={`${(model.margin * 100).toFixed(0)}%`} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

</>}
      ]}/>
    </div>
  );
}
