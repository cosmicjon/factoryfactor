import { roleModel } from '../game/content';
import {
  DELEGATION_AREAS,
  delegateFor,
  delegateSummary,
  isDelegated,
} from '../game/delegation';
import { useGame } from '../game/context';
import { Badge, Card } from './ui/kit';

/**
 * Piloto automático por área. Só liga quando existe alguém contratado para a
 * função — e quem decide passa a ser aquela pessoa, com a experiência que tem.
 * A régua da direita mostra exatamente o que essa experiência compra.
 */
export function DelegationCard() {
  const { state, dispatch } = useGame();

  return (
    <Card
      className="mb-5"
      title="Delegar áreas"
      hint="Cada área que você entrega a alguém deixa de precisar da sua atenção — e passa a render o que aquela pessoa rende."
    >
      <div className="space-y-3">
        {DELEGATION_AREAS.map((area) => {
          const pessoa = delegateFor(state, area.id);
          const ligada = isDelegated(state, area.id);
          const cargo = roleModel(area.role);

          return (
            <div
              key={area.id}
              className={`rounded-lg border p-3 ${
                ligada
                  ? 'border-emerald-800/60 bg-emerald-950/20'
                  : pessoa
                    ? 'border-slate-700/50 bg-slate-900/50'
                    : 'border-dashed border-slate-700 bg-slate-900/30'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="flex items-center gap-2 text-sm font-medium text-slate-100">
                    {area.name}
                    {ligada && <Badge tone="emerald">no automático</Badge>}
                  </h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{area.what}</p>
                </div>

                {pessoa ? (
                  <label className="flex shrink-0 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={ligada}
                      onChange={(e) =>
                        dispatch({
                          type: 'SET_DELEGATION',
                          area: area.id,
                          enabled: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-emerald-500"
                    />
                    <span className="text-xs text-slate-300">Delegar</span>
                  </label>
                ) : (
                  <Badge tone="amber">precisa de {cargo.name}</Badge>
                )}
              </div>

              {pessoa ? (
                <div className="mt-2 rounded-md bg-slate-900/60 px-3 py-2">
                  <p className="text-xs text-slate-300">
                    <span className="font-medium text-slate-100">{pessoa.name}</span> · experiência{' '}
                    {pessoa.skill} de 100
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Com essa experiência, {delegateSummary(area.id, pessoa.skill)}.
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{area.skillEffect}</p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  Contrate um {cargo.name} para poder delegar esta área.
                </p>
              )}

              <p className="mt-2 text-[11px] text-slate-500">Continua com você: {area.limit}</p>
            </div>
          );
        })}
      </div>

      <p className="mt-3 text-xs text-slate-500">
        Delegar não muda as regras do jogo: o delegado paga os mesmos preços e respeita o mesmo
        caixa e o mesmo espaço de galpão que você. Se ele errar, aparece no histórico com o nome
        dele.
      </p>
    </Card>
  );
}
