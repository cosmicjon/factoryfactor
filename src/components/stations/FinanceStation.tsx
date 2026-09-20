import { HorizontalPanels, PanelActions } from '../ui/HorizontalPanels';
import { useState } from 'react';

import { operationalDiagnosis } from '../../game/advisory';
import { DAYS_PER_MONTH, gameDate, shortDate } from '../../game/calendar';
import {
  CREDIT_UNLOCK_DAY,
  EQUITY_UNLOCK_DAY,
  INVESTORS,
  LENDERS,
  MIN_FOUNDER_EQUITY,
  creditLimit,
  debtPressure,
  installmentBreakdown,
  installmentFor,
  investorOffer,
  missingForInvestor,
  missingForLender,
  monthlyDebtService,
  totalDebt,
  valuation,
} from '../../game/finance';
import { useGame } from '../../game/context';
import {
  categoryLabel,
  dayOf,
  dre,
  formatMoney,
  isUnlocked,
  kpis,
  stockValue,
} from '../../game/selectors';
import type { Loan } from '../../game/types';
import { Badge, Bar, Button, Card, Empty, PageTitle, Row, Slider, Stat } from '../ui/kit';

const PERIODS = [
  { days: 1, label: 'Hoje' },
  { days: 7, label: '7 dias' },
  { days: DAYS_PER_MONTH, label: 'Mês' },
];

function DreTable({ days }: { days: number }) {
  const { state } = useGame();
  const report = dre(state, days);

  if (report.totalRevenue === 0 && report.totalExpenses === 0) {
    return <Empty>Nada aconteceu no período — nem venda, nem custo.</Empty>;
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-400">
          Quanto a fábrica ganhou
        </p>
        {report.revenue.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhuma venda no período.</p>
        ) : (
          report.revenue.map((line) => (
            <Row key={line.category} label={line.label} value={formatMoney(line.amount)} />
          ))
        )}
        <Row
          label={<span className="font-semibold text-slate-200">Total que entrou</span>}
          value={formatMoney(report.totalRevenue)}
        />
      </div>

      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-rose-400">
          Quanto custou para produzir e operar
        </p>
        {report.expenses.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhum custo no período.</p>
        ) : (
          report.expenses.map((line) => (
            <Row key={line.category} label={line.label} value={`(${formatMoney(line.amount)})`} />
          ))
        )}
        <Row
          label={<span className="font-semibold text-slate-200">Total que saiu</span>}
          value={`(${formatMoney(report.totalExpenses)})`}
        />
      </div>

      <div className="rounded-lg border border-slate-600 bg-slate-900/70 p-3">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-semibold text-slate-200">Sobrou no período</span>
          <span
            className={`text-lg font-bold tabular-nums ${
              report.result >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatMoney(report.result)}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          De cada R$ 100 vendidos, sobraram R$ {(report.margin * 100).toFixed(0)} · dias{' '}
          {report.from} a {report.to}
        </p>
      </div>
    </div>
  );
}

/** Um financiamento em curso, com o que já foi pago e o que falta. */
function LoanRow({ loan }: { loan: Loan }) {
  const { state, dispatch } = useGame();
  const { interest, principal } = installmentBreakdown(loan);
  const podeQuitar = state.cash >= loan.outstanding;

  return (
    <div
      className={`rounded-lg border p-3 ${
        loan.status === 'inadimplente'
          ? 'border-rose-800/60 bg-rose-950/25'
          : 'border-slate-700/50 bg-slate-900/50'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-medium text-slate-100">{loan.lender}</h4>
          <p className="text-xs text-slate-400">
            {formatMoney(loan.principal)} tomados em {shortDate(loan.startDay)} ·{' '}
            {(loan.monthlyRate * 100).toFixed(1)}% ao mês
          </p>
        </div>
        <Badge tone={loan.status === 'inadimplente' ? 'rose' : 'sky'}>
          {loan.status === 'inadimplente' ? 'parcela em atraso' : 'em dia'}
        </Badge>
      </div>

      <div className="mt-3">
        <Bar
          label="Parcelas pagas"
          value={loan.installmentsPaid}
          max={loan.termMonths}
          display={`${loan.installmentsPaid} de ${loan.termMonths}`}
          tone="blue"
        />
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-3 text-[11px] text-slate-400 sm:grid-cols-4">
        <span>Saldo devedor {formatMoney(loan.outstanding)}</span>
        <span>Parcela {formatMoney(loan.installment)}</span>
        <span>
          Próxima {shortDate(loan.nextPaymentDay)} (d{loan.nextPaymentDay})
        </span>
        <span>
          Juro {formatMoney(interest)} · amort. {formatMoney(principal)}
        </span>
      </div>

      <div className="mt-3 flex justify-end">
        <Button
          size="sm"
          variant="ghost"
          disabled={!podeQuitar}
          title={
            podeQuitar
              ? 'Paga o saldo devedor à vista e encerra os juros'
              : `Faltam ${formatMoney(loan.outstanding - state.cash)} no caixa`
          }
          onClick={() => dispatch({ type: 'SETTLE_LOAN', loanId: loan.id })}
        >
          Quitar antecipado · {formatMoney(loan.outstanding)}
        </Button>
      </div>
    </div>
  );
}

/** Mesa de crédito: as três instituições, o que cada uma exige e o simulador. */
function CreditCard() {
  const { state, dispatch } = useGame();
  const [lenderId, setLenderId] = useState<string>(LENDERS[0].lenderId);
  const [amount, setAmount] = useState<number | null>(null);
  const [term, setTerm] = useState<number | null>(null);

  const lender = LENDERS.find((l) => l.lenderId === lenderId) ?? LENDERS[0];
  const missing = missingForLender(state, lender);
  const limit = creditLimit(state, lender);
  const liberado = missing.length === 0 && limit >= 1000;

  const principal = Math.min(limit, amount ?? limit);
  const termMonths = term ?? lender.terms[0];
  const installment = installmentFor(principal, lender.monthlyRate, termMonths);
  const totalPago = installment * termMonths;

  return (
    <Card
      className="mb-5"
      title="Mesa de crédito"
      hint="Dinheiro de terceiro entra inteiro no caixa e sai em parcela fixa todo mês, tenha a fábrica vendido ou não. É alavanca e é corda."
    >
      <div className="mb-4 grid gap-2 md:grid-cols-3">
        {LENDERS.map((option) => {
          const faltando = missingForLender(state, option);
          const disponivel = faltando.length === 0 && creditLimit(state, option) >= 1000;
          const ativo = option.lenderId === lenderId;

          return (
            <button
              key={option.lenderId}
              type="button"
              onClick={() => {
                setLenderId(option.lenderId);
                setAmount(null);
                setTerm(null);
              }}
              className={`rounded-lg border p-3 text-left transition ${
                ativo
                  ? 'border-sky-500 bg-sky-950/40'
                  : disponivel
                    ? 'border-slate-700 bg-slate-900/50 hover:border-slate-600'
                    : 'border-dashed border-slate-700 bg-slate-900/30'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p
                  className={`text-sm font-medium ${disponivel ? 'text-slate-100' : 'text-slate-400'}`}
                >
                  {option.name}
                </p>
                <Badge tone={disponivel ? 'emerald' : 'slate'}>
                  {disponivel ? 'liberado' : 'bloqueado'}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-slate-400">{option.summary}</p>
              <p className="mt-1 text-[11px] tabular-nums text-slate-500">
                {(option.monthlyRate * 100).toFixed(1)}% ao mês · até{' '}
                {formatMoney(option.maxPrincipal)}
              </p>
              {!disponivel && faltando.length > 0 && (
                <p className="mt-1 text-[11px] text-amber-300">▸ falta {faltando.join(' · ')}</p>
              )}
            </button>
          );
        })}
      </div>

      <div className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
        <p className="text-xs leading-relaxed text-slate-400">{lender.description}</p>

        {!liberado ? (
          <p className="mt-3 rounded-md bg-amber-950/40 px-3 py-2 text-xs text-amber-300">
            {missing.length > 0
              ? `${lender.name} ainda não atende esta fábrica: falta ${missing.join(' · ')}.`
              : `${lender.name} não tem limite disponível hoje — o faturamento médio dos últimos ` +
                '30 dias não sustenta uma nova linha, ou a fábrica já está no teto da instituição.'}
          </p>
        ) : (
          <>
            <div className="mt-4 grid gap-5 md:grid-cols-2">
              <Slider
                label="Quanto tomar"
                min={1000}
                max={Math.max(1000, limit)}
                step={1000}
                value={principal}
                display={`${formatMoney(principal)} de ${formatMoney(limit)} disponíveis`}
                onChange={(value) => setAmount(Math.round(value))}
              />
              <div>
                <p className="mb-2 text-xs text-slate-400">Em quantos meses pagar</p>
                <div className="flex flex-wrap gap-2">
                  {lender.terms.map((option) => (
                    <Button
                      key={option}
                      size="sm"
                      variant={termMonths === option ? 'primary' : 'ghost'}
                      onClick={() => setTerm(option)}
                    >
                      {option} meses
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Stat
                label="Parcela mensal"
                value={formatMoney(installment)}
                sub={`a cada ${DAYS_PER_MONTH} dias`}
              />
              <Stat
                label="Total a devolver"
                value={formatMoney(totalPago)}
                sub={`${formatMoney(totalPago - principal)} só de juros`}
                tone="warn"
              />
              <Stat
                label="Taxa de abertura"
                value={formatMoney(principal * lender.openingFee)}
                sub="cobrada na liberação"
              />
            </div>

            <p className="mt-3 text-xs text-slate-500">
              Depois deste crédito, a fábrica pagaria{' '}
              {formatMoney(monthlyDebtService(state) + installment)} por mês em parcela.
            </p>

            <div className="mt-3 flex justify-end">
              <Button
                onClick={() =>
                  dispatch({
                    type: 'TAKE_LOAN',
                    lenderId: lender.lenderId,
                    principal,
                    termMonths,
                  })
                }
              >
                Contratar {formatMoney(principal)}
              </Button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

/** Avaliação da empresa e a mesa de investidores. */
function EquityCard() {
  const { state, dispatch } = useGame();
  const report = valuation(state);
  const founder = state.founderEquity ?? 1;

  return (
    <>
      <Card
        className="mb-5"
        title="Quanto a empresa vale"
        hint="A mesma conta que qualquer comprador faria: patrimônio, menos dívida, mais o resultado recorrente multiplicado pela confiança que a fábrica inspira."
      >
        <div className="mb-3 grid gap-3 sm:grid-cols-3">
          <Stat label="Avaliação" value={formatMoney(report.value)} tone="good" />
          <Stat
            label="Sua participação"
            value={`${(founder * 100).toFixed(0)}%`}
            sub={`vale ${formatMoney(report.value * founder)}`}
          />
          <Stat
            label="Múltiplo do resultado"
            value={`${report.multiple.toFixed(1)}×`}
            sub="cresce com reputação e sustentabilidade"
          />
        </div>

        {report.lines.map((line) => (
          <Row
            key={line.label}
            label={line.label}
            hint={line.hint}
            value={
              <span className={line.amount < 0 ? 'text-rose-400' : undefined}>
                {line.amount < 0 ? `(${formatMoney(-line.amount)})` : formatMoney(line.amount)}
              </span>
            }
          />
        ))}

        {report.annualEarnings <= 0 && (
          <p className="mt-3 rounded-md bg-amber-950/40 px-3 py-2 text-xs text-amber-300">
            A operação não deu lucro nos últimos 30 dias, então a empresa vale apenas o que tem de
            patrimônio. Investidor compra resultado recorrente — não máquina parada.
          </p>
        )}
      </Card>

      {state.shareholders.length > 0 && (
        <Card
          className="mb-5"
          title="Quem já é sócio"
          hint="Cada dia que fecha no azul distribui a fatia contratada antes de sobrar para reinvestimento."
        >
          {state.shareholders.map((holder) => {
            const date = gameDate(holder.enteredDay);
            return (
              <Row
                key={holder.investorId}
                label={holder.name}
                hint={`entrou em ${date.monthShort}/A${date.year} com ${formatMoney(holder.invested)}`}
                value={`${(holder.equity * 100).toFixed(0)}% · ${formatMoney(
                  holder.dividendsPaid,
                )} em dividendos`}
              />
            );
          })}
        </Card>
      )}

      <Card
        className="mb-5"
        title="Fundos avaliando a empresa"
        hint="Diferente do empréstimo, aporte não se paga de volta: troca-se uma fatia da empresa — e do resultado de todo dia no azul — por dinheiro que não cobra parcela."
      >
        <div className="space-y-3">
          {INVESTORS.map((investor) => {
            const missing = missingForInvestor(state, investor);
            const offer = investorOffer(state, investor);
            const jaSocio = state.shareholders.some((h) => h.investorId === investor.investorId);
            const liberado = missing.length === 0;

            return (
              <div
                key={investor.investorId}
                className={`rounded-lg border p-3 ${
                  jaSocio
                    ? 'border-emerald-800/60 bg-emerald-950/25'
                    : liberado
                      ? 'border-slate-700/50 bg-slate-900/50'
                      : 'border-dashed border-slate-700 bg-slate-900/30'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4
                      className={`text-sm font-medium ${liberado || jaSocio ? 'text-slate-100' : 'text-slate-400'}`}
                    >
                      {investor.name}
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-400">{investor.thesis}</p>
                  </div>
                  <Badge tone={jaSocio ? 'emerald' : liberado ? 'sky' : 'slate'}>
                    {jaSocio ? 'já é sócio' : liberado ? 'quer conversar' : 'bloqueado'}
                  </Badge>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  {investor.description}
                </p>

                {liberado && !jaSocio && (
                  <>
                    <div className="mt-3 grid gap-2 text-[11px] text-slate-400 sm:grid-cols-4">
                      <span>Aporte {formatMoney(offer.amount)}</span>
                      <span>Fatia {(offer.equity * 100).toFixed(0)}%</span>
                      <span>Avaliação {formatMoney(offer.pricedValuation)}</span>
                      <span>Você fica com {(offer.founderAfter * 100).toFixed(0)}%</span>
                    </div>
                    <p className="mt-2 rounded-md bg-amber-950/30 px-3 py-2 text-[11px] text-amber-300/90">
                      Em troca: {investor.demands} Dividendo de{' '}
                      {(investor.dividendShare * 100).toFixed(0)}% do resultado de cada dia no azul,
                      para sempre.
                    </p>
                    <div className="mt-3 flex justify-end">
                      <Button
                        onClick={() =>
                          dispatch({ type: 'ACCEPT_INVESTOR', investorId: investor.investorId })
                        }
                      >
                        Aceitar aporte de {formatMoney(offer.amount)}
                      </Button>
                    </div>
                  </>
                )}

                {!liberado && !jaSocio && (
                  <p className="mt-2 text-xs text-amber-300">▸ falta {missing.join(' · ')}</p>
                )}
              </div>
            );
          })}
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Você nunca pode cair abaixo de {MIN_FOUNDER_EQUITY * 100}% da empresa — a fábrica continua
          sendo sua.
        </p>
      </Card>
    </>
  );
}

export function FinanceStation() {
  const { state } = useGame();
  const [days, setDays] = useState(7);
  const [filter, setFilter] = useState<string>('todas');

  const indicators = kpis(state);
  const week = dre(state, 7);
  const notes = operationalDiagnosis(state);
  const today = dayOf(state.hour);
  const date = gameDate(today);

  const credito = isUnlocked(state, 'financiamento');
  const capital = isUnlocked(state, 'acionistas');
  const divida = totalDebt(state);

  // Lançamentos de resultado (material aplicado nas peças) não mexem no caixa
  // e por isso ficam fora do extrato — eles aparecem no resultado do período.
  const cashEntries = state.ledger.filter((e) => (e.flow ?? 'ambos') !== 'resultado');
  const entries = [...cashEntries]
    .reverse()
    .filter((e) => filter === 'todas' || e.category === filter)
    .slice(0, 40);

  const categories = [...new Set(cashEntries.map((e) => e.category))];

  return (
    <div className="station-paged"><PageTitle
        title="📊 Finanças"
        subtitle="Duas contas diferentes: o extrato mostra o dinheiro entrando e saindo do caixa; o resultado mostra se a operação se paga."
      />
<HorizontalPanels label="Seções do painel" tabs={[{label:"Resumo",content:<><PanelActions actions={[{"tab": "Extrato", "label": "Consultar extrato"}, {"tab": "Resultado", "label": "Ver lucro e gastos"}]}/><div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Stat
          label="Caixa"
          value={formatMoney(state.cash)}
          tone={state.cash > 10000 ? 'good' : state.cash > 0 ? 'warn' : 'bad'}
        />
        <Stat
          label="O caixa dura"
          value={
            Number.isFinite(indicators.cashRunwayDays)
              ? `${indicators.cashRunwayDays.toFixed(0)} dias`
              : '—'
          }
          sub="no ritmo de gasto da última semana"
          tone={indicators.cashRunwayDays > 20 ? 'good' : 'warn'}
        />
        <Stat
          label="Sobrou nos últimos 7 dias"
          value={formatMoney(week.result)}
          tone={week.result >= 0 ? 'good' : 'bad'}
          sub={`R$ ${(week.margin * 100).toFixed(0)} a cada R$ 100 vendidos`}
        />

        <Stat
          label="A receber de consignação"
          value={formatMoney(state.receivables.reduce((sum, r) => sum + r.amount, 0))}
          sub={
            state.receivables.length > 0
              ? `${state.receivables.length} ${state.receivables.length===1?'nota em aberto':'notas em aberto'}`
              : 'nenhuma nota em aberto'
          }
          tone={state.receivables.length > 0 ? 'warn' : 'default'}
        />
        <Stat
          label="Material parado no depósito"
          value={formatMoney(stockValue(state))}
          sub="dinheiro já gasto que ainda não virou peça"
        />
        <Stat
          label="Dívida de financiamento"
          value={formatMoney(divida)}
          sub={
            divida > 0
              ? `${formatMoney(monthlyDebtService(state))}/mês · ${(debtPressure(state) * 100).toFixed(0)}% do faturamento`
              : 'nenhum financiamento em aberto'
          }
          tone={divida === 0 ? 'good' : debtPressure(state) > 0.35 ? 'bad' : 'warn'}
        />
      </div></>},
{label:"Resultado",content:<><Card
        className="mb-5"
        title="Resultado do período"
        hint="Comprar material não conta como custo aqui — encher o depósito é trocar dinheiro por estoque. O custo aparece no dia em que o material vira peça. Investimento, crédito e aporte ficam de fora."
        action={
          <div className="flex gap-1">
            {PERIODS.map((p) => (
              <Button
                key={p.days}
                size="sm"
                variant={days === p.days ? 'primary' : 'ghost'}
                onClick={() => setDays(p.days)}
              >
                {p.label}
              </Button>
            ))}
          </div>
        }
      >
        <DreTable days={days} />
      </Card></>},
{label:"A receber",content:<>{state.receivables.length > 0 && (
        <Card
          className="mb-5"
          title="Vendas entregues que ainda não viraram dinheiro"
          hint="Consignação: a carga já saiu e o cliente só paga depois de revender. Até lá, a fábrica banca tudo."
        >
          {[...state.receivables]
            .sort((a, b) => a.dueDay - b.dueDay)
            .map((nota) => (
              <Row
                key={nota.id}
                label={nota.client}
                hint={nota.description}
                value={`${formatMoney(nota.amount)} em ${shortDate(nota.dueDay)}`}
              />
            ))}
        </Card>
      )}{state.receivables.length === 0 && <p>Nenhum valor a receber.</p>}</>},
{label:"Financiamentos",content:<>{state.loans.length > 0 && (
        <Card
          className="mb-5"
          title="Financiamentos em curso"
          hint="A parcela é debitada a cada 30 dias, com o caixa que houver. Juros entram no resultado; a amortização só abate dívida."
        >
          <div className="space-y-3">
            {state.loans.map((loan) => (
              <LoanRow key={loan.id} loan={loan} />
            ))}
          </div>
        </Card>
      )}{state.loans.length === 0 && <p>Nenhum financiamento em curso.</p>}</>},
{label:"Crédito",content:<>{credito ? (
        <CreditCard />
      ) : (
        <Card
          className="mb-5"
          title="Mesa de crédito"
          hint="Banco não empresta para fábrica recém-aberta."
        >
          <Empty>
            Nenhuma instituição atende esta fábrica ainda. A mesa de crédito abre com{' '}
            {CREDIT_UNLOCK_DAY} dias de operação — faltam {Math.max(0, CREDIT_UNLOCK_DAY - today)}.
          </Empty>
        </Card>
      )}</>},
{label:"Acionistas",content:<>{capital ? (
        <EquityCard />
      ) : (
        <Card
          className="mb-5"
          title="Entrada de acionistas"
          hint="Fundo de participação só olha empresa com um ano de estrada e resultado recorrente."
        >
          <Empty>
            A mesa de investidores abre com {EQUITY_UNLOCK_DAY} dias (1 ano) de operação. Hoje é{' '}
            {date.dayOfMonth} de {date.monthName} do ano {date.year} — faltam{' '}
            {Math.max(0, EQUITY_UNLOCK_DAY - today)} dias.
          </Empty>
        </Card>
      )}</>},
{label:"Diagnóstico",content:<><Card
        className="mb-5"
        title="Diagnóstico da operação"
        hint="Leitura por área, tirada dos seus números de agora. Cada linha diz o que está acontecendo e o que fazer a respeito."
      >
        <div className="space-y-3">
          {notes.map((note, index) => (
            <div
              key={`${note.area}-${index}`}
              className={`rounded-lg border p-3 ${
                note.tone === 'positivo'
                  ? 'border-emerald-800/60 bg-emerald-950/30'
                  : note.tone === 'negativo'
                    ? 'border-rose-800/60 bg-rose-950/30'
                    : 'border-slate-700 bg-slate-900/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-medium text-slate-100">{note.message}</h4>
                <Badge
                  tone={
                    note.tone === 'positivo' ? 'emerald' : note.tone === 'negativo' ? 'rose' : 'slate'
                  }
                >
                  {note.area}
                </Badge>
              </div>
              {note.action && (
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{note.action}</p>
              )}
            </div>
          ))}
        </div>
      </Card></>},
{label:"Extrato",content:<><Card
        title="Extrato do caixa"
        hint="Todo dinheiro que entrou e saiu, do mais recente para o mais antigo."
        action={
          <select
            className="rounded-md border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-slate-100"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="todas">Tudo</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
        }
      >
        {entries.length === 0 ? (
          <Empty>Nenhuma movimentação deste tipo.</Empty>
        ) : (
          <div className="max-h-96 overflow-y-auto pr-1">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-800 text-left text-[11px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="py-1.5 pr-2 font-medium">Quando</th>
                  <th className="py-1.5 pr-2 font-medium">Tipo</th>
                  <th className="py-1.5 pr-2 font-medium">O que foi</th>
                  <th className="py-1.5 text-right font-medium">Valor</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id} className="border-b border-slate-700/40 last:border-0">
                    <td className="py-1.5 pr-2 font-mono text-xs text-slate-500">
                      {shortDate(entry.day)} {String(entry.hour).padStart(2, '0')}h
                    </td>
                    <td className="py-1.5 pr-2 text-xs text-slate-400">
                      {categoryLabel(entry.category)}
                    </td>
                    <td className="py-1.5 pr-2 text-slate-300">{entry.description}</td>
                    <td
                      className={`py-1.5 text-right tabular-nums ${
                        entry.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {entry.amount >= 0 ? '' : '('}
                      {formatMoney(Math.abs(entry.amount))}
                      {entry.amount >= 0 ? '' : ')'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-slate-500">
          Hoje é {date.dayOfMonth} de {date.monthName}, ano {date.year} (dia {today} de operação) ·{' '}
          {state.ledger.length} movimentações guardadas
        </p>
      </Card></>}]}/></div>
  );
}
