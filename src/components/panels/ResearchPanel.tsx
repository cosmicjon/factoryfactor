import { ProcessPanel } from './ProcessPanel';
import { ItemIcon } from '../ui/ItemIcon';
import { HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';

import {
  PRODUCT_BLUEPRINTS,
  PRODUCT_FAMILIES,
  blueprint,
  blueprintsOfFamily,
  missingForBlueprint,
} from '../../game/blueprints';
import { TECHNOLOGIES, itemModel, technology } from '../../game/content';
import { useGame } from '../../game/context';
import { formatMoney, roleCount } from '../../game/selectors';
import type { ProductBlueprint } from '../../game/types';
import { Badge, Bar, Button, Card, Empty, PageTitle, Row, Stat } from '../ui/kit';

import { LAB_COST } from '../../game/content';


/**
 * Um projeto de produto. Diferente da tecnologia — que melhora o que já existe —
 * este cria uma peça nova no catálogo, com lista técnica e preço próprios.
 */
function BlueprintCard({ bp }: { bp: ProductBlueprint }) {
  const { state, dispatch } = useGame();

  const done = state.completedBlueprints.includes(bp.blueprintId);
  const running = state.research?.kind === 'produto' && state.research.techId === bp.blueprintId;
  const missing = missingForBlueprint(state, bp);
  const affordable = state.researchPoints >= bp.cost;
  const ocupado = state.research !== null;

  const material = bp.bom.reduce((sum, line) => sum + line.qty * itemModel(line.itemId).unitCost, 0);
  const margem = bp.referencePrice > 0 ? (bp.referencePrice - material) / bp.referencePrice : 0;

  return (
    <div
      className={`rounded-lg border p-3 ${
        done
          ? 'border-emerald-800/60 bg-emerald-950/25'
          : missing.length > 0
            ? 'border-dashed border-slate-700 bg-slate-900/30'
            : 'border-slate-700/50 bg-slate-900/50'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-medium text-slate-100">
            <ItemIcon id={bp.blueprintId} size={36} />{bp.name} <span className="text-xs text-slate-400">({bp.sku})</span>
          </h4>
          <p className="mt-0.5 text-xs text-slate-400">{bp.description}</p>
        </div>
        {done ? (
          <Badge tone="emerald">no catálogo</Badge>
        ) : running ? (
          <Badge tone="amber">na prancheta</Badge>
        ) : (
          <Badge tone="sky">custa {bp.cost} pontos</Badge>
        )}
      </div>

      <p className="mt-2 text-xs font-medium text-sky-300">{bp.pitch}</p>

      <div className="mt-3 grid gap-2 text-[11px] text-slate-400 sm:grid-cols-4">
        <span>Preço de referência {formatMoney(bp.referencePrice)}</span>
        <span>Material {formatMoney(material)}/un.</span>
        <span>Sobra {(margem * 100).toFixed(0)}% sobre o preço</span>
        <span>Ocupa {bp.machineLoad} vaga(s) de máquina</span>
      </div>

      <div className="mt-2">
        <p className="text-[11px] uppercase tracking-wide text-slate-500">O que entra em cada peça</p>
        <p className="mt-0.5 text-xs text-slate-400">
          {bp.bom
            .map((line) => `${line.qty} ${itemModel(line.itemId).unit} de ${itemModel(line.itemId).name}`)
            .join(' · ')}
        </p>
      </div>

      {!done && missing.length > 0 && (
        <ul className="mt-2 space-y-1">
          {missing.map((item) => (
            <li key={item} className="text-xs text-amber-300">
              ▸ falta {item}
            </li>
          ))}
        </ul>
      )}

      {!done && !running && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-400">
            {bp.researchDays} dias de projeto
            {!affordable && ` · faltam ${(bp.cost - state.researchPoints).toFixed(0)} pontos`}
          </span>
          <Button
            size="sm"
            disabled={!affordable || missing.length > 0 || state.laboratories === 0 || ocupado}
            title={
              ocupado
                ? 'O laboratório já está com um projeto em andamento'
                : state.laboratories === 0
                  ? 'Monte um laboratório primeiro'
                  : undefined
            }
            onClick={() => dispatch({ type: 'START_PRODUCT_PROJECT', blueprintId: bp.blueprintId })}
          >
            Desenvolver
          </Button>
        </div>
      )}
    </div>
  );
}

export function ResearchPanel() {
  const { state, dispatch } = useGame();

  const researchers = roleCount(state, 'pesquisador');
  const perDay = state.laboratories * 3 + researchers * 4;

  const current = state.research;
  const currentTech = current && current.kind === 'tecnologia' ? technology(current.techId) : null;
  const currentBp = current && current.kind === 'produto' ? blueprint(current.techId) : null;
  const totalDays = currentTech?.researchDays ?? currentBp?.researchDays ?? 0;
  const currentName = currentTech?.name ?? (currentBp ? `Projeto ${currentBp.name}` : null);

  return (
    <div className="station-paged">
      <PageTitle
        title="⚙ Engenharia"
        subtitle="Acompanhe a produção e a qualidade por produto. O laboratório desenvolve uma tecnologia ou um produto por vez."
      />

      <HorizontalPanels label="Engenharia" tabs={[
        {label:'Resumo',content:<><PanelActions actions={[{tab:'Fluxo produtivo',label:'Acompanhar produção'},{tab:'Tecnologias',label:'Pesquisar tecnologia'},{tab:'Produtos',label:'Desenvolver produto'},{tab:'Laboratórios',label:'Gerenciar laboratório'}]}/>      <Card className="mb-5" title="O que está na prancheta agora">
        {!current || !currentName ? (
          <Empty>Nenhum projeto em andamento.</Empty>
        ) : (
          <div>
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-medium text-slate-100">{currentName}</h4>
              <Badge tone="amber">{totalDays - current.daysDone} dia(s) restante(s)</Badge>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {currentTech?.description ?? currentBp?.description}
            </p>
            <div className="mt-3">
              <Bar
                label="Progresso"
                value={current.daysDone}
                max={Math.max(1, totalDays)}
                display={`${current.daysDone} / ${totalDays} dias`}
                tone="amber"
              />
            </div>
          </div>
        )}
      </Card>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Pontos acumulados"
          value={state.researchPoints.toFixed(0)}
          sub={perDay > 0 ? `até ${perDay} por dia` : 'não está gerando nenhum'}
          tone={perDay > 0 ? 'good' : 'warn'}
        />
        <Stat label="Laboratórios" value={`${state.laboratories}`} sub="cada um rende 3 pontos/dia" />
        <Stat label="Pesquisadores" value={`${researchers}`} sub="até 4 por dia, conforme as horas trabalhadas" />
        <Stat
          label="Concluídos"
          value={`${state.completedTech.length + state.completedBlueprints.length}`}
          sub={`${state.completedTech.length} de ${TECHNOLOGIES.length} tecnologias · ${state.completedBlueprints.length} de ${PRODUCT_BLUEPRINTS.length} produtos`}
        />
      </div>

</>},
        {label:'Fluxo produtivo',content:<ProcessPanel/>},
        {label:'Tecnologias',content:<>        <Card
          title="Tecnologias"
          hint="Melhoram a fábrica inteira de forma permanente. O efeito passa a valer no dia em que o projeto termina."
        >
          <div className="space-y-3">
            {TECHNOLOGIES.map((tech) => {
              const done = state.completedTech.includes(tech.techId);
              const running =
                state.research?.kind === 'tecnologia' && state.research.techId === tech.techId;
              const affordable = state.researchPoints >= tech.cost;
              return (
                <div
                  key={tech.techId}
                  className={`rounded-lg border p-3 ${
                    done
                      ? 'border-emerald-800/60 bg-emerald-950/25'
                      : 'border-slate-700/50 bg-slate-900/50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-medium text-slate-100"><ItemIcon id={tech.techId} size={36} />{tech.name}</h4>
                      <p className="mt-0.5 text-xs text-slate-400">{tech.description}</p>
                    </div>
                    {done ? (
                      <Badge tone="emerald">concluída</Badge>
                    ) : running ? (
                      <Badge tone="amber">em andamento</Badge>
                    ) : (
                      <Badge tone="sky">custa {tech.cost} pontos</Badge>
                    )}
                  </div>
                  <p className="mt-2 text-xs font-medium text-sky-300">{tech.effect}</p>
                  {!done && !running && (
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-xs text-slate-400">
                        leva {tech.researchDays} dias
                        {!affordable &&
                          ` · faltam ${(tech.cost - state.researchPoints).toFixed(0)} pontos`}
                      </span>
                      <Button
                        size="sm"
                        disabled={
                          !affordable || state.laboratories === 0 || state.research !== null
                        }
                        onClick={() => dispatch({ type: 'START_RESEARCH', techId: tech.techId })}
                      >
                        Começar
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card></>},
        {label:'Produtos',content:<>        <div className="space-y-4">
          <details className="panel-details"><summary>Como funcionam os projetos de produto</summary><Card
            title="Como funcionam os projetos de produto"
            hint="Cinco famílias, cada uma com um material base e um processo dominante. Dentro da família os projetos formam corrente: o segundo exige o primeiro."
          >
            <p className="text-sm leading-relaxed text-slate-400">
              Escolher uma família é escolher em que a fábrica vai ser boa. A de estruturas rende
              volume com margem apertada e não exige máquina nova; a de transmissão e a de fluidos
              pedem torno e pagam o dobro por peça; a eletroeletrônica só fecha conta com linha
              automatizada. O produto projetado entra no catálogo já liberado, mas fora de linha —
              quem manda produzir é você, na estação Vendas.
            </p>
          </Card></details>

          {PRODUCT_FAMILIES.map((family) => {
            const projetos = blueprintsOfFamily(family.familyId);
            const prontos = projetos.filter((b) =>
              state.completedBlueprints.includes(b.blueprintId),
            ).length;

            return (
              <Card
                key={family.familyId}
                title={<> <ItemIcon id={family.familyId} size={26} />{family.name}</>}
                hint={family.description}
                action={
                  <Badge tone={prontos === projetos.length ? 'emerald' : 'slate'}>
                    {prontos} de {projetos.length}
                  </Badge>
                }
              >
                <div className="space-y-3">
                  {projetos.map((bp) => (
                    <BlueprintCard key={bp.blueprintId} bp={bp} />
                  ))}
                </div>
              </Card>
            );
          })}
        </div></>},
        {label:'Laboratórios',content:<>      <Card
        className="mb-5"
        title="Laboratório"
        hint="Sem laboratório montado não dá para começar projeto nenhum — nem tecnologia, nem produto."
        action={
          <Button disabled={state.cash < LAB_COST} onClick={() => dispatch({ type: 'BUILD_LAB' })}>
            Montar laboratório · {formatMoney(LAB_COST)}
          </Button>
        }
      >
        {state.laboratories === 0 ? (
          <Empty>
            Nenhum laboratório ainda. Monte o primeiro e contrate um pesquisador na Equipe para
            começar a juntar pontos.
          </Empty>
        ) : (
          <>
            <Row label="Laboratórios funcionando" value={`${state.laboratories}`} />
            <Row label="Potencial diário" value={`${perDay}`} />
          </>
        )}
      </Card>

</>}
      ]}/>
    </div>
  );
}
