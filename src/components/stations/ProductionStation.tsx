import {staffedShift,machineHours} from '../../game/schedule'
import {bayName,bayOrder,salePrice} from '../../game/machine-sales';
import { ItemCatalog } from '../ui/ItemCatalog';
import {signals} from '../People'
import {assessment} from '../../game/attributes'
import { ItemIcon } from '../ui/ItemIcon';
import { expectedCounterSales } from '../../game/selectors';
import { HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';
import { ManufacturingOrdersPanel } from './WorkforcePanels';
import { useState } from 'react';

import {
  EQUIPMENT_MODELS,

  TOOL_MODELS,
  equipmentModel,
  toolModel,
} from '../../game/content';
import { useGame } from '../../game/context';
import {
  clockLabel,
  dailyOutputEstimate,
  equipmentReport,
  formatInt,
  formatMoney,

  isRunningNow,
  isUnlocked,
  plantCapacity,
  plantQuality,
  stockQty,
  theoreticalDailyOutput,
} from '../../game/selectors';
import type { Equipment, EquipmentStatus } from '../../game/types';
import { Badge, Bar, Button, Card, Empty, PageTitle, Row, Slider, Stat } from '../ui/kit';

const STATUS_TONE: Record<EquipmentStatus, 'emerald' | 'slate' | 'amber' | 'rose'> = {
  operando: 'emerald',
  parado: 'slate',
  manutencao: 'amber',
  quebrado: 'rose',
};

const STATUS_LABEL: Record<EquipmentStatus, string> = {
  operando: 'Produzindo',
  parado: 'Desligada',
  manutencao: 'Na oficina',
  quebrado: 'Quebrada',
};

/** Nome da família de máquina em palavras, para não deixar só a etiqueta técnica. */
const FAMILY_LABEL: Record<string, string> = {
  manual: 'trabalho manual',
  usinagem: 'usinagem',
  automatizado: 'linha automática',
};

function EquipmentCard({ eq }: { eq: Equipment }) {
  const { state, dispatch } = useGame();
  const [remove,setRemove]=useState<'options'|'sell'|'discard'|null>(null);
  const bay=bayOrder(state)[state.equipment.indexOf(eq)];
  const offer=salePrice(eq);
  const blocked=eq.status==='operando'?'Desligue a máquina para retirá-la.':
    eq.status==='manutencao'?'Aguarde o fim da manutenção.':'';
  const [sheetOpen, setSheetOpen] = useState(false);
  const report = equipmentReport(state, eq);
  const model = report.model;
  const canMaintain = isUnlocked(state, 'manutencao');
  const canTool = isUnlocked(state, 'ferramentas');

  const freeOperators = state.employees.filter((e) => e.role === 'operador' && !e.station);
  const assigned = eq.operators
    .map((id) => state.employees.find((e) => e.id === id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  const shelfTools = state.tools.filter((t) => !t.installedOn);
  const wornTools = report.tools.filter((t) => t.tool.durability <= 0);

  // Custo real da ordem de serviço, com a sobretaxa de falta de lubrificante já dentro.
  const hasLubricant = stockQty(state, 'lubrificante') >= 2;
  const corrective = eq.status === 'quebrado';
  const serviceCost = model.maintenanceCost * (corrective ? 2 : 1) * (hasLubricant ? 1 : 1.35);

  // Ligada, mas fora do turno: informação que antes não existia em lugar nenhum.
  const offShift = eq.status === 'operando' && !isRunningNow(state, eq);
  const hoursPerDay = machineHours(state,eq,state.hour,state.hour+24);

  return (
    <Card
      title={<> <ItemIcon id={model.modelId} size={26} />{model.name}</>}
      hint={bayName(state,bay)}
      action={
        <span className="flex items-center gap-1.5">
          {offShift && <Badge tone="slate">fora do turno</Badge>}
          <Badge tone={STATUS_TONE[eq.status]}>{STATUS_LABEL[eq.status]}</Badge>
        </span>
      }
    >
      <div className="primary-card-actions mt-4 flex flex-wrap gap-2">
        <Button
          variant="ghost"
          onClick={() => {
            setSheetOpen((open) => !open);
            dispatch({ type: 'INSPECT_EQUIPMENT', equipmentId: eq.id });
          }}
        >
          {sheetOpen ? 'Fechar ficha' : 'Abrir ficha da máquina'}
        </Button>
        {eq.status === 'operando' ? (
          <Button
            variant="ghost"
            onClick={() => dispatch({ type: 'STOP_EQUIPMENT', equipmentId: eq.id })}
          >
            Desligar
          </Button>
        ) : (
          <Button
            variant="success"
            disabled={eq.status === 'manutencao' || eq.status === 'quebrado' || !report.staffed}
            onClick={() => dispatch({ type: 'START_EQUIPMENT', equipmentId: eq.id })}
          >
            <span data-notice={"start-"+eq.id}>Colocar em operação</span>
          </Button>
        )}
        {canMaintain && (
          <Button
            variant={corrective ? 'danger' : 'primary'}
            disabled={eq.status === 'manutencao' || state.cash < serviceCost}
            title={
              hasLubricant
                ? 'Usa 2 L de lubrificante do depósito'
                : 'Sem lubrificante no depósito o serviço custa 35% a mais'
            }
            onClick={() => dispatch({ type: 'MAINTAIN_EQUIPMENT', equipmentId: eq.id })}
          >
            {corrective ? 'Consertar' : 'Mandar revisar'} · {formatMoney(serviceCost)}
          </Button>
        )}
        <Button variant="ghost" onClick={()=>setRemove(remove?null:'options')}>
          {remove?'Fechar retirada':'Vender ou descartar'}
        </Button>
      </div>
      {remove&&<section className="mb-4 rounded-lg border border-slate-600 bg-slate-900/60 p-3 text-sm" aria-label="Retirada de máquina">
        <strong>{model.name} · Vaga {bay+1}</strong>
        <p className="my-2 text-slate-300">{Math.round(eq.integrity)}% de integridade · {formatInt(eq.hoursRun)} h de uso</p>
        {blocked?<p className="text-amber-300">{blocked}</p>:<>
          <p className="mb-2">Os operadores ficam disponíveis e as ferramentas voltam ao estoque. As ordens continuam na fila.</p>
          {state.equipment.length===1&&<p className="mb-2 text-amber-300">Esta é a última máquina. A produção ficará parada até você instalar e ligar outra.</p>}
          {remove==='options'?<>
            <p className="mb-3 text-xs text-slate-300">{offer>0?'A oferta considera a integridade e as horas de uso. O pagamento é imediato.':'Sem oferta de revenda. Você pode consertar a máquina ou descartá-la.'}</p>
            <div className="flex flex-wrap gap-2">
              {offer>0&&<Button variant="success" onClick={()=>setRemove('sell')}>Vender por {formatMoney(offer)}</Button>}
              <Button variant="ghost" onClick={()=>setRemove('discard')}>Descartar sem receber</Button>
            </div>
          </>:<>
            <p className="mb-3 text-amber-200">{remove==='sell'?'Receber '+formatMoney(offer)+' e liberar a vaga?':'Descartar sem receber nada e liberar a vaga?'} A retirada é definitiva.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={()=>setRemove(null)}>Cancelar</Button>
              <Button variant={remove==='sell'?'success':'danger'} onClick={()=>dispatch({type:'REMOVE_EQUIPMENT',equipmentId:eq.id,mode:remove,amount:remove==='sell'?offer:0})}>
                {remove==='sell'?'Confirmar venda':'Confirmar descarte'}
              </Button>
            </div>
          </>}
        </>}
      </section>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Peças por hora"
          value={report.capacity.toFixed(1)}
          sub={`${(report.capacity * hoursPerDay).toFixed(0)}/dia no turno atual`}
          tone={report.capacity > 0 ? 'good' : 'bad'}
        />
        <Stat
          label="Acabamento"
          value={`${report.quality.toFixed(0)}`}
          sub={`a máquina sozinha entrega ${model.baseQuality}`}
          tone={report.quality >= 80 ? 'good' : report.quality >= 65 ? 'warn' : 'bad'}
        />
        <Stat
          label="Estado da máquina"
          value={`${eq.integrity.toFixed(0)}%`}
          sub={`perde ${report.wearPerHour.toFixed(2)} pontos por hora rodando`}
          tone={eq.integrity > 60 ? 'good' : eq.integrity > 25 ? 'warn' : 'bad'}
        />
        <Stat
          label="Revisão"
          value={formatMoney(serviceCost)}
          sub={`energia ${formatMoney(report.energyPerHour)}/h`}
        />
      </div>

      <div className="mt-4 space-y-2">
        <Bar label="Estado da máquina" value={eq.integrity} />
        {report.blocker && (
          <p className="rounded-md bg-rose-950/50 px-3 py-1.5 text-xs text-rose-300">
            {report.blocker}
          </p>
        )}
        {offShift && (
          <p className="rounded-md bg-slate-800/70 px-3 py-1.5 text-xs text-slate-300">
            Máquina ligada, aguardando a equipe. Confira os turnos, folgas e intervalos em Equipe → Jornada.
          </p>
        )}
        {eq.integrity < 30 && eq.status !== 'manutencao' && (
          <p className="rounded-md bg-amber-950/50 px-3 py-1.5 text-xs text-amber-300">
            Abaixo de 20% a máquina começa a quebrar sozinha e o acabamento despenca. Mande revisar
            antes que pare no meio de uma entrega.
          </p>
        )}
        {wornTools.length > 0 && (
          <p className="rounded-md bg-amber-950/50 px-3 py-1.5 text-xs text-amber-300">
            {wornTools.map((t) => t.name).join(', ')} — gasta(s) e sem efeito nenhum, mas ainda
            ocupando lugar. Troque por uma nova ou retire.
          </p>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Quem opera ({assigned.length}/{model.operatorsRequired})
          </p>
          {assigned.length === 0 ? (
            <p className="text-xs text-slate-500">Ninguém nesta máquina — ela não produz.</p>
          ) : (
            assigned.map((e) => (
              <Row
                key={e.id}
                label={e.name}
                hint={`${assessment(state,e)[0]} · ${signals(e)}`}
                value={
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      dispatch({ type: 'ASSIGN_OPERATOR', employeeId: e.id, equipmentId: null })
                    }
                  >
                    Tirar
                  </Button>
                }
              />
            ))
          )}
          {assigned.length < model.operatorsRequired && (
            <select
              className="mt-2 w-full rounded-md border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100"
              data-notice={"assign-"+eq.id}
              aria-label={`Alocar operador em ${model.name}`}
              value=""
              onChange={(e) =>
                e.target.value &&
                dispatch({ type: 'ASSIGN_OPERATOR', employeeId: e.target.value, equipmentId: eq.id })
              }
            >
              <option value="">
                {freeOperators.length > 0 ? 'Colocar alguém…' : 'Nenhum operador livre'}
              </option>
              {freeOperators.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} — {assessment(state,e)[0]}
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Ferramentas ({eq.tools.length}/{model.toolSlots})
          </p>
          {report.tools.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhuma ferramenta instalada.</p>
          ) : (
            report.tools.map((t) => (
              <Row
                key={t.tool.id}
                label={<> <ItemIcon id={t.tool.modelId} size={26} />{t.name}</>}
                hint={
                  t.tool.durability <= 0
                    ? 'gasta — não rende mais nada'
                    : t.synergy
                      ? `+${(t.capacity * 100).toFixed(0)}% de ritmo · ${t.quality >= 0 ? '+' : ''}${t.quality.toFixed(1)} de acabamento`
                      : `não combina com máquina de ${FAMILY_LABEL[model.tag] ?? model.tag}`
                }
                value={
                  <span className="flex items-center gap-2">
                    <span className={t.tool.durability > 25 ? 'text-slate-300' : 'text-rose-400'}>
                      {t.tool.durability.toFixed(0)}%
                    </span>
                    {t.tool.durability <= 25 && (
                      <Button
                        size="sm"
                        disabled={state.cash < toolModel(t.tool.modelId).price}
                        onClick={() => dispatch({ type: 'REPLACE_TOOL', toolId: t.tool.id })}
                        title={`Compra uma nova e instala no lugar · ${formatMoney(toolModel(t.tool.modelId).price)}`}
                      >
                        Trocar
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => dispatch({ type: 'UNINSTALL_TOOL', toolId: t.tool.id })}
                    >
                      Retirar
                    </Button>
                  </span>
                }
              />
            ))
          )}
          {canTool && eq.tools.length < model.toolSlots && (
            <select aria-label={`Instalar ferramenta em ${model.name}`}
              className="mt-2 w-full rounded-md border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100"
              value=""
              onChange={(e) =>
                e.target.value &&
                dispatch({ type: 'INSTALL_TOOL', toolId: e.target.value, equipmentId: eq.id })
              }
            >
              <option value="">
                {shelfTools.length > 0 ? 'Instalar ferramenta…' : 'Nenhuma ferramenta na prateleira'}
              </option>
              {shelfTools.map((t) => {
                const tm = toolModel(t.modelId);
                return (
                  <option key={t.id} value={t.id}>
                    {tm.name} {tm.worksWith.includes(model.tag) ? '(combina)' : '(não combina)'}
                  </option>
                );
              })}
            </select>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Slider
          label="Ritmo de trabalho"
          min={0.6}
          max={1.4}
          step={0.1}
          value={eq.speed}
          display={`${(eq.speed * 100).toFixed(0)}% — acima de 100% sai mais peça, com pior acabamento e mais desgaste`}
          onChange={(speed) => dispatch({ type: 'SET_EQUIPMENT_SPEED', equipmentId: eq.id, speed })}
        />
        <div>
          <p className="text-xs text-slate-400">Horário desta máquina</p>
          <div className="mt-2 flex gap-1">
            <Button
              size="sm"
              variant={eq.nightShift ? 'ghost' : 'primary'}
              onClick={() => dispatch({ type: 'SET_NIGHT_SHIFT', equipmentId: eq.id, enabled: false })}
            >
              Seguir escala
            </Button>
            <Button
              size="sm"
              variant={eq.nightShift ? 'primary' : 'ghost'}
              onClick={() => dispatch({ type: 'SET_NIGHT_SHIFT', equipmentId: eq.id, enabled: true })}
            >
              Estender comercial
            </Button>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
            {eq.nightShift
              ? 'O operador comercial pode trabalhar fora do turno com adicional de 60%. Folgas e intervalos continuam valendo.'
              : 'A máquina segue o turno dos operadores em Equipe → Jornada.'}
          </p>
        </div>
      </div>


      {sheetOpen && (
        <div className="mt-4 rounded-lg border border-slate-700/60 bg-slate-900/60 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Ficha da máquina
          </p>
          <p className="mb-2 text-sm">{model.description}</p>
          <div className="grid gap-x-6 md:grid-cols-2">
            <div>
              <Row
                label="Ritmo de fábrica"
                hint="o que a máquina faz sozinha, sem ninguém e sem ferramenta"
                value={`${model.capacity} peças/h`}
              />
              <Row label="Acabamento de fábrica" value={`${model.baseQuality} de 100`} />
              <Row
                label="Desgaste"
                hint="pontos de estado perdidos por hora"
                value={`${model.wearPerHour}/h`}
              />
              <Row label="Operadores necessários" value={`${model.operatorsRequired}`} />
            </div>
            <div>
              <Row label="Lugares para ferramenta" value={`${model.toolSlots}`} />
              <Row label="Consumo de energia" value={`${model.powerDraw} kWh/h`} />
              <Row label="Revisão completa" value={formatMoney(model.maintenanceCost)} />
              <Row label="Família" value={FAMILY_LABEL[model.tag] ?? model.tag} />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Com {assigned.length > 0 ? `${assigned[0].name} operando` : 'ninguém operando'} e as
            ferramentas de agora, a máquina está em {report.capacity.toFixed(1)} peças/h e
            acabamento {report.quality.toFixed(0)}.
          </p>
        </div>
      )}

      <p className="mt-2 text-xs text-slate-500">
        {eq.hoursRun.toFixed(0)} h trabalhadas no total · máquina de{' '}
        {FAMILY_LABEL[model.tag] ?? model.tag}
      </p>
    </Card>
  );
}

export function ProductionStation() {
  const { state, dispatch } = useGame();
  const canTool = isUnlocked(state, 'ferramentas');
  const free=bayOrder(state).slice(state.equipment.length);
  const [chosen,setChosen]=useState<number>();
  const bay=chosen!==undefined&&free.includes(chosen)?chosen:free[0];
  const running = state.equipment.filter((e) => isRunningNow(state, e)).length;
  const avgIntegrity =
    state.equipment.reduce((s, e) => s + e.integrity, 0) / Math.max(1, state.equipment.length);

  return (
    <div className="station-paged"><PageTitle
        title="🏭 Produção"
        subtitle="Suas máquinas: quanto cada uma produz, com que acabamento, em que estado e quanto custa manter. Ferramenta certa na máquina certa muda todos esses números."
      />
<HorizontalPanels label="Seções do painel" tabs={[{label:"Resumo",content:<><PanelActions actions={[{"tab": "Máquinas", "label": "Operar máquinas"}, {"tab": "Ordens", "label": "Criar ou acompanhar ordens"}]}/><div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Produzindo agora"
          value={`${plantCapacity(state).toFixed(1)} peças/h`}
          sub={staffedShift(state) ? 'equipe em turno' : clockLabel(state.hour)}
        />
        <Stat
          label="Entrega por dia"
          value={`${formatInt(dailyOutputEstimate(state))} peças`}
          sub={`teto das máquinas: ${formatInt(theoreticalDailyOutput(state))} — a diferença é material, oficina e galpão`}
        />
        <Stat
          label="Procura do balcão"
          value={`${Math.round(expectedCounterSales(state))} peças/dia`}
          sub="estimativa com o preço atual"
        />
        <Stat
          label="Máquinas rodando"
          value={`${running} de ${state.equipment.length}`}
          sub={`estado médio ${avgIntegrity.toFixed(0)}%`}
          tone={avgIntegrity > 60 ? 'good' : avgIntegrity > 25 ? 'warn' : 'bad'}
        />
      </div><div className="compact-list">{state.equipment.map(eq=>{const report=equipmentReport(state,eq);return <article key={eq.id}><div><strong><ItemIcon id={eq.modelId} size={28} />{report.model.name}</strong><small>{report.blocker??(isRunningNow(state,eq)?'Em operação':eq.status==='operando'?'Fora do turno':STATUS_LABEL[eq.status])}</small></div><span className="list-value">{Math.round(eq.integrity)}%<small>estado</small></span></article>;})}</div><details className="panel-details"><summary>Como a produção automática funciona</summary><p className="mb-4 rounded border border-slate-600 p-3 text-sm">Procura estimada do balcão: {Math.round(expectedCounterSales(state))} peças/dia. A produção automática mantém cerca de um dia dessa procura em estoque, além das necessidades de contratos. Use ordens para definir lotes.</p></details></>},
{label:"Máquinas",content:<>
        {free.length>0&&<div className="mb-3">
          <p className="mb-2 text-sm">{state.equipment.length===0?'Nenhuma máquina instalada. ':''}{free.length===1?'1 vaga livre':free.length+' vagas livres'}. Para mudar o uso do espaço, abra Construção.</p>
          <PanelActions actions={[{tab:'Comprar máquina',label:'Instalar em vaga livre'}]}/>
        </div>}
        <div className="space-y-4">
        {state.equipment.map((eq) => (
          <EquipmentCard key={eq.id} eq={eq} />
        ))}
      </div></>},
{label:"Ordens",content:<><ManufacturingOrdersPanel/></>},
{label:"Ferramentas",content:<>{canTool && (
        <Card
          className="mt-5"
          title="Ferramentas"
          hint="Cada ferramenta só rende na família de máquina certa. Parte do ganho depende da experiência de quem opera — a ficha diz quanto."
        >
          {state.tools.length === 0 ? (
            <Empty>Nenhuma ferramenta comprada ainda.</Empty>
          ) : (
            <div className="mb-4">
              {state.tools.map((tool) => {
                const model = toolModel(tool.modelId);
                const host = tool.installedOn
                  ? equipmentModel(
                      state.equipment.find((e) => e.id === tool.installedOn)?.modelId ?? '',
                    ).name
                  : 'na prateleira';
                return (
                  <Row
                    key={tool.id}
                    label={<> <ItemIcon id={model.modelId} size={26} />{model.name}</>}
                    hint={host}
                    value={
                      <span className="flex items-center gap-2">
                        <span className={tool.durability > 25 ? 'text-slate-300' : 'text-rose-400'}>
                          {tool.durability <= 0
                            ? 'gasta'
                            : `${tool.durability.toFixed(0)}% de vida`}
                        </span>
                        {tool.durability <= 25 && (
                          <Button
                            size="sm"
                            disabled={state.cash < model.price}
                            onClick={() => dispatch({ type: 'REPLACE_TOOL', toolId: tool.id })}
                          >
                            Trocar · {formatMoney(model.price)}
                          </Button>
                        )}
                      </span>
                    }
                  />
                );
              })}
            </div>
          )}

          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            À venda
          </p>
          <ItemCatalog label="Ferramentas à venda" items={TOOL_MODELS.map(model => ({
              id: model.modelId, name: model.name, detail: <div key={model.modelId} className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-medium text-slate-100"><ItemIcon id={model.modelId} size={36} />{model.name}</h4>
                  <Badge tone="sky">
                    {model.worksWith.map((t) => FAMILY_LABEL[t] ?? t).join(' · ')}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-slate-400">{model.description}</p>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
                  <span>Ritmo +{(model.capacityBonus * 100).toFixed(0)}%</span>
                  <span>
                    Acabamento {model.qualityBonus >= 0 ? '+' : ''}
                    {model.qualityBonus}
                  </span>
                  <span>
                    Desgaste da máquina {model.wearReduction >= 0 ? '-' : '+'}
                    {Math.abs(model.wearReduction * 100).toFixed(0)}%
                  </span>
                  <span>
                    {model.operatorSkillFactor === 0
                      ? 'rende igual com qualquer operador'
                      : `${(model.operatorSkillFactor * 100).toFixed(0)}% do ganho depende de quem opera`}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-200">{formatMoney(model.price)}</span>
                  <Button
                    size="sm"
                    disabled={state.cash < model.price}
                    onClick={() => dispatch({ type: 'BUY_TOOL', modelId: model.modelId })}
                  >
                    Comprar
                  </Button>
                </div>
              </div>
            }))}/>
        </Card>
      )}{!canTool && <Empty>Ferramentas serão liberadas pelo roteiro de abertura.</Empty>}</>},
{label:"Comprar máquina",content:<><Card
        className="mt-5"
        title="Comprar máquina"
        hint="Cada máquina nova precisa dos próprios operadores — comprar sem contratar não aumenta produção nenhuma."
      >
        <div className="mb-3">
          {free.length?<label className="text-sm">Local de instalação
            <select className="mt-1 block w-full rounded-md border border-slate-600 bg-slate-900 p-2" value={bay} onChange={e=>setChosen(Number(e.target.value))}>
              {free.map(n=><option key={n} value={n}>{bayName(state,n)}</option>)}
            </select>
          </label>:<p className="text-sm text-amber-300">Sem vaga livre. Retire uma máquina ou crie uma vaga em Construção.</p>}
        </div>
        <ItemCatalog label="Máquinas à venda" items={EQUIPMENT_MODELS.map(model => ({
              id: model.modelId, name: model.name, detail: <div key={model.modelId} className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-sm font-medium text-slate-100"><ItemIcon id={model.modelId} size={36} />{model.name}</h4>
                <Badge tone="violet">{FAMILY_LABEL[model.tag] ?? model.tag}</Badge>
              </div>
              <p className="mt-1 text-xs text-slate-400">{model.description}</p>
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400">
                <span>{model.capacity} peças/h</span>
                <span>Acabamento {model.baseQuality}</span>
                <span>Desgaste {model.wearPerHour}/h</span>
                <span>{model.operatorsRequired} {model.operatorsRequired===1?'operador':'operadores'}</span>
                <span>{model.toolSlots} ferramentas</span>
                <span>{model.powerDraw} kWh/h</span>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-sm font-medium text-slate-200">{formatMoney(model.price)}</span>
                <Button
                  size="sm"
                  disabled={!free.length||state.cash < model.price}
                  onClick={() => {dispatch({ type: 'BUY_EQUIPMENT', modelId: model.modelId, bay });setChosen(undefined)}}
                >
                  Comprar
                </Button>
              </div>
            </div>
          }))}/>
      </Card></>}]}/></div>
  );
}
