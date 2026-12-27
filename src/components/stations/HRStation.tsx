import {shortDate} from '../../game/calendar'
import { Schedule } from './Schedule';
import { regularHours } from '../../game/schedule';
import { RolePicker } from '../ui/RolePicker';
import {useContext,Component, type ReactNode, useState} from 'react'
import {CandidateReview,EmployeeDetails} from '../People'
import {DELEGATION_AREAS,delegateFor} from '../../game/delegation';
import {jobs,type Job} from '../../game/movement';
import { ItemCatalog } from '../ui/ItemCatalog';
import { ItemIcon } from '../ui/ItemIcon';
import { NoticeFocus, HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';
import { CareerControls, OvertimePanel } from './WorkforcePanels';
import { ROLE_MODELS, SHIFT_HOURS, equipmentModel, roleModel } from '../../game/content';
import {
  POOL_SIZE,
  RECRUITMENT_CHANNELS,
  channelCooldown,
  poolRemaining,
} from '../../game/candidates';
import { useGame } from '../../game/context';
import {
  QUIT_PATIENCE,
  moraleReport,
  teamClimate,
} from '../../game/morale';
import {
  dailyPayroll,
  dayOf,
  employeesByRole,
  formatMoney,
  isUnlocked,
  roleCount,
} from '../../game/selectors';
import type { Employee } from '../../game/types';
import { DelegationCard } from '../DelegationCard';
import { Badge, Bar, Button, Card, Empty, PageTitle, Slider, Stat } from '../ui/kit';

function PayControl({employee:e}:{employee:Employee}) {
  const {state,dispatch}=useGame()
  const [pay,setPay]=useState(e.wage)
  const base=roleModel(e.role).baseWage
  const max=Math.max(base*3,e.wage)
  const r=e.retention
  const day=dayOf(state.hour)
  return <div className="space-y-2 text-xs">
    <div className="flex flex-wrap justify-between gap-1">
      <strong>Salário atual · {formatMoney(e.wage)}/h</strong>
      <span>{r?.raised?'Último aumento':'Admissão'} · {shortDate(r?.raised??e.hiredDay)}</span>
    </div>
    <p className="text-slate-400">{r?.streak??0} dia(s) seguidos de trabalho · Referência do cargo {formatMoney(base)}/h</p>
    {(r?.request||r?.absent===day||r?.delay) ? <div className="rounded border border-amber-700/60 bg-amber-950/30 p-2 text-amber-200">
      {r?.absent===day?<strong>Falta hoje</strong>:r?.delay?<strong>Ritmo reduzido</strong>:null}
      <p>{r?.reason} · {r?.request}</p>
      {r?.notice && <strong className="text-rose-300">Saída prevista em {shortDate(r.notice)}</strong>}
      <p>Para conceder folga, ajuste a escala em Jornada.</p>
    </div>:null}
    <Slider label="Novo valor por hora" min={base*.6} max={max} step={.01} value={pay}
      display={formatMoney(pay)} onChange={setPay}/>
    <div className="flex flex-wrap items-center gap-2">
      {[5,10].map(n=><button key={n} className="rounded bg-slate-700 p-2" onClick={()=>setPay(Math.min(max,Math.round(e.wage*(100+n))/100))}>+{n}%</button>)}
      <button className="rounded bg-teal-700 p-2 disabled:opacity-40" disabled={pay===e.wage}
        onClick={()=>{if(pay>e.wage||window.confirm('Reduzir o salário de '+e.name+' para '+formatMoney(pay)+'/h? A satisfação vai cair.'))dispatch({type:'SET_WAGE',employeeId:e.id,wage:pay})}}>Aplicar ajuste</button>
      <span>{formatMoney(pay*regularHours(e,state.hour))} por jornada de hoje, sem extras</span>
    </div>
  </div>
}

function EmployeeCard({ employee }: { employee: Employee }) {
  const { state, dispatch } = useGame();
  const role = roleModel(employee.role);
  const station = employee.station
    ? equipmentModel(state.equipment.find((e) => e.id === employee.station)?.modelId ?? '').name
    : null;

  // Os mesmos fatores que o motor usa para mover a satisfação desta pessoa.
  const report = moraleReport(state, employee);
  const puxandoParaBaixo = report.factors
    .filter((f) => f.points < -1)
    .sort((a, b) => a.points - b.points)
    .slice(0, 2);

  const diasParaSair = Math.max(0, QUIT_PATIENCE - (employee.lowMoraleDays ?? 0));
  const emRisco = (employee.lowMoraleDays ?? 0) > 0;

  return (
    <div
      tabIndex={-1} data-notice={'staff-'+employee.id}
      className={`rounded-lg border p-3 ${
        emRisco ? 'border-rose-800/60 bg-rose-950/20' : 'border-slate-700/50 bg-slate-900/50'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-medium text-slate-100">{employee.name}</h4>
          <p className="text-xs text-slate-400">
            <ItemIcon id={role.roleId} size={30} />{role.name} · admitido em {shortDate(employee.hiredDay)}
          </p>
        </div>
        <Badge tone={station ? 'emerald' : 'slate'}>{station ?? 'Sem máquina'}</Badge>
      </div>

      <div className="my-2 text-xs text-slate-300">
        {DELEGATION_AREAS.filter(a=>a.role===employee.role).map(a=><p key={a.id}>{a.name} · {
          !state.delegation?.[a.id]?'Manual':
          state.areaLeads?.[a.id]===employee.id?'Titular':
          delegateFor(state,a.id)?.id===employee.id?'Responsável neste turno':'Apoio'
        }</p>)}
        {(Object.keys(jobs) as Job[]).filter(j=>state.movementLeads?.[j]===employee.id).map(j=><p key={j}>{jobs[j]} · Prioridade</p>)}
      </div>
      <CareerControls employee={employee}/>
      {emRisco && (
        <p className="mt-2 rounded-md bg-rose-950/50 px-3 py-1.5 text-xs text-rose-300">
          Procurando outro emprego há {employee.lowMoraleDays} dia(s). Se a satisfação não subir,
          pede demissão em {shortDate(dayOf(state.hour)+diasParaSair)} e leva a experiência junto.
        </p>
      )}

      <EmployeeDetails e={employee}/>
      {puxandoParaBaixo.length > 0 && (
        <ul className="mt-2 space-y-1">
          {puxandoParaBaixo.map((factor) => (
            <li key={factor.label} className="text-[11px] leading-relaxed text-amber-300/90">
              ▾ {factor.label} — {factor.advice}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3">
        <PayControl key={employee.wage} employee={employee}/>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {employee.role === 'operador' && (
          <select
            className="flex-1 rounded-md border border-slate-600 bg-slate-900 px-2 py-1.5 text-xs text-slate-100"
            value={employee.station ?? ''}
            onChange={(e) =>
              dispatch({
                type: 'ASSIGN_OPERATOR',
                employeeId: employee.id,
                equipmentId: e.target.value || null,
              })
            }
          >
            <option value="">Sem posto</option>
            {state.equipment.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {equipmentModel(eq.modelId).name}
              </option>
            ))}
          </select>
        )}
        <Button
          size="sm"
          variant="danger"
          title="Quem sai não volta ao funil de candidatos."
          onClick={() => dispatch({ type: 'FIRE', employeeId: employee.id })}
        >
          Desligar
        </Button>
      </div>
    </div>
  );
}

/** Clima da fábrica: o que está derrubando a equipe, somado sobre todo mundo. */
function ClimateCard() {
  const { state } = useGame();
  const climate = teamClimate(state);

  if (state.employees.length === 0) return null;

  return (
    <Card
      className="mb-5"
      title="Clima da equipe"
      hint="A satisfação de cada pessoa é a soma de fatores nomeados. Aqui estão os que mais pesam contra, somados sobre toda a fábrica."
    >
      <div className="mb-3">
        <Bar
          label="Satisfação média"
          value={climate.average}
          display={climate.average<45?"Baixa":climate.average<65?"Regular":"Boa"}
          tone={climate.average < 45 ? 'rose' : climate.average < 65 ? 'amber' : 'green'}
        />
      </div>

      {climate.average<65 && <p className="mb-3 text-xs text-amber-200">Clima {climate.average<45?'baixo':'regular'} · mais queixas, conflitos e risco de erros nos lotes.</p>}
      {climate.leaving.length > 0 && (
        <div className="mb-3 rounded-lg border border-rose-800/60 bg-rose-950/30 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-300">
            Prestes a pedir demissão
          </p>
          <ul className="mt-1.5 space-y-1 text-sm text-rose-200">
            {climate.leaving.map(({ employee, daysLeft }) => (
              <li key={employee.id}>
                • {employee.name} — {shortDate(dayOf(state.hour)+daysLeft)} · {employee.retention?.notice?employee.retention.reason:'satisfação crítica'}
              </li>
            ))}
          </ul>
        </div>
      )}

      {climate.topIssues.length === 0 ? (
        <p className="rounded-lg border border-emerald-800/50 bg-emerald-950/25 p-3 text-sm text-emerald-200">
          Nada puxando a satisfação para baixo hoje.
        </p>
      ) : (
        <ul className="space-y-2">
          {climate.topIssues.map((issue) => (
            <li
              key={issue.label}
              className="rounded-md border border-amber-800/50 bg-amber-950/25 px-3 py-2"
            >
              <p className="text-sm font-medium text-amber-200">
                {issue.label}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-200/70">{issue.advice}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function OrgChart() {
  const { state } = useGame();
  const tiers = [0, 1, 2];

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-sky-700/50 bg-sky-950/30 p-3 text-center">
        <p className="text-xs uppercase tracking-wide text-sky-400">Quem manda</p>
        <p className="text-sm font-medium text-sky-100">
          Você — dono(a) da fábrica
          {(state.founderEquity ?? 1) < 1 && (
            <span className="ml-1.5 text-xs font-normal text-sky-300/70">
              ({((state.founderEquity ?? 1) * 100).toFixed(0)}% do capital)
            </span>
          )}
        </p>
      </div>

      {tiers.slice(1).map((tier) => {
        const roles = ROLE_MODELS.filter((r) => r.tier === tier);
        return (
          <div key={tier}>
            <p className="mb-2 text-[11px] uppercase tracking-wider text-slate-500">
              {tier === 1 ? 'Quem coordena' : 'Quem põe a mão na massa'}
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {roles.map((role) => {
                const people = employeesByRole(state, role.roleId);
                return (
                  <div
                    key={role.roleId}
                    className={`rounded-lg border p-3 ${
                      people.length > 0
                        ? 'border-slate-600 bg-slate-900/60'
                        : 'border-dashed border-slate-700 bg-slate-900/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-medium text-slate-100"><ItemIcon id={role.roleId} size={30} />{role.name}</h4>
                      <Badge tone={people.length > 0 ? 'emerald' : 'slate'}>{people.length}</Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{role.effect}</p>
                    {people.length > 0 ? (
                      <ul className="mt-2 space-y-0.5 text-xs text-slate-300">
                        {people.map((p) => (
                          <li key={p.id}>• {p.name}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-xs text-slate-500">Ninguém nesta função</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Funil de recrutamento. A base de candidatos é finita e escrita à mão: o que o
 * jogador escolhe aqui não é "rolar o dado de novo", é por qual porta ele vai
 * procurar — e quanto está disposto a pagar por isso.
 */
class RecruitmentBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="space-y-3 p-4 text-slate-100">
      <p>Não foi possível exibir a contratação. Confira os currículos antes de iniciar outra busca.</p>
      <Button onClick={() => this.setState({ failed: false })}>Reabrir contratação</Button>
    </div>;
  }
}

function RecruitmentCard() {
  const { state, dispatch } = useGame();
  const day = dayOf(state.hour);
  const focus=useContext(NoticeFocus);
  const [filter,selectRole]=useState<import('../../game/types').RoleId|''>(ROLE_MODELS.find(r=>r.roleId===focus)?.roleId??'')
  const restam = poolRemaining(state);
  const ultimo = state.recruitment?.lastChannel;

  return (
    <Card
      className="mb-5"
      title="Onde procurar gente"
      hint="Não existe sorteio: é sempre a mesma praça de profissionais. O canal decide quantos currículos chegam e que faixa de experiência você alcança."
    >
      <div className="grid gap-3" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,220px),1fr))"}}>
        <div className="min-w-0 md:col-span-3">
          <RolePicker label="Cargo procurado" value={filter} onSelect={selectRole} onClear={() => selectRole('')} />
        </div>
        {RECRUITMENT_CHANNELS.map((channel) => {
          const espera = channelCooldown(state, channel.channel, day);
          const semCaixa = state.cash < channel.cost;
          const ativo = ultimo === channel.channel;

          return (
            <div
              key={channel.channel}
              className={`flex flex-col rounded-lg border p-3 ${
                ativo ? 'border-sky-600 bg-sky-950/30' : 'border-slate-700/50 bg-slate-900/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-sm font-medium text-slate-100">{channel.name}</h4>
                <Badge tone={channel.cost === 0 ? 'emerald' : channel.cost > 5000 ? 'amber' : 'sky'}>
                  {channel.cost === 0 ? 'sem custo' : formatMoney(channel.cost)}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-slate-400">{channel.summary}</p>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{channel.howItWorks}</p>

              <dl className="mt-2 space-y-0.5 text-[11px] text-slate-400">
                <div className="flex justify-between">
                  <dt>Currículos</dt>
                  <dd className="tabular-nums text-slate-300">até {channel.slots}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Experiência alcançada</dt>
                  <dd className="tabular-nums text-slate-300">
                    {channel.skillRange[0]}–{channel.skillRange[1]}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>Nova busca em</dt>
                  <dd className="tabular-nums text-slate-300">{channel.cooldownDays} dia(s)</dd>
                </div>
              </dl>

              <div className="mt-3 flex-1" />
              <Button
                size="sm"
                variant={channel.cost === 0 ? 'ghost' : 'primary'}
                disabled={espera > 0 || semCaixa}
                title={
                  espera > 0
                    ? `Disponível em ${shortDate(day+espera)}`
                    : semCaixa
                      ? 'Caixa insuficiente'
                      : undefined
                }
                onClick={() => dispatch({ type: 'SEARCH_CANDIDATES', channel: channel.channel, role:filter||undefined })}
              >
                {espera > 0 ? `Aguarde até ${shortDate(day+espera)}` : 'Procurar por aqui'}
              </Button>
            </div>
          );
        })}
      </div>

      <p className="mt-3 text-xs text-slate-500">
        Restam <span className="font-medium text-slate-300">{restam}</span> de {POOL_SIZE}{' '}
        profissionais na praça. Contratar tira a pessoa do mercado; desligar alguém também — a base
        não se repõe.
      </p>
    </Card>
  );
}

function CandidatePool() {
  const { state, dispatch } = useGame();
  const canal = state.recruitment?.lastChannel;

  return (
    <Card
      title="Currículos na mesa"
      hint={
        canal
          ? 'Resultado da última busca. Quem você não contratar continua na praça — até outra fábrica levar.'
          : 'Escolha um canal acima para receber currículos.'
      }
    >
      {state.candidates.length === 0 ? (
        <Empty>
          {canal
            ? 'Este canal não trouxe ninguém. Tente outro canal ou volte quando a reputação da fábrica for maior.'
            : 'Nenhum currículo na mesa. Acione um dos canais acima.'}
        </Empty>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {state.candidates.map((candidate) => {
            const role = roleModel(candidate.role);
            const affordable = state.cash >= role.hiringCost;
            const semReputacao = state.reputation < candidate.requiresReputation;

            return (
              <div
                key={candidate.id}
                className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-medium text-slate-100">{candidate.name}</h4>
                    <p className="text-xs text-slate-400"><ItemIcon id={role.roleId} size={30} />{role.name}</p>
                  </div>
                  <CandidateReview c={candidate}/>
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{candidate.bio}</p>

                <ul className="mt-2 flex flex-wrap gap-1">
                  {(candidate.traits ?? []).map((trait) => (
                    <li
                      key={trait}
                      className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300"
                    >
                      {trait}
                    </li>
                  ))}
                </ul>

                <div className="mt-2 text-[11px] text-slate-400">
                  Quer {formatMoney(candidate.expectedWage)}/h ·{' '}
                  {formatMoney(candidate.expectedWage * (SHIFT_HOURS - 1))} por dia · admissão custa{' '}
                  {formatMoney(role.hiringCost)} · veio de {candidate.source}
                </div>

                {semReputacao && (
                  <p className="mt-2 rounded-md bg-amber-950/40 px-2.5 py-1.5 text-[11px] text-amber-300">
                    Só aceita fábrica com reputação {candidate.requiresReputation} ou mais — a sua é{' '}
                    {state.reputation.toFixed(0)}.
                  </p>
                )}

                <div className="mt-3 flex justify-end">
                  <Button
                    size="sm"
                    disabled={!affordable || semReputacao}
                    title={!affordable ? 'Caixa insuficiente para a admissão' : undefined}
                    onClick={() => dispatch({ type: 'HIRE', candidateId: candidate.id })}
                  >
                    Contratar
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function HRStation() {
  const { state } = useGame();
  const canHire = isUnlocked(state, 'contratacao');
  const unassigned = state.employees.filter((e) => e.role === 'operador' && !e.station).length;
  const climate = teamClimate(state);

  return (
    <div className="station-paged"><PageTitle
        title="👷 Equipe"
        subtitle="Quem trabalha na fábrica e em qual máquina. Máquina sem operador não produz — e operador sem máquina só custa salário."
      />
<HorizontalPanels label="Seções do painel" tabs={[{label:"Resumo",content:<><PanelActions actions={[{"tab": "Funcionários", "label": "Funções e postos"}, {"tab": "Contratação", "label": "Contratar equipe"}, {"tab": "Jornada", "label": "Ver jornada"}]}/><div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Gente na fábrica" value={`${state.employees.length} ${state.employees.length===1?'pessoa':'pessoas'}`} />
        <Stat
          label="Salários de hoje"
          value={formatMoney(dailyPayroll(state))}
          sub={`escala de hoje, sem extras ou adicional noturno`}
        />
        <Stat
          label="Satisfação média"
          value={state.employees.length > 0 ? climate.average<45?"Baixa":climate.average<65?"Regular":"Boa" : '—'}
          sub={
            climate.leaving.length > 0
              ? `${climate.leaving.length} pessoa(s) prestes a sair`
              : 'gente satisfeita produz mais'
          }
          tone={climate.leaving.length > 0 ? 'bad' : climate.average > 65 ? 'good' : 'warn'}
        />
        <Stat
          label="Operadores sem máquina"
          value={`${unassigned}`}
          tone={unassigned > 0 ? 'warn' : 'good'}
          sub={roleCount(state, 'supervisor') > 0 ? 'há um supervisor' : 'sem supervisor'}
        />
      </div><OvertimePanel onlyPending/></>},
{label:"Funcionários",content:<><Card
        className="mb-5"
        title="Sua equipe"
        hint="Selecione uma pessoa para consultar a ficha, ajustar o salário ou mudar o posto."
      >
        {state.employees.length === 0 ? (
          <Empty>Ninguém contratado ainda. A fábrica está parada.</Empty>
        ) : (
          <ItemCatalog label="Fichas da equipe" items={state.employees.map(employee => ({
            id:employee.id, icon:employee.role, name:employee.name, notice:'staff-'+employee.id,
            status:employee.retention?.notice ? 'Aviso de saída' : employee.lowMoraleDays ? 'Satisfação crítica' :
              employee.retention?.request ? 'Pedido pendente' : undefined,
            detail:<EmployeeCard employee={employee} />
          }))} />
        )}
      </Card></>},
{label:"Contratação",content:<>{canHire ? (
        <RecruitmentBoundary>
          <RecruitmentCard />
          <CandidatePool />
        </RecruitmentBoundary>
      ) : (
        <Empty>Siga o roteiro de abertura para liberar a contratação.</Empty>
      )}</>},
{label:"Jornada",content:<><Schedule/><OvertimePanel/><p className="text-sm text-slate-300">Folgas e intervalos não entram na folha por hora. Solicitações de horas extras aparecem aqui e na fábrica às 17h para operadores do turno comercial com ordens pendentes.</p></>},
{label:"Delegação",content:<><DelegationCard /></>},
{label:"Clima",content:<><ClimateCard /></>},
{label:"Organização",content:<><Card
        className="mb-5"
        title="Como a fábrica está organizada"
        hint="Cada função faz uma coisa diferente pela operação. As vazias mostram o que você ainda não tem."
      >
        <OrgChart />
      </Card></>}]}/></div>
  );
}
