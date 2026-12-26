import { TUTORIAL_STEPS } from '../game/tutorial';
import { useState } from 'react';

import { useGame } from '../game/context';
import { Button } from './ui/kit';

// Tela de abertura. Antes o jogo caía direto no Dashboard e o jogador tinha de
// deduzir o objetivo pelos números. Aqui ele lê, em três telas curtas, o que a
// fábrica é, como um dia funciona e como se ganha ou se perde.

interface Slide {
  eyebrow: string;
  title: string;
  lines: string[];
  bullets?: { icon: string; label: string; text: string }[];
}

const SLIDES: Slide[] = [
  {
    eyebrow: 'A situação',
    title: 'Você acabou de assumir uma fábrica pequena',
    lines: [
      'Um galpão alugado, uma bancada de montagem, R$ 32.000 em caixa e nenhum cliente. ' +
        'Ninguém contratado, nenhuma peça pronta.',
      'Seu trabalho é transformar isso numa operação que se paga: comprar material, ' +
        'contratar quem opera, produzir, vender e não deixar o caixa secar no meio do caminho.',
    ],
  },
  {
    eyebrow: 'Como funciona um dia',
    title: 'O relógio anda em horas e fecha à meia-noite',
    lines: [
      'Cada tique do relógio é uma hora de jogo. Das 8h às 18h a fábrica produz; ' +
        'à noite ela para, a não ser que você pague turno da noite.',
      'À meia-noite o dia fecha: entra o resultado, sai a folha, chegam os pedidos ' +
        'de material e vencem as entregas combinadas com clientes.',
      'O calendário é comercial: 30 dias por mês, 12 meses por ano. Financiamento, ' +
        'entrada de acionista e projeto de produto são medidos nessa régua.',
    ],
    bullets: [
      {
        icon: '📦',
        label: 'Material',
        text: 'Toda peça consome insumo. Pedido tem prazo e ocupa espaço no depósito.',
      },
      {
        icon: '👷',
        label: 'Gente',
        text: 'Máquina sem operador não produz. Quem está cansado produz pior.',
      },
      {
        icon: '🏭',
        label: 'Máquina',
        text: 'Ela gasta com o uso. Revisar antes é mais barato que consertar depois.',
      },
      {
        icon: '📈',
        label: 'Venda',
        text: 'Balcão é dinheiro imediato; contrato é dinheiro certo com data e multa.',
      },
    ],
  },
  {
    eyebrow: 'O que conta como vitória',
    title: 'Sobreviver, depois crescer',
    lines: [
      'Não existe tela de "fim de jogo" com troféu: existe uma fábrica que se sustenta ' +
        'e uma que quebra. Se o caixa passar de R$ 20.000 negativos, a operação é encerrada.',
      'O painel de Metas, no Dashboard, mostra os próximos objetivos concretos — ' +
        'fechar a semana no azul, entregar um contrato inteiro e liberar os outros dois ' +
        'produtos do catálogo, que começam bloqueados.',
      'A reputação é o eixo de tudo: ela decide quais compradores atendem o seu telefone, ' +
        'quais tipos de contrato aparecem, quais bancos emprestam e quais fundos avaliam a empresa.',
    ],
    bullets: [
      {
        icon: '🧭',
        label: 'Roteiro de abertura',
        text: `${TUTORIAL_STEPS.length} passos guiados. Enquanto ele durar, nada é salvo — pode errar.`,
      },
      {
        icon: '💾',
        label: 'Depois dele',
        text: 'O jogo passa a salvar sozinho a cada virada de dia.',
      },
      {
        icon: '🏦',
        label: '90 dias',
        text: 'Os bancos passam a atender: crédito entra de uma vez e sai em parcela todo mês.',
      },
      {
        icon: '📈',
        label: '1 ano',
        text: 'Fundos avaliam a empresa e podem comprar uma fatia dela — dinheiro que não cobra parcela.',
      },
    ],
  },
];

export function Intro({ onClose }: { onClose?: () => void } = {}) {
  const { dispatch } = useGame();
  const acknowledge = () => { dispatch({ type: 'INTRO_ACK' }); onClose?.(); };
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];
  const last = index === SLIDES.length - 1;

  return (
    // `my-auto` no painel em vez de `items-center` no overlay: centraliza quando
    // cabe e deixa rolar quando não cabe. Com items-center o conteúdo alto
    // transborda para cima e para baixo, e o botão de avançar fica inalcançável.
    <div className="fixed inset-0 z-50 flex justify-center overflow-y-auto bg-slate-950/90 p-4">
      <div className="my-auto w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
          {slide.eyebrow}
        </p>
        <h2 className="mt-1 text-2xl font-bold text-slate-50">{slide.title}</h2>

        <div className="mt-4 space-y-3">
          {slide.lines.map((line) => (
            <p key={line.slice(0, 24)} className="text-sm leading-relaxed text-slate-300">
              {line}
            </p>
          ))}
        </div>

        {slide.bullets && (
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            {slide.bullets.map((b) => (
              <div
                key={b.label}
                className="rounded-lg border border-slate-700/60 bg-slate-800/60 p-3"
              >
                <p className="text-sm font-medium text-slate-100">
                  <span className="mr-1.5" aria-hidden>
                    {b.icon}
                  </span>
                  {b.label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{b.text}</p>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <div className="flex gap-1.5" aria-hidden>
            {SLIDES.map((s, i) => (
              <span
                key={s.title}
                className={`h-1.5 w-6 rounded-full ${i <= index ? 'bg-sky-500' : 'bg-slate-700'}`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {index > 0 && (
              <Button variant="ghost" onClick={() => setIndex(index - 1)}>
                Voltar
              </Button>
            )}
            {last ? (
              <Button onClick={acknowledge}>
                Assumir a fábrica
              </Button>
            ) : (
              <Button onClick={() => setIndex(index + 1)}>Continuar</Button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={acknowledge}
          className="mt-3 text-xs text-slate-500 underline-offset-2 hover:text-slate-300 hover:underline"
        >
          Pular apresentação
        </button>
      </div>
    </div>
  );
}
