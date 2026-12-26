import { ItemIcon } from '../ui/ItemIcon';
import { HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';
import { INITIATIVES, initiative as initiativeById } from '../../game/content';
import { useGame } from '../../game/context';
import { averageMorale, formatMoney } from '../../game/selectors';
import { Badge, Bar, Button, Card, Empty, PageTitle, Row, Stat } from '../ui/kit';

function classify(index: number): { label: string; tone: 'good' | 'warn' | 'bad' } {
  if (index >= 70) return { label: 'Referência no setor', tone: 'good' };
  if (index >= 45) return { label: 'Em evolução', tone: 'warn' };
  return { label: 'Básico — só o mínimo legal', tone: 'bad' };
}

export function SustainabilityPanel() {
  const { state, dispatch } = useGame();
  const rating = classify(state.sustainability);

  return (
    <div className="station-paged">
      <PageTitle
        title="🌱 Sustentabilidade & Responsabilidade Social"
        subtitle="A fábrica parte do patamar mínimo. Cada iniciativa leva dias para ser implantada e só rende efeito proporcional ao progresso."
      />

      <HorizontalPanels label="Sustentabilidade" tabs={[
        {label:'Resumo',content:<><PanelActions actions={[{tab:'Iniciativas',label:'Comparar iniciativas'},{tab:'Progresso',label:'Acompanhar implantação'}]}/>      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Índice de sustentabilidade"
          value={`${state.sustainability.toFixed(0)} / 100`}
          sub={rating.label}
          tone={rating.tone}
        />
        <Stat
          label="Reputação"
          value={`${state.reputation.toFixed(0)} / 100`}
          sub="pré-requisito para exportar"
          tone={state.reputation >= 55 ? 'good' : 'warn'}
        />
        <Stat
          label="Moral da equipe"
          value={state.employees.length > 0 ? `${averageMorale(state).toFixed(0)}%` : '—'}
        />
        <Stat
          label="Iniciativas"
          value={`${state.activeInitiatives.length} de ${INITIATIVES.length}`}
        />
      </div>

</>},
        {label:'Iniciativas',content:<>      <Card title="Iniciativas disponíveis" hint="Investimento à vista, implantação gradual, efeito proporcional ao progresso.">
        <div className="space-y-3">
          {INITIATIVES.map((model) => {
            const running = state.activeInitiatives.some((i) => i.initiativeId === model.initiativeId);
            return (
              <div key={model.initiativeId} className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-medium text-slate-100"><ItemIcon id={model.initiativeId} size={36} />{model.name}</h4>
                    <p className="mt-0.5 text-xs text-slate-400">{model.description}</p>
                  </div>
                  <Badge tone={model.type === 'Social' ? 'violet' : 'emerald'}>{model.type}</Badge>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400 sm:grid-cols-4">
                  <span>+{model.sustainability} de índice</span>
                  <span>+{model.reputation} de reputação</span>
                  <span>{model.implementationDays} dias</span>
                  <span>
                    {model.dailyCost > 0 ? `${formatMoney(model.dailyCost)}/dia` : 'sem custeio'}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-200">{formatMoney(model.cost)}</span>
                  <Button
                    size="sm"
                    disabled={running || state.cash < model.cost}
                    onClick={() =>
                      dispatch({ type: 'START_INITIATIVE', initiativeId: model.initiativeId })
                    }
                  >
                    {running ? 'Em implantação' : 'Implantar'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
</>},
        {label:'Progresso',content:<>      <Card className="mb-5" title="Iniciativas em implantação">
        {state.activeInitiatives.length === 0 ? (
          <Empty>Nenhuma iniciativa em andamento.</Empty>
        ) : (
          <div className="space-y-3">
            {state.activeInitiatives.map((active) => {
              const model = initiativeById(active.initiativeId);
              if (!model) return null;
              const done = active.progress >= 100;
              return (
                <div
                  key={active.initiativeId}
                  className={`rounded-lg border p-3 ${
                    done ? 'border-emerald-800/60 bg-emerald-950/25' : 'border-slate-700/50 bg-slate-900/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-medium text-slate-100"><ItemIcon id={model.initiativeId} size={36} />{model.name}</h4>
                    <Badge tone={done ? 'emerald' : 'amber'}>
                      {done ? 'implantada' : `${active.progress.toFixed(0)}%`}
                    </Badge>
                  </div>
                  <div className="mt-2">
                    <Bar
                      label="Implantação"
                      value={active.progress}
                      display={`+${((model.sustainability * active.progress) / 100).toFixed(0)} de índice`}
                      tone={done ? 'green' : 'amber'}
                    />
                  </div>
                  {model.dailyCost > 0 && (
                    <p className="mt-2 text-xs text-slate-500">
                      Custeio {formatMoney(model.dailyCost)}/dia
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

</>},
        {label:'Índice',content:<>      <Card className="mb-5" title="Posição atual">
        <Bar
          label="Índice de sustentabilidade"
          value={state.sustainability}
          display={`${state.sustainability.toFixed(0)} / 100`}
          tone={rating.tone === 'good' ? 'green' : rating.tone === 'warn' ? 'amber' : 'rose'}
        />
        <div className="mt-3">
          <Row label="Base mínima da operação" value="28 pontos" />
          <Row
            label="Contribuição das iniciativas"
            value={`${Math.max(0, state.sustainability - 28).toFixed(0)} pontos`}
          />
        </div>
      </Card>

</>}
      ]}/>
    </div>
  );
}
