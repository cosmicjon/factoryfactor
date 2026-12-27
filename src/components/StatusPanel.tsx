import {staffedShift} from '../game/schedule'
import { gameDate } from '../game/calendar';
import {storageAreas} from '../game/warehouse'
import { totalDebt } from '../game/finance';
import { QUIT_THRESHOLD } from '../game/morale';
import { reputationTier } from '../game/reputation';
import { useGame } from '../game/context';
import {
  averageMorale,
  dailyOutputEstimate,
  finishedTotal,
  formatInt,
  formatMoney,

  isRunningNow,
  nominalCapacity,
  plantCapacity,
  plantQuality,

} from '../game/selectors';
import { Bar, Row } from './ui/kit';

export function StatusPanel() {
  const { state } = useGame();

  const running = state.equipment.filter((e) => isRunningNow(state, e)).length;
  const capacity = plantCapacity(state);
  const nominal = Math.max(nominalCapacity(state), 0.001);
  const quality = plantQuality(state);
  const morale = averageMorale(state);
  const {positions:{occupied:used,slots:total}}=storageAreas(state);
  const inTransit = state.shipments.filter((s) => s.status === 'em_transito').length;
  const tired = state.employees.filter((e) => Math.max(e.fatigue,e.life?.mental??0) > 60).length;
  const insatisfeitos = state.employees.filter((e) => e.morale < QUIT_THRESHOLD).length;
  const date = gameDate(Math.floor(state.hour / 24) + 1);
  const divida = totalDebt(state);
  const faixa = reputationTier(state.reputation);

  return (
    <section className="shrink-0 rounded-xl border border-slate-700/60 bg-slate-800/70 p-4 lg:mb-1">
      <h3 className="mb-3 font-semibold text-slate-100">Como está a fábrica</h3>

      <div className="space-y-3">
        <Bar
          label="Produzindo agora"
          value={capacity}
          max={nominal}
          display={`${capacity.toFixed(1)} peças/h`}
          tone="blue"
        />
        <Bar
          label="Posições ocupadas · porta-paletes"
          value={used}
          max={total}
          display={`${formatInt(used)} / ${formatInt(total)}`}
          tone={used / total > 0.9 ? 'rose' : 'amber'}
        />
        <Bar
          label="Acabamento"
          value={quality}
          display={quality > 0 ? `${quality.toFixed(0)} de 100` : '—'}
        />
        <Bar
          label="Satisfação da equipe"
          value={morale}
          display={state.employees.length > 0 ? morale<45?"Baixa":morale<65?"Regular":"Boa" : 'sem equipe'}
          tone="violet"
        />
      </div>

      <div className="mt-4">
        <Row
          label="Máquinas"
          value={`${running} de ${state.equipment.length} rodando`}
          hint={staffedShift(state) ? 'horário de trabalho' : 'fora do expediente'}
        />
        <Row label="Equipe" value={`${state.employees.length} pessoa(s)`} />
        <Row
          label="Entrega por dia"
          hint="média realizada, não o teto das máquinas"
          value={`${formatInt(dailyOutputEstimate(state))} peças`}
        />
        <Row label="Peças prontas" value={`${formatInt(finishedTotal(state))}`} />
        <Row label="Cargas na estrada" value={formatInt(inTransit)} />
        <Row
          label="Reputação"
          hint={faixa.name.toLowerCase()}
          value={`${state.reputation.toFixed(0)} / 100`}
        />
        {divida > 0 && <Row label="Dívida" value={formatMoney(divida)} />}
        <Row
          label="Calendário"
          value={`${date.dayOfMonth} ${date.monthShort} · ano ${date.year}`}
        />
      </div>

      {insatisfeitos > 0 && (
        <p className="mt-3 rounded-md bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
          {insatisfeitos} pessoa(s) com satisfação crítica. Quem passa dias
          assim pede demissão e leva a experiência junto — veja o clima na estação Equipe.
        </p>
      )}

      {tired > 0 && (
        <p className="mt-3 rounded-md bg-amber-950/40 px-3 py-2 text-xs text-amber-300">
          {tired} pessoa(s) com cansaço alto. Reveze a equipe e reduza as horas extras. A exaustão exige uma pausa.
        </p>
      )}
    </section>
  );
}
