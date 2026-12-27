import {EndResults} from './Achievements'
import { dateLabel } from '../game/calendar';
import { clearSave } from '../game/persistence';
import { useGame } from '../game/context';
import { totalDebt } from '../game/finance';
import { dayOf, formatInt, formatMoney } from '../game/selectors';
import { Button } from './ui/kit';

/**
 * Fim de jogo. Antes a falência era só mais uma linha no log de eventos: o
 * relógio parava e nada explicava o motivo. Agora a partida termina com uma
 * tela que diz o que aconteceu e oferece o recomeço.
 */
export function GameOver({ onMenu }: { onMenu?: () => void }) {
  const { state, dispatch } = useGame();

  const quebradas = state.equipment.filter((e) => e.status === 'quebrado').length;
  const multas = state.ledger
    .filter((e) => e.category === 'multa')
    .reduce((sum, e) => sum + Math.abs(e.amount), 0);
  const divida = totalDebt(state);

  return (
    // Mesma correção do Intro: centralizado por `my-auto`, rolável quando alto.
    <div className="fixed inset-0 z-50 flex justify-center overflow-y-auto bg-slate-950/95 p-4">
      <div className="my-auto w-full max-w-lg rounded-2xl border border-rose-800/60 bg-slate-900 p-6 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-rose-400">Fim de jogo</p>
        <h2 className="mt-1 text-2xl font-bold text-slate-50">A fábrica parou</h2>

        <p className="mt-4 text-sm leading-relaxed text-slate-300">
          O caixa chegou a {formatMoney(state.cash)} em {dateLabel(dayOf(state.hour))}. Abaixo de
          R$ 20.000 negativos não há mais como pagar salário, material nem conserto: a operação
          é encerrada.
        </p>

        <ul className="mt-4 space-y-1.5 text-sm text-slate-400">
          <li>• {dayOf(state.hour)} dias de operação.</li>
          <li>• {formatInt(state.totalProduced)} peças produzidas no total.</li>
          <li>• {state.contractsCompleted} contrato(s) cumprido(s) até a última entrega.</li>
          <li>• {formatMoney(multas)} pagos em multa por entrega atrasada.</li>
          {divida > 0 && <li>• {formatMoney(divida)} de financiamento em aberto.</li>}
          <li>
            • {quebradas} de {state.equipment.length} máquina(s) quebrada(s) sem conserto.
          </li>
        </ul>

        <div className="mt-5 rounded-lg border border-slate-700 bg-slate-800/60 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Para a próxima
          </p>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-300">
            <li>
              Só assine contrato que caiba na produção do dia — o cartão da proposta diz se cabe.
            </li>
            <li>Mande revisar antes de a máquina chegar a 30%: conserto custa o dobro.</li>
            <li>
              Deixe folga de caixa: reposição automática de material gasta sozinha todo dia.
            </li>
            <li>
              Empréstimo resolve caixa curto e cobra parcela todo mês, tenha você vendido ou não.
              Só tome crédito contra receita que já existe.
            </li>
          </ul>
        </div>

      <EndResults/>
        <div className="mt-6 flex justify-end">
          <Button
            onClick={() => {
              if (onMenu) { onMenu(); return; }
              clearSave();
              dispatch({ type: 'RESET_GAME' });
            }}
          >
            {onMenu ? 'Voltar ao menu' : 'Começar de novo'}
          </Button>
        </div>
      </div>
    </div>
  );
}
