// Base de candidatos e canais de recrutamento.
//
// A base é FIXA. Antes cada dia sorteava seis pessoas novas e o jogador podia
// simplesmente clicar em "atualizar" até sair um operador de perícia 90 por
// salário de iniciante — o funil não era uma decisão, era uma roleta.
//
// Agora existe um quadro de pessoas reais para a partida inteira, escrito à
// mão e ordenado por experiência. Contratar alguém tira essa pessoa do mercado
// para sempre. Quem você deixou passar hoje pode não estar lá amanhã, e quem
// você demitiu não volta.
//
// O que muda entre uma busca e outra é o CANAL:
//
//   recepção  — de graça, dois currículos, gente de pouca experiência;
//   campanha  — custo médio, poucos currículos, experiência intermediária;
//   agência   — caro, muitos currículos e acesso aos profissionais bons.
//
// Nenhum canal inventa gente: todos leem a mesma base, cada um enxergando uma
// faixa diferente dela.

import { roleModel } from './content';
import type {
  Candidate,
  GameState,
  RecruitmentChannel,
  RecruitmentChannelModel,
  RoleId,
} from './types';

export const RECRUITMENT_CHANNELS: RecruitmentChannelModel[] = [
  {
    channel: 'recepcao',
    name: 'Currículos da recepção',
    summary: 'De graça. Dois nomes, quase sempre gente sem experiência.',
    howItWorks:
      'É a pilha de currículos que chega sozinha no balcão da portaria. Não custa nada e não ' +
      'seleciona nada: vem quem passou na frente da fábrica.',
    cost: 0,
    slots: 2,
    skillRange: [0, 48],
    cooldownDays: 1,
  },
  {
    channel: 'campanha',
    name: 'Campanha de contratação',
    summary: 'Custo médio. Poucos nomes, mas gente que já trabalhou na área.',
    howItWorks:
      'Anúncio em portal de vagas e cartaz no portão. Traz menos gente que a agência, porém ' +
      'quase toda com alguma bagagem de chão de fábrica.',
    cost: 1800,
    slots: 3,
    skillRange: [30, 72],
    cooldownDays: 3,
  },
  {
    channel: 'agencia',
    name: 'Agência de recrutamento',
    summary: 'Caro. Muitos nomes e os únicos profissionais realmente experientes.',
    howItWorks:
      'A agência faz a triagem e apresenta uma lista pronta. É o único canal que alcança quem ' +
      'já é referência na função — essa gente não manda currículo para portaria nenhuma.',
    cost: 6200,
    slots: 5,
    skillRange: [50, 100],
    cooldownDays: 5,
  },
];

export const recruitmentChannel = (channel: RecruitmentChannel): RecruitmentChannelModel =>
  RECRUITMENT_CHANNELS.find((c) => c.channel === channel) ?? RECRUITMENT_CHANNELS[0];

/** Uma pessoa da base. O salário pedido é derivado do cargo e da experiência. */
interface PoolEntry {
  id: string;
  name: string;
  role: RoleId;
  skill: number;
  /** Ajuste sobre a pretensão salarial calculada (0.9 = pede 10% menos). */
  wageFactor: number;
  traits: string[];
  bio: string;
  /** Reputação mínima da fábrica para a pessoa aceitar a proposta. */
  requiresReputation: number;
}

/**
 * O quadro completo: vinte e sete pessoas escritas à mão, cobrindo os seis
 * cargos em quatro faixas de experiência. É deliberadamente escasso no topo —
 * existe um único supervisor de perícia 90+ na partida inteira, e quem o
 * contratar tira essa carta do baralho para sempre.
 */
const POOL: PoolEntry[] = [
  // ---------------------------------------------------------- Operadores
  {
    id: 'op-elaine',
    name: 'Elaine Ferraz',
    role: 'operador',
    skill: 22,
    wageFactor: 0.86,
    traits: ['Primeiro emprego', 'Disponível para turno noturno'],
    bio: 'Saiu do ensino médio há pouco. Nunca pegou numa máquina, mas aceita qualquer turno.',
    requiresReputation: 0,
  },
  {
    id: 'op-wesley',
    name: 'Wesley Tavares',
    role: 'operador',
    skill: 31,
    wageFactor: 0.92,
    traits: ['Rotatividade alta'],
    bio: 'Passou por quatro fábricas em dois anos. Aprende rápido e vai embora rápido.',
    requiresReputation: 0,
  },
  {
    id: 'op-tainá',
    name: 'Tainá Moraes',
    role: 'operador',
    skill: 38,
    wageFactor: 0.95,
    traits: ['Curso técnico incompleto', 'Formação em segurança'],
    bio: 'Fez metade do curso técnico e trancou. Cuidadosa com procedimento e com EPI.',
    requiresReputation: 0,
  },
  {
    id: 'op-jorge',
    name: 'Jorge Nakamura',
    role: 'operador',
    skill: 46,
    wageFactor: 1,
    traits: ['Curso técnico completo'],
    bio: 'Três anos em bancada de montagem numa fábrica de esquadrias. Constante, sem surpresas.',
    requiresReputation: 0,
  },
  {
    id: 'op-renata',
    name: 'Renata Pacheco',
    role: 'operador',
    skill: 58,
    wageFactor: 1.02,
    traits: ['Experiência em prensa', 'Indicação interna'],
    bio: 'Sete anos em prensa hidráulica. Foi indicada por quem já trabalhou com ela.',
    requiresReputation: 30,
  },
  {
    id: 'op-heitor',
    name: 'Heitor Bandeira',
    role: 'operador',
    skill: 67,
    wageFactor: 1.06,
    traits: ['Experiência em usinagem', 'Liderança de turno'],
    bio: 'Operou torno CNC numa fábrica de componentes automotivos. Já puxou turno inteiro sozinho.',
    requiresReputation: 42,
  },
  {
    id: 'op-olivia',
    name: 'Olívia Sampaio',
    role: 'operador',
    skill: 79,
    wageFactor: 1.12,
    traits: ['Experiência em usinagem', 'Curso técnico completo'],
    bio: 'Doze anos de usinagem de precisão. Sabe ouvir a máquina antes de o problema aparecer.',
    requiresReputation: 55,
  },
  {
    id: 'op-caio',
    name: 'Caio Bertoldo',
    role: 'operador',
    skill: 88,
    wageFactor: 1.2,
    traits: ['Experiência em linha automatizada', 'Liderança de turno'],
    bio: 'Veio de uma linha automatizada de 200 peças/hora. Só troca de emprego por fábrica séria.',
    requiresReputation: 66,
  },

  // ---------------------------------------------------------- Almoxarifes
  {
    id: 'alm-diego',
    name: 'Diego Ramalho',
    role: 'almoxarife',
    skill: 27,
    wageFactor: 0.9,
    traits: ['Primeiro emprego'],
    bio: 'Trabalhou de estoquista em supermercado. Organiza bem, mas nunca lidou com insumo.',
    requiresReputation: 0,
  },
  {
    id: 'alm-marta',
    name: 'Marta Siqueira',
    role: 'almoxarife',
    skill: 44,
    wageFactor: 1,
    traits: ['Curso técnico completo'],
    bio: 'Cinco anos de almoxarifado em distribuidora. Sabe fazer pedido antes de faltar.',
    requiresReputation: 0,
  },
  {
    id: 'alm-nelson',
    name: 'Nelson Iglesias',
    role: 'almoxarife',
    skill: 63,
    wageFactor: 1.05,
    traits: ['Gestão de inventário', 'Indicação interna'],
    bio: 'Implantou controle de giro numa metalúrgica média. Nunca deixou linha parar por material.',
    requiresReputation: 38,
  },
  {
    id: 'alm-yara',
    name: 'Yara Bonfim',
    role: 'almoxarife',
    skill: 82,
    wageFactor: 1.16,
    traits: ['Gestão de inventário', 'Negociação com fornecedor'],
    bio: 'Quinze anos de suprimentos. Segura estoque enxuto sem nunca deixar a linha na mão.',
    requiresReputation: 58,
  },

  // -------------------------------------------------------- Manutenção
  {
    id: 'man-fabio',
    name: 'Fábio Queiroz',
    role: 'manutencao',
    skill: 33,
    wageFactor: 0.92,
    traits: ['Curso técnico incompleto'],
    bio: 'Ajudante de mecânico. Faz troca de correia e lubrificação, o resto ainda está aprendendo.',
    requiresReputation: 0,
  },
  {
    id: 'man-sergio',
    name: 'Sérgio Klein',
    role: 'manutencao',
    skill: 52,
    wageFactor: 1,
    traits: ['Curso técnico completo', 'Formação em segurança'],
    bio: 'Mecânico de manutenção há oito anos. Preventiva no prazo, corretiva sem drama.',
    requiresReputation: 30,
  },
  {
    id: 'man-ivone',
    name: 'Ivone Carvalho',
    role: 'manutencao',
    skill: 71,
    wageFactor: 1.1,
    traits: ['Manutenção preditiva', 'Experiência em usinagem'],
    bio: 'Trabalhou com telemetria de equipamento. Manda revisar antes de a máquina reclamar.',
    requiresReputation: 48,
  },
  {
    id: 'man-augusto',
    name: 'Augusto Rebelo',
    role: 'manutencao',
    skill: 90,
    wageFactor: 1.24,
    traits: ['Manutenção preditiva', 'Liderança de turno'],
    bio: 'Chefe de manutenção de uma linha automatizada. Caro, e a máquina dele não quebra.',
    requiresReputation: 68,
  },

  // -------------------------------------------------------- Supervisores
  {
    id:'rh-marina',name:'Marina Campos',role:'gestorRH',skill:42,wageFactor:.95,traits:['Escuta ativa'],bio:'Organizava admissões e acompanhava a equipe no primeiro turno.',requiresReputation:0,
  },{
    id:'rh-raul',name:'Raul Mendes',role:'gestorRH',skill:64,wageFactor:1.12,traits:['Seleção'],bio:'Recrutava operadores e analisava o custo por vaga em uma fábrica de peças.',requiresReputation:0,
  },{
    id:'rh-celia',name:'Célia Tavares',role:'gestorRH',skill:89,wageFactor:1.38,traits:['Retenção'],bio:'Coordenou equipes de RH em três unidades industriais.',requiresReputation:45,
  },{
    id: 'sup-bruno',
    name: 'Bruno Esteves',
    role: 'supervisor',
    skill: 41,
    wageFactor: 0.94,
    traits: ['Liderança de turno'],
    bio: 'Foi promovido a líder na fábrica anterior e a fábrica fechou. Primeira supervisão de verdade.',
    requiresReputation: 0,
  },
  {
    id: 'sup-carla',
    name: 'Carla Monteiro',
    role: 'supervisor',
    skill: 61,
    wageFactor: 1.04,
    traits: ['Liderança de turno', 'Formação em segurança'],
    bio: 'Seis anos coordenando dois turnos. Escala gente sem estourar ninguém.',
    requiresReputation: 40,
  },
  {
    id: 'sup-paulo',
    name: 'Paulo Aragão',
    role: 'supervisor',
    skill: 76,
    wageFactor: 1.14,
    traits: ['Gestão de equipe', 'Liderança de turno'],
    bio: 'Gerente de produção numa fábrica de 60 pessoas. Sabe quando vale pagar o turno da noite.',
    requiresReputation: 55,
  },
  {
    id: 'sup-helena',
    name: 'Helena Vasques',
    role: 'supervisor',
    skill: 93,
    wageFactor: 1.3,
    traits: ['Gestão de equipe', 'Manutenção preditiva', 'Gestão de inventário'],
    bio: 'Vinte anos de chão de fábrica. É a única pessoa da praça que toca a operação inteira sozinha.',
    requiresReputation: 72,
  },

  // ------------------------------------------------- Representantes comerciais
  {
    id: 'ven-lucas',
    name: 'Lucas Andrade',
    role: 'vendedor',
    skill: 35,
    wageFactor: 0.9,
    traits: ['Primeiro emprego'],
    bio: 'Vendeu material de construção no varejo. Nunca fechou contrato industrial.',
    requiresReputation: 0,
  },
  {
    id: 'ven-gisele',
    name: 'Gisele Portela',
    role: 'vendedor',
    skill: 55,
    wageFactor: 1.02,
    traits: ['Carteira própria'],
    bio: 'Representante de peça técnica há seis anos. Chega com telefone de comprador na agenda.',
    requiresReputation: 32,
  },
  {
    id: 'ven-otavio',
    name: 'Otávio Bezerra',
    role: 'vendedor',
    skill: 74,
    wageFactor: 1.12,
    traits: ['Carteira própria', 'Negociação com fornecedor'],
    bio: 'Fechava contratos de fornecimento para uma metalúrgica grande. Negocia prazo como ninguém.',
    requiresReputation: 52,
  },
  {
    id: 'ven-beatriz',
    name: 'Beatriz Lorenzo',
    role: 'vendedor',
    skill: 89,
    wageFactor: 1.26,
    traits: ['Carteira própria', 'Gestão de equipe'],
    bio: 'Gerente comercial com carteira em montadora e setor público. Abre porta que reputação sozinha não abre.',
    requiresReputation: 70,
  },

  // -------------------------------------------------------- Pesquisadores
  {
    id: 'pes-karina',
    name: 'Karina Duarte',
    role: 'pesquisador',
    skill: 48,
    wageFactor: 0.96,
    traits: ['Curso técnico completo'],
    bio: 'Técnica em processos, recém-formada em engenharia. Boa em medir, ainda verde em projetar.',
    requiresReputation: 0,
  },
  {
    id: 'pes-vitor',
    name: 'Vitor Assunção',
    role: 'pesquisador',
    skill: 68,
    wageFactor: 1.08,
    traits: ['Desenvolvimento de produto'],
    bio: 'Sete anos em engenharia de produto. Já tirou três peças do papel para a linha.',
    requiresReputation: 45,
  },
  {
    id: 'pes-amalia',
    name: 'Amália Rocha',
    role: 'pesquisador',
    skill: 86,
    wageFactor: 1.22,
    traits: ['Desenvolvimento de produto', 'Manutenção preditiva'],
    bio: 'Doutora em engenharia de materiais. Projeta família de produto inteira, não peça avulsa.',
    requiresReputation: 64,
  },
];

/** Pretensão salarial: cargo base, corrigida por experiência e pelo perfil. */
function expectedWage(entry: PoolEntry): number {
  const base = roleModel(entry.role).baseWage;
  const skillPremium = (entry.skill - 45) / 100;
  const value = base * (1 + skillPremium) * entry.wageFactor;
  return Math.round(Math.max(base * 0.7, value) * 100) / 100;
}

function toCandidate(entry: PoolEntry, channel: RecruitmentChannel): Candidate {
  return {
    id: entry.id,
    name: entry.name,
    role: entry.role,
    skill: entry.skill,
    expectedWage: expectedWage(entry),
    traits: entry.traits,
    source: recruitmentChannel(channel).name,
    channel,
    requiresReputation: entry.requiresReputation,
    bio: entry.bio,
  };
}

/** Quem ainda está no mercado: quem nunca passou pela fábrica. */
function stillAvailable(state: GameState): PoolEntry[] {
  const fora = new Set(state.hiredCandidateIds ?? []);
  return POOL.filter((e) => !fora.has(e.id));
}

/** Quantas pessoas restam na base inteira — mostrado na estação Equipe. */
export const poolRemaining = (state: GameState): number => stillAvailable(state).length;

export const POOL_SIZE = POOL.length;

/** Dias que faltam para o canal poder ser usado de novo. */
export function channelCooldown(state: GameState, channel: RecruitmentChannel, day: number): number {
  const last = state.recruitment?.lastSearchDay?.[channel];
  if (last === undefined) return 0;
  const model = recruitmentChannel(channel);
  return Math.max(0, last + model.cooldownDays - day);
}

/**
 * Roda a busca por um canal.
 *
 * Não há sorteio: o canal enxerga a faixa de experiência dele, filtra quem a
 * reputação da fábrica alcança e devolve os melhores nomes disponíveis até
 * encher as vagas. Buscar duas vezes sem contratar ninguém devolve a mesma
 * lista — é a mesma praça, não um baralho novo.
 */
export function searchCandidates(
  state: GameState,
  channel: RecruitmentChannel,
  roles?: RoleId[],
): Candidate[] {
  const model = recruitmentChannel(channel);
  const [minSkill, maxSkill] = model.skillRange;

  const eligible = stillAvailable(state)
    .filter((e) => e.skill >= minSkill && e.skill <= maxSkill)
    .filter((e) => state.reputation >= e.requiresReputation)
    .filter((e) => !roles || roles.length === 0 || roles.includes(e.role));

  // Um cargo por vez, do mais experiente para o menos, para a lista não vir
  // com quatro operadores e nenhum técnico quando a fábrica precisa dos dois.
  const byRole = new Map<RoleId, PoolEntry[]>();
  for (const entry of eligible) {
    const list = byRole.get(entry.role) ?? [];
    list.push(entry);
    byRole.set(entry.role, list);
  }
  for (const list of byRole.values()) list.sort((a, b) => b.skill - a.skill);

  const picked: PoolEntry[] = [];
  let round = 0;
  while (picked.length < model.slots) {
    let addedThisRound = false;
    for (const list of byRole.values()) {
      if (picked.length >= model.slots) break;
      const entry = list[round];
      if (!entry) continue;
      picked.push(entry);
      addedThisRound = true;
    }
    if (!addedThisRound) break;
    round += 1;
  }

  return picked.map((e) => toCandidate(e, channel));
}

/**
 * Funil que o RH delegado enxerga. Ele não gasta o dinheiro da fábrica com
 * agência por conta própria: trabalha com o que chega na recepção.
 */
export const receptionPool = (state: GameState): Candidate[] =>
  searchCandidates(state, 'recepcao');
