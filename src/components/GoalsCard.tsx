import { useGame } from '../game/context';
import { goalProgress, goals } from '../game/goals';
import { Card } from './ui/kit';

/**
 * Depois do roteiro de abertura o jogo ficava sem direção nenhuma. Este cartão
 * mostra os próximos objetivos concretos, com o número que falta para cada um.
 */
export function GoalsCard({ limit = 3 }: { limit?: number }) {
  const { state } = useGame();
  const list = goals(state);
  const pending = list.filter((g) => !g.done).slice(0, limit);
  const done = list.filter((g) => g.done);

  return (
    <Card
      title="Metas"
      hint="O que a fábrica precisa alcançar agora. Nenhuma delas tem prazo — só ordem de importância."
    >
      {pending.length === 0 ? (
        <p className="rounded-lg border border-emerald-800/50 bg-emerald-950/25 p-3 text-sm text-emerald-200">
          Todas as metas cumpridas. A fábrica está de pé e o catálogo inteiro liberado.
        </p>
      ) : (
        <ul className="space-y-3">
          {pending.map((goal) => (
            <li key={goal.id} className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
              <div className="flex items-baseline justify-between gap-3">
                <h4 className="text-sm font-medium text-slate-100">{goal.title}</h4>
                <span className="shrink-0 text-xs tabular-nums text-slate-400">{goal.display}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{goal.why}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-700/70">
                <div
                  className="h-full rounded-full bg-sky-500 transition-[width] duration-500"
                  style={{ width: `${goalProgress(goal) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <p className="mt-3 text-xs text-emerald-400">
          ✓ Cumpridas: {done.map((g) => g.title).join(' · ')}
        </p>
      )}
    </Card>
  );
}
