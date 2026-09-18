// Pausa e velocidade permanecem livres em todos os dias e planos.
// Mercado e salvamento na nuvem mantêm as regras de assinatura existentes.

import { MULTIPLAYER_UNLOCK_DAY } from './content';
import type { Plan } from './accountStore';

export interface Entitlements {
  plan: Plan;
  /** Dia da partida usado na avaliação. */
  day: number;
  /** Ainda dentro da janela livre de 90 dias. */
  emJanelaLivre: boolean;
  /** Pausar e trocar a velocidade do relógio. */
  podeControlarTempo: boolean;
  /** Entrar no mercado entre jogadores. */
  podeMultijogador: boolean;
  /** Guardar a partida na nuvem e continuar em outro aparelho. */
  podeSalvarNaNuvem: boolean;
  /** Precisa estar logado para o multijogador fazer sentido. */
  precisaConta: boolean;
  /** Texto curto para o cadeado de cada recurso. */
  motivo: {
    tempo: string | null;
    multijogador: string | null;
  };
}

export function entitlementsFor(
  plan: Plan,
  day: number,
  logado: boolean,
): Entitlements {
  const assinante = plan === 'assinante';
  const emJanelaLivre = day <= MULTIPLAYER_UNLOCK_DAY;

  const podeControlarTempo = true;
  const podeMultijogador = !emJanelaLivre && assinante && logado;

  return {
    plan,
    day,
    emJanelaLivre,
    podeControlarTempo,
    podeMultijogador,
    podeSalvarNaNuvem: assinante && logado,
    precisaConta: !logado,
    motivo: {
      tempo: null,
      multijogador: podeMultijogador
        ? null
        : emJanelaLivre
          ? `O mercado entre jogadores abre no dia ${MULTIPLAYER_UNLOCK_DAY} — faltam ${MULTIPLAYER_UNLOCK_DAY - day + 1} dia(s).`
          : !logado
            ? 'Crie uma conta para negociar com outros jogadores.'
            : 'O mercado entre jogadores faz parte da assinatura.',
    },
  };
}

/** Quantos dias faltam para a virada de fase. Zero quando já passou. */
export const diasAteMultijogador = (day: number): number =>
  Math.max(0, MULTIPLAYER_UNLOCK_DAY - day + 1);
