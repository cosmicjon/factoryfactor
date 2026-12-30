import { ItemIcon } from '../ui/ItemIcon';
import { HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';
import { CAMPAIGNS, campaign as campaignById } from '../../game/content';
import { useGame } from '../../game/context';
import { activeProducts, demandFor, formatMoney, marketingBoost, roleCount } from '../../game/selectors';
import { Badge, Bar, Button, Card, Empty, PageTitle, Slider, Stat } from '../ui/kit';

export function MarketingPanel() {
  const { state, dispatch } = useGame();
  const boost = marketingBoost(state);
  const products = activeProducts(state);
  const demand = products.reduce((s, p) => s + demandFor(state, p), 0);
  const sellers = roleCount(state, 'vendedor');

  return (
    <div className="station-paged">
      <PageTitle
        title="📣 Marketing & Publicidade"
        subtitle="Fábrica nova não tem marca. Verba e campanhas elevam a demanda — e só valem a pena se houver capacidade para atendê-la."
      />

      <HorizontalPanels label="Marketing" tabs={[
        {label:'Orçamento',content:<><PanelActions actions={[{tab:'Campanhas',label:'Comparar campanhas'},{tab:'Em andamento',label:'Acompanhar campanhas'}]}/>      <Card
        className="mb-5"
        title="Verba de marketing"
        hint="O custo diário é 1/30 da maior verba mensal usada no dia. Reduzir a verba não cancela o custo já assumido."
      >
        <Slider
          label="Verba mensal"
          min={0}
          max={30000}
          step={500}
          value={state.marketingBudget}
          display={`${formatMoney(state.marketingBudget)}/mês · ${formatMoney(state.marketingBudget/30)}/dia`}
          onChange={(value) => dispatch({ type: 'SET_MARKETING_BUDGET', value })}
        />
        {state.marketingBudget === 0 && (
          <p className="mt-3 text-xs text-slate-500">
            Sem verba alocada. Comece pequeno: o retorno só aparece se a fábrica der conta do
            volume extra.
          </p>
        )}
      </Card>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Verba mensal"
          value={formatMoney(state.marketingBudget)}
          sub={`${formatMoney(state.marketingBudget / 30)} por dia`}
        />
        <Stat
          label="Impulso em demanda"
          value={`+${(boost * 100).toFixed(0)}%`}
          tone={boost > 0 ? 'good' : 'warn'}
          sub={`${state.activeCampaigns.length} campanha(s) no ar`}
        />
        <Stat label="Demanda atual" value={`${demand.toFixed(0)} u/dia`} />
        <Stat
          label="Equipe comercial"
          value={`${sellers}`}
          sub={sellers > 0 ? `+${Math.min(sellers * 12, 36)}% de demanda` : 'nenhum representante'}
        />
      </div>

</>},
        {label:'Campanhas',content:<>      <Card title="Campanhas disponíveis" hint="Custo pago à vista; o efeito dura enquanto a campanha estiver no ar.">
        <div className="space-y-3">
          {CAMPAIGNS.map((model) => {
            const running = state.activeCampaigns.some((c) => c.campaignId === model.campaignId);
            return (
              <div key={model.campaignId} className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-medium text-slate-100"><ItemIcon id={model.campaignId} size={36} />{model.name}</h4>
                    <p className="mt-0.5 text-xs text-slate-400">{model.description}</p>
                  </div>
                  <Badge tone="sky">{model.channel}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-400">
                    {formatMoney(model.cost)} · +{(model.demandBoost * 100).toFixed(0)}% por{' '}
                    {model.durationDays} dias
                  </span>
                  <Button
                    size="sm"
                    disabled={running || state.cash < model.cost}
                    onClick={() => dispatch({ type: 'START_CAMPAIGN', campaignId: model.campaignId })}
                  >
                    {running ? 'No ar' : 'Veicular'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
</>},
        {label:'Em andamento',content:<>      <Card className="mb-5" title="Campanhas no ar">
        {state.activeCampaigns.length === 0 ? (
          <Empty>Nenhuma campanha ativa.</Empty>
        ) : (
          <div className="space-y-3">
            {state.activeCampaigns.map((active) => {
              const model = campaignById(active.campaignId);
              if (!model) return null;
              return (
                <div key={active.campaignId} className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-medium text-slate-100"><ItemIcon id={model.campaignId} size={36} />{model.name}</h4>
                    <Badge tone="amber">{active.daysRemaining} dia(s) restante(s)</Badge>
                  </div>
                  <div className="mt-2">
                    <Bar
                      label="Veiculação"
                      value={model.durationDays - active.daysRemaining}
                      max={model.durationDays}
                      display={`+${(model.demandBoost * 100).toFixed(0)}% de demanda`}
                      tone="amber"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

</>}
      ]}/>
    </div>
  );
}
