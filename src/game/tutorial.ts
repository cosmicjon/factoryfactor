// Roteiro de descoberta. Cada passo aponta para uma estação real e só é dado
// por cumprido quando o jogador executa a ação correspondente — nada avança
// por clique em "próximo".
//
// Regra de escrita destes textos: nada de jargão sem tradução. Se um termo do
// mundo real precisa aparecer (DRE, ponto de reposição, sinergia), ele vem
// depois da explicação em português de chão de fábrica, nunca antes.

import type { FeatureId, TutorialStep } from './types';

/** O que já está disponível antes do primeiro passo. */
export const INITIAL_UNLOCKS: FeatureId[] = ['dashboard'];

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'boas-vindas',
    title: 'Dia 1 na sua fábrica',
    body:
      'Você recebeu um galpão, uma bancada de montagem, R$ 32.000 no caixa e nenhum cliente. ' +
      'O relógio está parado e só anda quando você mandar a primeira máquina produzir. ' +
      'Durante este roteiro nada é salvo — erre à vontade, dá para recomeçar.',
    view: 'dashboard',
    task: 'Confira a caixa de entrada e o quadro "Como está a fábrica", depois vá para a estação Produção.',
    unlocks: ['producao'],
    completedBy: ['TUTORIAL_ACK'],
    reward: 'Estação 🏭 Produção liberada.',
  },
  {
    id: 'conhecer-equipamento',
    title: 'O que a máquina sabe fazer',
    body:
      'Toda máquina tem quatro números que decidem seu resultado: quantas peças ela faz por hora, ' +
      'quanto ela aguenta antes de precisar de revisão, que acabamento entrega e quanto custa a revisão. ' +
      'A sua bancada faz 6 peças/hora no papel — quem opera e quais ferramentas estão instaladas ' +
      'mudam esse número para cima ou para baixo.',
    view: 'producao',
    task: 'Abra a ficha da Banca de Montagem MB-50 e veja os quatro números.',
    unlocks: ['estoque'],
    completedBy: ['INSPECT_EQUIPMENT'],
    reward: 'Estação 📦 Estoque liberada.',
  },
  {
    id: 'comprar-insumo',
    title: 'Sem material não sai peça',
    body:
      'Cada Suporte Industrial come 1,8 kg de chapa de aço e 1 embalagem. A 7 peças por hora, ' +
      'isso dá uns 13 kg de aço por hora — perto de 130 kg num dia comercial. ' +
      'O material não chega na hora: tem prazo de entrega e ocupa espaço no depósito. ' +
      'Compre pensando em vários dias, não em uma tarde.',
    view: 'estoque',
    task: 'Faça um pedido de Chapa de Aço 1020.',
    unlocks: ['rh', 'contratacao'],
    completedBy: ['ORDER_STOCK'],
    reward: 'Estação 👷 Equipe liberada.',
  },
  {
    id: 'contratar',
    title: 'Máquina sem gente não anda',
    body:
      'O quadro mostra quem você tem e quais vagas estão abertas. Currículo não cai do céu: ' +
      'escolha por onde procurar. A recepção não custa nada e traz dois nomes de pouca ' +
      'experiência; a campanha custa e traz gente com bagagem; a agência é cara e é a única ' +
      'que alcança profissional bom. A praça de candidatos é a mesma a partida inteira — ' +
      'quem você contratar sai dela para sempre. Para começar, um operador da recepção resolve.',
    view: 'rh',
    task: 'Em "Onde procurar gente", use Procurar por aqui nos Currículos da recepção e contrate um Operador de Máquina.',
    unlocks: ['ferramentas'],
    completedBy: ['HIRE'],
    reward: 'Compra e instalação de ferramentas liberada.',
  },
  {
    id: 'ligar-maquina',
    title: 'Ligue a linha',
    body:
      'Coloque o operador na bancada e dê partida. A partir daí o relógio anda: cada tique é ' +
      'uma hora de jogo. A máquina roda das 8h às 18h; à noite ela para sozinha para a equipe ' +
      'descansar — você decide depois se vale pagar turno da noite. ' +
      'Ferramentas instaladas só rendem na família de máquina certa.',
    view: 'producao',
    task: 'Coloque o operador na bancada e clique em "Colocar em operação".',
    unlocks: ['vendas'],
    completedBy: ['START_EQUIPMENT'],
    reward: 'Estação 📈 Vendas liberada. O relógio começou a andar.',
  },
  {
    id: 'precificar',
    title: 'Quanto você cobra',
    body:
      'Preço acima do que o mercado costuma pagar derruba a procura; preço abaixo vende tudo e ' +
      'não sobra margem. O Suporte custa cerca de R$ 26 por peça para fazer e o mercado paga ' +
      'em torno de R$ 42. Comece testando um valor no meio do caminho e veja a procura mudar.',
    view: 'vendas',
    task: 'Ajuste o preço do Suporte Industrial e confirme.',
    unlocks: ['logistica', 'contratos'],
    completedBy: ['SET_PRICE'],
    reward: 'Estação 🚚 Logística liberada.',
  },
  {
    id: 'contrato',
    title: 'Seu primeiro cliente fixo',
    body:
      'Contrato é dinheiro certo com data marcada. Você começa vendo só o pedido avulso: uma ' +
      'entrega e acabou. Cumprindo contratos e ganhando reputação, aparecem os tipos que pagam ' +
      'mais e cobram mais — até a consignação, que só paga dias depois de entregue. ' +
      'Antes de assinar dá para negociar volume, prazo e exigência: o cliente aceita o que couber ' +
      'no seu poder de barganha, que vem da reputação, do representante comercial e da folga de produção.',
    view: 'logistica',
    task: 'Ajuste os termos se quiser e feche negócio com um dos clientes.',
    unlocks: ['financas'],
    completedBy: ['ACCEPT_CONTRACT'],
    reward: 'Estação 📊 Finanças liberada.',
  },
  {
    id: 'financas',
    title: 'Ler o resultado antes de crescer',
    body:
      'Duas contas diferentes vivem aqui. O extrato mostra o dinheiro entrando e saindo do caixa. ' +
      'O resultado do período mostra se a operação se paga: comprar material não é despesa ' +
      '(você trocou dinheiro por estoque) — vira custo quando o material vira peça. ' +
      'Por isso um dia de compra grande derruba o caixa sem derrubar o resultado.',
    view: 'financas',
    task: 'Confira o resultado do dia e siga em frente.',
    unlocks: ['manutencao', 'frota'],
    completedBy: ['TUTORIAL_ACK'],
    reward: 'Revisão de máquinas e compra de caminhão liberadas.',
  },
  {
    id: 'reposicao-automatica',
    title: 'Material que acaba sozinho para a fábrica',
    body:
      'Ficar sem material é o jeito mais caro de perder dinheiro: a linha para, mas a folha ' +
      'continua correndo igual. E o aviso é fácil de perder quando você está olhando outra tela. ' +
      'A reposição automática resolve de uma vez: você diz o saldo mínimo e quanto comprar, e o ' +
      'pedido sai sozinho antes de faltar — respeitando o espaço do galpão. ' +
      'Ligue nos dois itens que o Suporte Industrial consome e não pense mais nisso. ' +
      'Quando uma máquina precisar de revisão, a caixa de entrada avisa na hora certa.',
    view: 'estoque',
    task: 'Ligue "Repor sozinho" na Chapa de Aço 1020.',
    unlocks: ['pd'],
    completedBy: ['SET_AUTO_REORDER'],
    reward: 'Painel P&D liberado.',
  },
  {
    id: 'formatura',
    title: 'A fábrica é sua',
    body:
      'Roteiro concluído. A partir de agora o progresso é salvo sozinho e os painéis de ' +
      'Marketing, Internacional e Sustentabilidade ficam disponíveis. ' +
      'O painel de Metas, no Dashboard, mostra os próximos objetivos, e o cartão de Reputação ' +
      'mostra exatamente o que abre cliente novo, contrato melhor e crédito. ' +
      'Quando a fábrica crescer demais para você cuidar de tudo, a estação Equipe deixa ' +
      'delegar compras, manutenção, escalas, contratação e até a mesa de contratos. ' +
      'O painel Imóveis mostra o mapa de regiões e o mercado de galpões: o barracão herdado ' +
      'comporta três máquinas, e quando ele apertar você decide entre alugar, financiar ou ' +
      'comprar — sabendo que metrópole entrega rápido e cobra caro, e zona rural é o contrário. ' +
      'Mais adiante: aos 90 dias os bancos passam a emprestar, e com um ano de operação ' +
      'fundos de participação avaliam a empresa e podem comprar uma fatia dela.',
    view: 'dashboard',
    task: 'Assuma a operação.',
    unlocks: ['marketing', 'internacional', 'sustentabilidade', 'imoveis'],
    completedBy: ['TUTORIAL_ACK'],
  },
];

export const currentStep = (index: number): TutorialStep | null =>
  index >= 0 && index < TUTORIAL_STEPS.length ? TUTORIAL_STEPS[index] : null;

/** Motivo exibido no cadeado de cada recurso ainda bloqueado. */
export const LOCK_REASON: Record<string, string> = {
  producao: 'Comece pelo passo 1 do roteiro.',
  estoque: 'Abra a ficha do seu equipamento primeiro.',
  rh: 'Faça o primeiro pedido de material.',
  vendas: 'Coloque a produção para rodar.',
  logistica: 'Defina o preço do seu produto.',
  financas: 'Feche o primeiro contrato.',
  pd: 'Ligue a reposição automática de um material.',
  imoveis: 'Conclua o roteiro de abertura.',
  marketing: 'Conclua o roteiro de abertura.',
  internacional: 'Conclua o roteiro de abertura.',
  sustentabilidade: 'Conclua o roteiro de abertura.',
};
