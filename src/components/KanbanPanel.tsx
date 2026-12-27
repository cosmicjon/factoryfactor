import { useState } from 'react';
import { useGame } from '../game/context';
import { itemModel } from '../game/content';
import {
  capacity,
  current,
  defaults,
  level,
  modes,
  shelves,
  stored,
  volume,
  type Mode,
} from '../game/kanban';

const labels = {
  quantidade: 'Quantidade',
  ordens: 'Ordens de produção',
  minmax: 'Mínimo e máximo',
  turno: 'Por turno',
};
const description = {
  quantidade: 'Repõe o lote fixo de cada material quando falta material para o próximo ciclo.',
  ordens: 'Separa os insumos das ordens abertas, até o limite das estantes.',
  minmax: 'Repõe até o máximo quando um material atinge o mínimo da sua parcela.',
  turno:
    'Abastece uma vez por estante até o fim do turno da equipe. Se faltar espaço, a equipe busca o restante no estoque central.',
};
const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
export function KanbanPanel() {
  const { state: s, dispatch } = useGame();
  const count = shelves(s).length,
    k = s.kanban ?? defaults();
  const [quantity, setQty] = useState(k.quantity),
    [min, setMin] = useState(k.min),
    [max, setMax] = useState(k.max);
  if (!count) return null;
  const active = current(s),
    tier = level(s),
    used = k.bins.reduce((n, b) => n + volume(b), 0);
  const change = (mode: Mode) => dispatch({ type: 'SET_KANBAN', mode, quantity, min, max });
  const invalid =
    ![quantity, min, max].every(Number.isInteger) ||
    quantity < 1 ||
    quantity > 9999 ||
    min < 0 ||
    min >= max ||
    max > 100;
  const items = s.stock.filter(
    (l) =>
      stored(s, l.itemId) > 0 ||
      s.products.some((p) => p.unlocked && p.bom.some((b) => b.itemId === l.itemId)),
  );
  return (
    <section className="mb-4 rounded-xl border border-slate-600 bg-slate-900 p-4 text-sm text-slate-100">
      <h3 className="font-semibold">
        Kanban · {count} {count === 1 ? 'estante' : 'estantes'}
      </h3>
      <p className="py-1 text-xs text-slate-300">
        Uso compartilhado · {fmt(used)} de {capacity * count} pontos
      </p>
      <progress
        aria-label="Ocupação das estantes"
        className="w-full accent-teal-400"
        max={capacity * count}
        value={used}
      />
      <table className="my-3 w-full text-right text-xs">
        <thead>
          <tr>
            <th className="text-left">Material</th>
            <th>Central</th>
            <th>Picking</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {items.map((l) => {
            const q = stored(s, l.itemId),
              item = itemModel(l.itemId);
            return (
              <tr key={l.itemId}>
                <td className="py-1 text-left">
                  {item.name} ({item.unit})
                </td>
                <td>{fmt(l.qty - q)}</td>
                <td className="text-teal-300">{fmt(q)}</td>
                <td>{fmt(l.qty)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <label>
        Reposição
        <select
          aria-label="Modo de reposição Kanban"
          className="mt-1 w-full rounded bg-slate-700 p-2"
          value={k.mode}
          disabled={invalid}
          onChange={(e) => change(e.target.value as Mode)}
        >
          {modes.map((m, i) => (
            <option key={m} disabled={i > tier} value={m}>
              {labels[m]}
              {i > tier ? ' · 🔒' : ''}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-2 text-xs text-teal-200">{description[active]}</p>
      {active !== k.mode && (
        <p className="text-xs text-amber-300">
          Quantidade em uso até haver supervisão habilitada
          {tier >= 1 && k.mode === 'ordens' ? ' e ordens abertas' : ''}.
        </p>
      )}
      {tier < 3 && (
        <p className="mt-1 text-xs text-slate-300">A experiência do supervisor libera outros modos.</p>
      )}
      <div className="my-2 flex flex-wrap items-end gap-2">
        {(active === 'quantidade' || k.mode === 'quantidade') && (
          <label className="text-xs">
            Lote por material (kg, L ou un.)
            <input
              type="number"
              className="block w-24 rounded bg-slate-700 p-2"
              min={1}
              max={9999}
              value={quantity || ''}
              onChange={(e) => setQty(+e.target.value)}
            />
          </label>
        )}
        {k.mode === 'minmax' && (
          <>
            <label>
              Mín. %
              <input
                className="block w-20 rounded bg-slate-700 p-2"
                type="number"
                min={0}
                max={99}
                value={min}
                onChange={(e) => setMin(+e.target.value)}
              />
            </label>
            <label>
              Máx. %
              <input
                className="block w-20 rounded bg-slate-700 p-2"
                type="number"
                min={1}
                max={100}
                value={max}
                onChange={(e) => setMax(+e.target.value)}
              />
            </label>
          </>
        )}
        {(k.mode === 'minmax' || active === 'quantidade') && (
          <button
            className="rounded bg-teal-700 px-3 py-2 disabled:opacity-50"
            disabled={
              invalid ||
              modes.indexOf(k.mode) > tier ||
              (quantity === k.quantity && min === k.min && max === k.max)
            }
            onClick={() => change(k.mode)}
          >
            Aplicar
          </button>
        )}
      </div>
      {invalid && (
        <p role="alert">Use lote inteiro de 1 a 9.999 e mínimo menor que máximo entre 0 e 100%.</p>
      )}
    </section>
  );
}
