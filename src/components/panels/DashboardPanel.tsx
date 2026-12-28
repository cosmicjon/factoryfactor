import {Achievements} from '../Achievements'
import {staffedShift} from '../../game/schedule'
import {scheduleOf,outlook} from '../../game/closing'
import {needsDispatch,contractStock} from '../../game/finished-goods';
import { dateLabel, shortDate } from '../../game/calendar';
import { equipmentModel } from '../../game/content';
import { monthlyDebtService, totalDebt, valuation } from '../../game/finance';
import { KIND_ICON, inbox } from '../../game/inbox';
import { reputationTier } from '../../game/reputation';
import {storageAreas,points} from '../../game/warehouse'
import { useGame } from '../../game/context';
import {
  clockLabel,
  dailyOutputEstimate,
  dayOf,

  finishedTotal,
  formatInt,
  formatMoney,

  isRunningNow,
  kpis,
  plantCapacity,
} from '../../game/selectors';
import type { DailySnapshot } from '../../game/types';
import { GoalsCard } from '../GoalsCard';
import { ReputationCard } from '../ReputationCard';
import { Badge, Card, Empty, PageTitle, Row, Stat } from '../ui/kit';

function HistoryChart({ history, field, label, color }: {
  history: DailySnapshot[];
  field: 'produced' | 'revenue';
  label: string;
  color: string;
}) {
  if (history.length === 0) {
    return <Empty>Nenhum dia fechado ainda. O primeiro fechamento sai à meia-noite, na virada para {shortDate(2)}.</Empty>;
  }
  const max = Math.max(...history.map((h) => h[field]), 1);

  return (
    <div>
      <div className="flex h-36 items-end gap-1 rounded-lg bg-slate-900/60 p-2">
        {history.map((snapshot) => (
          <div
            key={snapshot.day}
            className="group relative flex-1"
            title={`${shortDate(snapshot.day)}: ${
              field === 'revenue' ? formatMoney(snapshot[field]) : `${snapshot[field].toFixed(0)} un.`
            }`}
          >
            <div
              className={`w-full rounded-t ${color} transition-all`}
              style={{ height: `${Math.max(2, (snapshot[field] / max) * 120)}px` }}
            />
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        {label} · {shortDate(history[0].day)} a {shortDate(history[history.length - 1].day)} · máximo{' '}
        {field === 'revenue' ? formatMoney(max) : `${max.toFixed(0)} un.`}
      </p>
    </div>
  );
}

export function DashboardPanel() {
  const { state, setView } = useGame();
  const indicators = kpis(state);
  const {positions,materialFree}=storageAreas(state);
  const today = dayOf(state.hour);

  const history = state.history.slice(-14);
  const company = valuation(state);
  const divida = totalDebt(state);

  // `at` guarda a hora absoluta para ordenar cronologicamente, e nao por texto.
  const upcoming: { at: number; when: string; what: string; tone: 'sky' | 'amber' | 'emerald' | 'rose' }[] = [];

  for (const contract of state.contracts.filter(c=>needsDispatch(state,c))) {
    const stock = contractStock(state,contract.productId,contract.id);
    upcoming.push({
      at: (contract.nextDueDay - 1) * 24,
      when: shortDate(contract.nextDueDay),
      what: `Entregar ${formatInt(contract.unitsPerDelivery)} peças para ${contract.client}`,
      tone: stock >= contract.unitsPerDelivery ? 'emerald' : 'rose',
    });
  }
  for (const shipment of state.shipments.filter((s) => s.status === 'em_transito')) {
    upcoming.push({
      at: shipment.arrivesAtHour,
      when: `${shortDate(dayOf(shipment.arrivesAtHour))} ${clockLabel(shipment.arrivesAtHour)}`,
      what: `${shipment.kind === 'entrega' ? 'Carga chega ao cliente' : 'Material entra no depósito'}: ${shipment.description}`,
      tone: 'sky',
    });
  }
  for (const eq of state.equipment.filter((e) => e.maintenanceUntil !== null)) {
    upcoming.push({
      at: eq.maintenanceUntil!,
      when: `${shortDate(dayOf(eq.maintenanceUntil!))} ${clockLabel(eq.maintenanceUntil!)}`,
      what: `${equipmentModel(eq.modelId).name} volta da oficina`,
      tone: 'amber',
    });
  }
  for (const loan of state.loans.filter((l) => l.status !== 'quitado')) {
    upcoming.push({
      at: (loan.nextPaymentDay - 1) * 24,
      when: shortDate(loan.nextPaymentDay),
      what: `Parcela de ${loan.lender}: ${formatMoney(loan.installment)}`,
      tone: state.cash >= loan.installment ? 'sky' : 'rose',
    });
  }
  const plan=outlook(state)
  for(const r of scheduleOf(state))upcoming.push({
   at:(r.date-1)*24,when:shortDate(r.date)+' · 00:00',
   what:r.names.join(' · ')+' · '+formatMoney(r.income-r.expenses),
   tone:state.cash+r.income<r.expenses?'rose':'sky'
  })
  for(const r of state.receivables)upcoming.push({at:(r.dueDay-1)*24,when:shortDate(r.dueDay),what:'Consignação · '+r.client+' · '+formatMoney(r.amount),tone:'emerald'})
  upcoming.sort((a, b) => a.at - b.at);

  // As pendências saem da mesma fonte da caixa de entrada: antes esta tela
  // reconstruía a lista por conta própria e as duas divergiam — o Dashboard
  // avisava de máquina parada que a coluna da direita não mencionava.
  const pendencias = inbox(state).filter((item) => item.priority !== 'baixa');

  return (
    <div>
      <PageTitle
        title="Visão geral"
        subtitle={`${dateLabel(today)}, ${clockLabel(state.hour)} — ${
          staffedShift(state) ? 'horário de trabalho' : 'fora do expediente'
        }.`}
      />

      <Achievements/>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Caixa"
          value={formatMoney(state.cash)}
          tone={state.cash > 10000 ? 'good' : state.cash > 0 ? 'warn' : 'bad'}
        />
        <Stat
          label="Produzindo agora"
          value={`${plantCapacity(state).toFixed(1)} peças/h`}
          sub={`${state.equipment.filter((e) => isRunningNow(state, e)).length} de ${state.equipment.length} máquinas · ${formatInt(dailyOutputEstimate(state))}/dia`}
        />
        <Stat
          label="Feito hoje"
          value={`${state.today.produced.toFixed(0)} peças`}
          sub={`vendidas ${state.today.sold.toFixed(0)}`}
        />
        <Stat
          label={'Fechamento · '+shortDate(plan.next.date)}
          value={formatMoney(plan.next.income-plan.next.expenses)}
          sub={'Caixa projetado '+formatMoney(state.cash+plan.next.income-plan.next.expenses)}
          tone={plan.lowest<0?'bad':'default'}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Precisa da sua atenção"
          hint="O que está travando ou prestes a travar a operação. O detalhe de cada item está na caixa de entrada."
        >
          {pendencias.length === 0 ? (
            <Empty>Nada travando a fábrica neste momento.</Empty>
          ) : (
            <ul className="space-y-2">
              {pendencias.slice(0, 6).map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setView(item.view)}
                    className={`flex w-full items-start gap-2 rounded-md border px-3 py-2 text-left text-sm transition ${
                      item.priority === 'alta'
                        ? 'border-rose-800/50 bg-rose-950/25 text-rose-200 hover:bg-rose-950/40'
                        : 'border-amber-800/50 bg-amber-950/25 text-amber-200 hover:bg-amber-950/40'
                    }`}
                  >
                    <span aria-hidden>{KIND_ICON[item.kind]}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{item.subject}</span>
                      <span className="mt-0.5 block text-xs opacity-70">{item.from}</span>
                    </span>
                    <span className="shrink-0 text-xs opacity-60">→</span>
                  </button>
                </li>
              ))}
              {pendencias.length > 6 && (
                <li className="px-1 text-xs text-slate-500">
                  e mais {pendencias.length - 6} na caixa de entrada.
                </li>
              )}
            </ul>
          )}
        </Card>

        <Card title="Agenda" hint="Fechamentos, entregas e compromissos por data.">
          {upcoming.length === 0 ? (
            <Empty>Nada agendado.</Empty>
          ) : (
            <ul className="space-y-2">
              {upcoming.slice(0, 8).map((item, index) => (
                <li
                  key={`${item.at}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-md bg-slate-900/50 px-3 py-2 text-sm"
                >
                  <span className="text-slate-300">{item.what}</span>
                  <Badge tone={item.tone}>{item.when}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

<details className="panel-details"><summary>Gráficos dos últimos dias</summary>      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Card title="Peças por dia" hint="O que saiu da linha em cada dia já fechado.">
          <HistoryChart history={history} field="produced" label="Peças produzidas" color="bg-sky-500" />
        </Card>
        <Card title="Receita por dia" hint="Inclui vendas ainda a receber.">
          <HistoryChart history={history} field="revenue" label="Receita" color="bg-emerald-500" />
        </Card>
      </div>

</details><details className="panel-details"><summary>Metas e reputação</summary>      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <GoalsCard />
        <ReputationCard />
      </div>

</details><details className="panel-details"><summary>Patrimônio e números da fábrica</summary>      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Números da fábrica">
          <div className="grid gap-x-6 md:grid-cols-2">
            <div>
              <Row label="Peças prontas" value={`${formatInt(finishedTotal(state))}`} />
              <Row label="Porta-paletes ocupados" value={`${positions.occupied}/${positions.slots}${positions.floor?' · +'+positions.floor+' no piso':''}`} />
              <Row label="Insumos · espaço livre" value={points(Math.max(0,materialFree))+' pts'} />
              <Row
                label="Acabamento médio"
                value={indicators.quality > 0 ? indicators.quality.toFixed(0) : '—'}
              />
            </div>
            <div>
              <Row label="Clientes fixos" value={`${indicators.activeContracts}`} />
              <Row label="Cargas na estrada" value={`${indicators.ordersInTransit}`} />
              <Row
                label="Reputação"
                hint={reputationTier(state.reputation).name.toLowerCase()}
                value={`${state.reputation.toFixed(0)} / 100`}
              />
            </div>
          </div>
        </Card>

        <Card
          title="Capital da empresa"
          hint="O que a fábrica vale, o que ela deve e de quem é cada pedaço."
        >
          <Row
            label="Avaliação da empresa"
            hint="patrimônio, dívida e resultado recorrente"
            value={formatMoney(company.value)}
          />
          <Row
            label="Sua participação"
            hint={
              state.shareholders.length > 0
                ? `${state.shareholders.length} investidor(es) no capital`
                : 'capital 100% seu'
            }
            value={`${((state.founderEquity ?? 1) * 100).toFixed(0)}%`}
          />
          <Row
            label="Dívida de financiamento"
            hint={divida > 0 ? `${formatMoney(monthlyDebtService(state))} por mês` : 'sem crédito tomado'}
            value={formatMoney(divida)}
          />
          <Row label="Máquinas no galpão" value={`${state.equipment.length}`} />
          <Row label="Projetos de produto concluídos" value={`${state.completedBlueprints.length}`} />
        </Card>
      </div>
</details>    </div>
  );
}
