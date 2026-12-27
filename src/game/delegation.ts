import {scheduled} from './schedule'
import {effective} from './attributes'
// Piloto automático por área.
//
// Nada aqui roda sozinho de graça: cada área só pode ser delegada quando existe
// alguém contratado para ela, e quem decide é aquela pessoa — com a experiência
// que ela tem. Um almoxarife de perícia 30 compra pouco e atrasa; um de 90
// mantém quatro dias de cobertura sem estourar o galpão.
//
// Este arquivo é só catálogo e matemática. As rotinas que mexem no mundo ficam
// no motor, junto do resto do tique, para não criar dependência circular.

import { clamp } from './selectors';
import type { DelegationArea, DelegationAreaId, Employee, GameState } from './types';

export const DELEGATION_AREAS: DelegationArea[] = [
  {
    id: 'compras',
    name: 'Compras de material',
    role: 'almoxarife',
    what:
      'Olha o consumo dos produtos em linha todo dia e repõe o que vai faltar, respeitando o espaço do galpão.',
    limit:
      'Não compra máquina, ferramenta nem amplia o galpão — e para de comprar quando o caixa fica curto.',
    skillEffect:
      'Experiência alta mantém mais dias de cobertura e erra menos; experiência baixa compra pouco e às vezes esquece um item.',
  },
  {
    id: 'manutencao',
    name: 'Manutenção',
    role: 'manutencao',
    what:
      'Manda a máquina para revisão antes de ela quebrar e troca ferramenta gasta assim que ela deixa de render.',
    limit: 'Não decide comprar máquina nova nem mexe em turno.',
    skillEffect:
      'Experiência alta age cedo, com a máquina ainda perto de 45% de estado; experiência baixa espera chegar aos 25% e às vezes deixa quebrar.',
  },
  {
    id: 'escalas',
    name: 'Escalas de produção',
    role: 'supervisor',
    what:
      'Coloca operador livre em máquina parada, liga o que está pronto para rodar e usa turno da noite só quando há entrega apertada.',
    limit: 'Não contrata ninguém e não compra material.',
    skillEffect:
      'Experiência alta acerta quando vale pagar a noite e tira o turno antes de a equipe esgotar; experiência baixa demora a reagir.',
  },
  {
    id: 'rh',
    name: 'Contratação e salários',
    role: 'gestorRH',
    what:
      'Contrata operador quando há máquina sem gente e corrige salário quando a satisfação da equipe desaba.',
    limit:
      'Não demite ninguém, não contrata fora da produção e só usa os currículos que chegam de graça na recepção.',
    skillEffect:
      'Experiência alta escolhe o melhor candidato pelo que ele entrega por real; experiência baixa contrata o primeiro que aparece.',
  },
  {
    id:'financeiro',name:'Controle financeiro',role:'supervisor',
    what:'Confere os compromissos e aponta se o saldo projetado fica abaixo da reserva.',
    limit:'Os empréstimos, investimentos e períodos de fechamento continuam com a direção.',
    skillEffect:'Mais experiência permite informar o menor saldo projetado.',
  },{
    id:'exterior',name:'Mercados internacionais',role:'vendedor',
    what:'Revisa os custos diários dos mercados ativos e identifica o mais caro.',
    limit:'A entrada e a saída de mercados dependem da direção.',
    skillEffect:'Mais experiência permite detalhar custos e identificar o maior gasto.',
  },{
    id:'marketing',name:'Marketing',role:'vendedor',what:'Ajusta a divulgação de campanhas ativas ou da verba mensal aprovada.',limit:'Não compra campanhas nem aumenta a verba.',skillEffect:'Melhor execução amplia a procura local no dia.',
  },{
    id:'sustentabilidade',name:'Sustentabilidade',role:'supervisor',what:'Acompanha a implantação de uma iniciativa ativa por dia.',limit:'Não aprova novos investimentos.',skillEffect:'A experiência acelera a implantação e melhora o relatório.',
  },{
    id:'pesquisa',name:'Pesquisa e desenvolvimento',role:'pesquisador',what:'Executa ensaios adicionais no laboratório para o projeto selecionado.',limit:'Requer laboratório e projeto em andamento.',skillEffect:'Ensaios mais precisos geram mais pontos de pesquisa.',
  },{
    id: 'comercial',
    name: 'Mesa de contratos',
    role: 'vendedor',
    what:
      'Lê as propostas do dia, mede cada uma contra a capacidade e o acabamento da fábrica e assina a melhor que couber.',
    limit:
      'Não muda preço de catálogo, não negocia acabamento para baixo e nunca assina o que não cabe na produção do dia.',
    skillEffect:
      'Experiência alta negocia volume e prazo antes de assinar e recusa proposta de margem apertada; experiência baixa aceita os termos como vieram e só olha se cabe.',
  },
];

export const delegationArea = (id: DelegationAreaId): DelegationArea =>
  DELEGATION_AREAS.find((a) => a.id === id) ?? DELEGATION_AREAS[0];

// A preference survives temporary absence. Only permanent changes clear it.
export function delegateFor(state:GameState,id:DelegationAreaId,busy?:ReadonlySet<string>):Employee|null {
  const role=delegationArea(id).role;
  const preferred=state.areaLeads?.[id];
  let best:Employee|null=null;
  for(const e of state.employees){
    if(e.role!==role || busy?.has(e.id) || !scheduled(e,state.hour) || e.life?.pause || e.life?.training)continue;
    if(e.id===preferred)return e;
    if(!best || effective(e)>effective(best))best=e;
  }
  return best;
}
export const canDelegate=(s:GameState,id:DelegationAreaId)=>
  s.employees.some(e=>e.role===delegationArea(id).role);
export const isDelegated=(s:GameState,id:DelegationAreaId)=>
  Boolean(s.delegation?.[id]) && !!delegateFor(s,id);

// ------------------------------------------------------------------ Desempenho

/** Dias de material que o almoxarife tenta manter no galpão. */
export const purchaseCoverDays = (skill: number): number => 1.5 + skill / 33;

/** Estado da máquina em que o técnico decide mandar revisar. */
export const maintenanceThreshold = (skill: number): number => 18 + skill * 0.32;

/** Vida útil restante em que ele troca a ferramenta. */
export const toolSwapThreshold = (skill: number): number => 8 + skill * 0.22;

/**
 * Chance de o delegado escorregar num ciclo — esquecer um item, demorar a
 * reagir. É o preço de delegar para quem ainda está aprendendo.
 */
export const slipChance = (skill: number): number => clamp((100 - skill) / 500, 0, 0.2);

/** Cansaço a partir do qual o supervisor tira o turno da noite. */
export const fatigueCeiling = (skill: number): number => 90 - skill * 0.35;

/** Nota de 0 a 100 mostrada na interface, para o jogador comparar delegados. */
export const delegateRating = (skill: number): number => Math.round(clamp(skill, 0, 100));

/** Resumo em uma linha do que aquela pessoa entrega naquela área. */
export function delegateSummary(id: DelegationAreaId, skill: number): string {
  switch (id) {
    case 'compras':
      return `mantém cerca de ${purchaseCoverDays(skill).toFixed(1)} dia(s) de material no galpão`;
    case 'manutencao':
      return `manda revisar quando a máquina cai a ${maintenanceThreshold(skill).toFixed(0)}% de estado`;
    case 'escalas':
      return `tira o turno da noite quando o cansaço passa de ${fatigueCeiling(skill).toFixed(0)}%`;
    case 'rh':
      return skill >= 55
        ? 'escolhe o candidato que entrega mais por real de salário'
        : 'contrata o primeiro operador disponível';
    case 'comercial':
      return skill >= NEGOTIATES_FROM
        ? `renegocia os termos e só assina proposta com nota acima de ${proposalStandard(skill).toFixed(0)}`
        : `assina a proposta como veio, desde que a nota passe de ${proposalStandard(skill).toFixed(0)}`;
    default:
      return '';
  }
}

// ------------------------------------------------------- Mesa comercial

/**
 * Nota mínima que uma proposta precisa ter para o representante assinar.
 * Quem tem pouca experiência aceita quase tudo que caiba; quem tem muita só
 * assina negócio bom, porque sabe que aparece outro amanhã.
 */
export const proposalStandard = (skill: number): number => 42 + skill * 0.28;

/**
 * Fatia da capacidade diária que o representante aceita comprometer no total.
 * Vendedor experiente deixa folga para o balcão e para imprevisto.
 */
export const commitCeiling = (skill: number): number => clamp(0.92 - skill * 0.0022, 0.7, 0.92);

/** A partir desta experiência o representante renegocia antes de assinar. */
export const NEGOTIATES_FROM = 55;
