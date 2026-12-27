import {shortDate} from '../game/calendar'
import { useGame } from '../game/context';
import type { Employee, Candidate } from '../game/types';
import { assessment, profile, stars, effective, seed } from '../game/attributes';
const tone = (n: number) => (n >= 65 ? '🟢' : n >= 40 ? '🟡' : '🔴');
export function signals(e: Employee) {
  const l = e.life;
  return (
    (l?.pause ? '⏸ ' : '') +
    '❤️ ' +
    tone(l?.health ?? 100) +
    '　😊 ' +
    tone(e.morale) +
    '　💤 ' +
    tone(100 - Math.max(e.fatigue, l?.mental ?? 0))
  );
}
export function SpeechControl() {
  const { state, dispatch } = useGame();
  return (
    <label className="flex items-center justify-between gap-2 py-2 text-sm">
      Balões na fábrica
      <select
        className="rounded-lg bg-slate-800 p-2 text-white"
        value={state.people?.mode ?? 'auto'}
        onChange={(ev) =>
          dispatch({ type: 'SPEECH_MODE', mode: ev.target.value as 'auto' | 'icons' | 'off' })
        }
      >
        <option value="auto">Conforme o zoom</option>
        <option value="icons">Só símbolos</option>
        <option value="off">Desligados</option>
      </select>
    </label>
  );
}
export function CandidateReview({ c }: { c: Candidate }) {
  const { state: s, dispatch } = useGame(),
    step = s.people?.assessed?.[c.id] ?? 0;
  const skill = Math.max(0, ...s.employees.filter((e) => (e.role === 'supervisor'||e.role==='gestorRH')&&!e.life?.pause).map(effective));
  const bias = ((seed(c.name) % 25) - 12) * (1 - skill / 100);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-amber-200">
      {step >= 1 && <span>{profile(c.name).trait}</span>}
      {step === 2 ? (
        <span title="Estimativa do teste prático">🛠 {stars(c.skill + bias)}</span>
      ) : (
        <button
          className="rounded-lg border border-slate-600 px-2 py-1"
          onClick={() => dispatch({ type: 'ASSESS', id: c.id })}
        >
          {step ? 'Teste prático' : 'Entrevistar'}
        </button>
      )}
    </div>
  );
}
export function EmployeeDetails({ e }: { e: Employee }) {
  const { state: s, dispatch } = useGame(),
    l = e.life,
    p = profile(e.name);
  const supervisor = s.employees.some((x) => (x.role === 'supervisor'||x.role==='gestorRH') && x.id !== e.id && !x.life?.pause);
  const labels = ['Habilidade', 'Agilidade', 'Resistência', 'Inteligência'];
  return (
    <div className="my-3 space-y-2 text-xs">
      <div title="Saúde · Satisfação · Cansaço">
        {signals(e)} {l?.pause ? 'Em descanso' : (l?.hours ?? 0) >= 18 ? p.trait : ''}
      </div>
      <details className="rounded-lg bg-slate-950/40 p-2">
        <summary className="cursor-pointer text-sky-200">Ficha e vínculos</summary>
        <div className="grid grid-cols-2 gap-2 py-3">
          {assessment(s, e).map((v, i) => (
            <span key={i}>
              {labels[i]} <b className="block tracking-wider text-amber-300">{v}</b>
            </span>
          ))}
        </div>
        <p className="text-slate-400">Estimativas por observação · ? ainda em avaliação</p>
        {(l?.hours ?? 0) >= 50 && supervisor && <p>Potencial {stars(p.potential)}</p>}
        {supervisor ? (
          <>
            {s.employees.map((x) => {
              const r = l?.relations[x.id];
              return r ? (
                <p key={x.id}>
                  {r.affinity < -5
                    ? '⚡ Conflito'
                    : r.respect > 60 && x.skill > e.skill + 10
                      ? '🎓 Mentoria'
                      : r.trust >= 55
                        ? '🤝 Parceria'
                        : '💬 Contato'}{' '}
                  · {x.name}
                </p>
              ) : null;
            })}
            {l?.memory.slice(0, 3).map((item, i) => (
              <p className="text-slate-300" key={i}>
                {shortDate(1 + Math.floor(item.hour / 24))} · {item.text}
              </p>
            ))}
          </>
        ) : (
          <p>O gestor de RH ou o supervisor pode acompanhar as relações da equipe.</p>
        )}
        <button
          className="mt-2 rounded-md bg-teal-800 px-3 py-2 text-white disabled:opacity-50"
          disabled={!!l?.training || s.cash < 200 || e.skill >= p.potential}
          onClick={() => dispatch({ type: 'TRAIN', id: e.id })}
        >
          {l?.training
            ? 'Treinamento em curso'
            : e.skill >= p.potential
              ? 'Formação completa'
              : 'Treinar em serviço · 8h · R$ 200'}
        </button>
      </details>
    </div>
  );
}
