import { useGame } from '../game/context';
import { punctuality, reputationReport } from '../game/reputation';
import { Badge, Card } from './ui/kit';

/**
 * Reputação aberta em fatores.
 *
 * A reputação decide quem atende o telefone da fábrica: quais compradores,
 * quais tipos de contrato, quais bancos e quais fundos. Deixá-la como um número
 * solto na barra lateral escondia justamente isso — o jogador via 47 subir para
 * 49 e não fazia ideia do que tinha feito para merecer.
 *
 * Aqui cada fator aparece com o quanto está rendendo, o quanto poderia render e
 * o que fazer para melhorar.
 */
export function ReputationCard() {
  const { state } = useGame();
  const report = reputationReport(state);
  const record = state.deliveryRecord;
  const total = record.onTime + record.late;
  const subindo = report.target > state.reputation;

  return (
    <Card
      title="Reputação na praça"
      hint="Decide quais compradores atendem a fábrica, quais tipos de contrato aparecem e quais bancos emprestam."
      action={<Badge tone={state.reputation >= 65 ? 'emerald' : 'sky'}>{report.tier}</Badge>}
    >
      <div className="mb-3 rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-2xl font-bold tabular-nums text-slate-100">
            {state.reputation.toFixed(0)}
            <span className="ml-1 text-sm font-normal text-slate-500">de 100</span>
          </span>
          <span
            className={`text-xs tabular-nums ${subindo ? 'text-emerald-400' : 'text-amber-400'}`}
          >
            {subindo ? '▲' : '▼'} caminhando para {report.target.toFixed(0)}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{report.tierHint}</p>
        {total > 0 && (
          <p className="mt-1.5 text-[11px] text-slate-500">
            {record.onTime} entrega(s) no prazo e {record.late} atrasada(s) —{' '}
            {(punctuality(state) * 100).toFixed(0)}% de pontualidade
            {record.broken > 0 && ` · ${record.broken} contrato(s) rompido(s)`}.
          </p>
        )}
      </div>

      <ul className="space-y-2.5">
        {report.factors.map((factor) => {
          const pct = factor.max > 0 ? Math.max(0, (factor.points / factor.max) * 100) : 0;
          const tone = pct >= 75 ? 'bg-emerald-500' : pct >= 40 ? 'bg-amber-500' : 'bg-rose-500';
          return (
            <li key={factor.id}>
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="text-slate-300">{factor.label}</span>
                <span className="shrink-0 tabular-nums text-slate-400">
                  {factor.points.toFixed(0)} de {factor.max}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-700/70">
                <div
                  className={`h-full rounded-full transition-[width] duration-500 ${tone}`}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>
              {pct < 75 && (
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{factor.advice}</p>
              )}
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
        A reputação caminha devagar até o alvo no fechamento de cada dia. Subir custa semanas de
        entrega no prazo; cair custa uma carga perdida.
      </p>
    </Card>
  );
}
