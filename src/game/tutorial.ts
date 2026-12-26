import type { FeatureId, TutorialStep } from './types';

/** O que já está disponível antes do primeiro passo. */
export const INITIAL_UNLOCKS: FeatureId[] = ['dashboard'];

function mission(id:string,title:string,view:TutorialStep['view'],task:string,body:string,event:string,unlocks:FeatureId[]=[]):TutorialStep {
  return {id,title,view,task,body,completedBy:[event],unlocks};
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  mission('inicio','Seu primeiro turno','dashboard','Conheça a fábrica e acompanhe um pedido até o cliente.','O relógio começa parado. O progresso será salvo ao concluir ou pular o tutorial.','TUTORIAL_ACK',['producao']),
  mission('bancada','Conheça a bancada','producao','Em Máquinas, abra a ficha da MB-50.','Veja a capacidade por hora e quantos operadores a bancada exige.','INSPECT_EQUIPMENT',['estoque']),
  mission('compra','Compre a chapa de aço','estoque','Em Materiais, peça Chapa de Aço 1020.','O pedido sai do caixa agora. A carga só entra no estoque depois da descarga.','ORDER_STOCK',['rh','contratacao']),
  mission('equipe','Contrate um operador','rh','Em Contratação, busque currículos na recepção e contrate um operador.','O operador também pode ajudar na descarga durante o turno.','HIRE',['ferramentas']),
  mission('recebimento','Da doca 1 ao estoque','estoque','Acompanhe a descarga do aço e o transporte até o rack.','A descarga depende de pessoal em turno, espaço e empilhadeira a gás.','recebimento'),
  mission('ligar','Ligue a bancada','producao','Em Máquinas, escolha o operador em “Quem opera” e coloque a MB-50 em operação.','A linha automática começa a produzir o Suporte Industrial.','START_EQUIPMENT'),
  mission('material','Abasteça a bancada','producao','Observe a equipe levar o material até a bancada.','Se a linha parar, confira a escala, o aço e as embalagens.','material'),
  mission('producao','Guarde as primeiras peças','producao','Acompanhe a fabricação e a ida do lote ao rack de produtos prontos.','O armazenamento usa a empilhadeira elétrica. Peças prontas podem atender balcão ou contratos.','producao',['vendas']),
  mission('preco','Defina seu preço','vendas','Em Catálogo, altere e aplique o preço do Suporte Industrial.','Compare o custo por unidade com o preço de venda.','SET_PRICE'),
  mission('reposicao','Planeje a próxima compra','estoque','Em Materiais, ative a reposição automática do aço e da embalagem.','Confira o mínimo para compra e a reserva de caixa antes de ativar.','SET_AUTO_REORDER',['logistica','contratos']),
  mission('contrato','Feche o primeiro contrato','logistica','Em Contratos, busque propostas e assine uma de Suporte Industrial.','Prefira o menor lote que consiga entregar com o estoque disponível.','ACCEPT_CONTRACT',['frota','manutencao']),
  mission('reserva','Separe o pedido','logistica','Acompanhe o lote reservado sair do rack para a doca 2.','A separação começa até dois dias antes do prazo. Mantenha a linha abastecida.','reserva'),
  mission('entrega','Embarque na doca 2','logistica','Observe a equipe carregar o caminhão na data de despacho.','Sem frota própria, o frete é terceirizado. O contrato continua em aberto durante a viagem.','entrega'),
  mission('cliente','Aguarde o cliente','logistica','Acompanhe a viagem até a confirmação da entrega.','Em Logística, consulte as cargas em trânsito. A entrega pode gerar uma conta a receber.','RECEIPT',['financas','pd']),
  mission('resultado','Feche o primeiro ciclo','financas','Abra Finanças, confira o caixa e as contas a receber e conclua o tutorial.','Compare compras, salários e frete com as vendas. Uma entrega a prazo ainda não é dinheiro em caixa.','TUTORIAL_ACK',['marketing','internacional','sustentabilidade','imoveis']),
];

export const watchedJobs = ['recebimento','material','producao','reserva','entrega'];
export const watching = (id?:string) => !!id && (watchedJobs.includes(id)||id==='cliente');

export const currentStep = (index: number): TutorialStep | null =>
  index >= 0 && index < TUTORIAL_STEPS.length ? TUTORIAL_STEPS[index] : null;

/** Motivo exibido no cadeado de cada recurso ainda bloqueado. */
export const LOCK_REASON: Record<string, string> = {
  producao: 'Comece pelo passo 1 do roteiro.',
  estoque: 'Abra a ficha do seu equipamento primeiro.',
  rh: 'Faça o primeiro pedido de material.',
  vendas: 'Guarde o primeiro lote produzido.',
  logistica: 'Ative a reposição de aço e embalagens.',
  financas: 'Aguarde a primeira entrega.',
  pd: 'Conclua a primeira entrega.',
  imoveis: 'Conclua o roteiro de abertura.',
  marketing: 'Conclua o roteiro de abertura.',
  internacional: 'Conclua o roteiro de abertura.',
  sustentabilidade: 'Conclua o roteiro de abertura.',
};
