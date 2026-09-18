# FactoryFactor — fábrica visual

A implementação acrescenta uma apresentação interativa em Three.js ao projeto anexado. Dos 39 arquivos em `src/game` e `src/shared`, 37 permanecem idênticos ao ZIP. Nesta atualização, somente `content.ts` (intervalo do relógio) e `entitlements.ts` (liberação dos controles de tempo) receberam mudanças solicitadas. O motor de produção, economia, imóveis e seu reducer permanecem idênticos. Os SHA-256 originais e atuais constam em `tests/engine-integrity.json`.

## O que mudou

- `src/App.tsx`: troca da composição de tela; mantém AccountProvider, GameProvider, todos os painéis originais e os bloqueios do roteiro.
- `src/components/Intro.tsx`: callback opcional para fechar a apresentação dentro da nova composição.
- `src/visual`: observação do estado, fábrica tridimensional, alternativa Canvas para indisponibilidade de WebGL e interface responsiva.
- Dependência de apresentação: Three.js 0.180.0, com lockfile atualizado.
- Metadados e configuração de publicação estática.

## Correspondência com a engine

| Representação | Origem |
| --- | --- |
| Uma figura por funcionário dentro do turno | `employees`, função, estação e jornada original; figuras ocultas fora do turno |
| Uma máquina por equipamento | `equipment`, modelo, integridade, status e `hoursRun` |
| Funcionários noturnos | Mesma condição de turno de `processHourlyCosts` |
| Materiais nas estantes | `stock[].qty`; cada estante agrega o saldo de um item |
| Produtos prontos | `finishedGoods`; lotes agregados por produto |
| Produção da hora | Diferença de `totalProduced` |
| Saída por produto | Balanço de produtos prontos + venda local + despacho de contrato |
| Venda local | Novo lançamento de venda / preço efetivo usado pela engine |
| Consumo produtivo | Quantidade conciliada por produto × BOM × economia de material original |
| Recebimentos | Transição de remessa de recebimento para concluída |
| Entregas | Remessas de entrega criadas pela engine |
| Caminhões e prazo | Remessas em trânsito, frota disponível e horas de partida/chegada |
| Papéis nos escritórios | Currículos, lançamentos e contratos efetivamente existentes |
| Laboratórios | `laboratories`; pesquisadores são os funcionários reais dessa função |

A engine não fornece coordenadas de pessoas, trajetos físicos, posições das máquinas dentro dos imóveis ou produção individual por equipamento. O layout e os trajetos são representações esquemáticas. O fluxo produtivo é consolidado por setor; não se inventa uma alocação de produto por máquina. Os equipamentos mantêm a contagem e o estado originais.

As animações representam a última hora concluída. Os saldos da interface já incluem essa hora. Pausar interrompe o movimento; as velocidades existentes continuam em 1×, 2× e 4×. Caixas representam lotes agregados, não uma unidade por caixa. Os rótulos mostram valores arredondados e o estado mantém a precisão original. Rótulos detalhados surgem ao aproximar a câmera; o painel de fluxos mantém a lista quantitativa completa. Uma falha de conciliação suprime os lotes não confirmados, mantendo o total real de produção visível.

## Validação realizada

`tests/visual-engine.test.ts` executa o roteiro original por ações do reducer e 720 horas de simulação, mais 96 horas de cenários com diversos produtos, equipamentos e economia de insumos. Inclui verificações de imutabilidade do observador, virada de dia, estoque insuficiente, equipamentos quebrados, recebimentos, despacho, turno noturno e quantidades fracionárias.

Comando, após instalar as dependências:

```sh
node -e "require('esbuild').buildSync({entryPoints:['tests/visual-engine.test.ts'],outfile:'/tmp/factoryfactor-visual-test.mjs',bundle:true,platform:'node',format:'esm'})"
node /tmp/factoryfactor-visual-test.mjs
npm run build
```

Resultado registrado: tutorial concluído, 720 horas, 1.234 lotes observados, 15 recebimentos e um despacho de contrato. A produção foi de 1.358,2442048196842 unidades. Esse é um teste automatizado da integração, não uma sessão jogada visualmente no navegador.

O projeto original apresenta 15 erros TypeScript em arquivos de autenticação e mercado. A versão visual apresenta os mesmos 15, sem erros novos (`tests/typecheck-comparison.json`). Esses trechos foram preservados; a compilação de produção pelo Vite concluiu.

Não foi realizada inspeção gráfica no navegador nem medição de FPS em aparelho real. A alternativa Canvas e os detalhes gráficos estão implementados, mas não foram verificados visualmente nesta entrega.

O armazenamento da partida segue a regra original: neste navegador, habilitado após concluir o roteiro, a cada virada de dia. As integrações de conta, mercado e servidor do anexo foram preservadas; esta apresentação usa o mesmo modo local inicial do aplicativo original.

Documentação da biblioteca de apresentação: https://threejs.org/docs/.


## Ajustes das docas e expedição noturna

- Doca 1 recebe insumos. O percurso das remessas recebidas termina nessa doca.
- Doca 2 despacha contratos. Caixotes azuis, largos e cintados representam o produto reservado.
- Doca 3 despacha vendas de balcão. Caixas de papelão, menores e com fita, representam estoque livre e balcão.
- A separação do produto pronto particiona o saldo real. Segue a reserva de entregas dos próximos dois dias e a exclusividade já existentes no motor; a soma entre contrato e estoque/balcão é exatamente `finishedGoods`.
- Vendas de balcão fora das 08h–18h acumulam visualmente na área de espera da doca 3. A fila sai na primeira hora de expediente, às 08h, ou no próximo tique com uma máquina em operação no turno noturno. Uma máquina parada com a opção noturna marcada não constitui operação noturna ativa.
- A venda e sua receita mantêm o instante original. A fila reúne mercadoria já vendida e não soma novamente ao estoque vendável ou ao faturamento. `expedicao_balcao` é somente um movimento visual.
- O arquivo da partida original não recebe campos novos. A fila é guardada em um registro visual separado no mesmo navegador, vinculado por assinatura ao exato estado salvo pela engine. Não há salvamento dessa fila durante o roteiro. Filas de outro ponto de salvamento são recusadas. Uma partida antiga sem esse registro passa a acumular as vendas observadas a partir da nova versão.
- A equipe contratada continua no cadastro e na folha. As figuras fora do seu turno deixam de ser construídas na cena, inclusive seus rótulos.

Validação adicional: `tests/docks.test.ts` verifica as três rotas, limites das 18h e 08h, 14 horas de acúmulo noturno, abertura 24h, pausa, persistência na virada do dia, mudança de preço, precisão fracionária, divisão dos produtos, exclusividade e turno da equipe. No cenário verificado, 9,170194598216266 unidades vendidas durante a noite resultaram em uma única expedição do mesmo total às 08h.

Os ajustes das docas acrescentaram `dock-layout.ts`, `dock-model.ts` e `useDockFrame.ts` sem alterar arquivos da engine naquela etapa.


## Ritmo, reinício e expansão das plantas

- O intervalo real passou de 1,4 para 6 segundos por hora do jogo. Em 1× um dia leva 144 segundos; em 2×, 72 segundos; em 4×, 36 segundos. O relógio e as animações usam a mesma constante. Não houve alteração de produção por hora, custo, prazo ou duração dos turnos.
- Pausa, atalho Espaço, 1×, 2× e 4× permanecem disponíveis em todos os dias e planos. As regras dos demais recursos de conta continuam iguais.
- “Reiniciar jogo” fica em Visão Geral, solicita confirmação e apaga a partida e a fila visual de doca. O GameProvider e a cena são remontados para voltar ao estado inicial, reinicializando o indicador de salvamento, o painel, a câmera e o tutorial. A conta é preservada.
- `plant-layout.ts` calcula o piso, as paredes, as zonas clicáveis, as estantes e o espaço de P&D. A envoltória acompanha as novas linhas de armazenagem, produtos prontos, laboratórios e vagas das unidades adquiridas. A câmera acompanha a mudança dos limites.
- As plantas adquiridas aparecem no seletor e recebem módulos demarcados conforme as vagas reais de cada imóvel. “Localizar planta”, no painel original de imóveis, enquadra seu módulo na cena. O painel mantém compra, aluguel, financiamento, parcelas e devolução com as regras originais.
- A engine não possui alocação de equipamento por imóvel. A apresentação distribui as figuras na ordem dos imóveis e das máquinas, respeitando as vagas de cada unidade; essa organização não transfere ativos nem cria resultados locais. Estoque, equipe de apoio, produção, caixa e logística continuam compartilhados e são mostrados uma única vez na operação. O seletor muda o enquadramento, não os resultados globais.
- As estantes agregam saldos por item; vagas decorativas de armazenagem acompanham a capacidade até 48 estantes, sem limitar saldos ou capacidades do jogo. Todos os itens reais têm sua estante rotulada. A fila vendida da doca 3 usa um lote agregado dentro da baia, com detalhamento por produto no painel, para não invadir outros setores.

Verificação desta atualização: `tests/expansion-controls.test.ts` passou com 14 tipos de insumo, 20 ampliações internas, aquisição e devolução de aluguel, os 9 imóveis, 43 máquinas, 16 laboratórios e 35 tipos de produto pronto. Verifica limites da envoltória e das áreas, posições exclusivas, funcionários acompanhando equipamentos, controles após o dia 90 e reinício do estado/salvamento. Os testes anteriores de docas e 720 + 96 horas também passaram novamente. A inspeção TypeScript manteve os 15 erros preexistentes, sem novos erros. Não foi realizada inspeção visual no navegador.


## Atividade visual do financeiro

- `finance-model.ts` observa os IDs dos novos lançamentos, inclusive ações realizadas com o relógio pausado e entradas/saídas cujo efeito líquido seja zero. O carregamento de uma partida não reapresenta lançamentos históricos como novos.
- Notas e moedas verdes caminham até a mesa quando há entrada de caixa; notas coral saem quando há pagamentos. As figuras agregam valores, não são uma moeda por real.
- Documentos azuis representam novas contas a receber. Consignação só produz a animação de dinheiro quando o pagamento é efetivamente registrado pela engine.
- Documentos cinza representam movimentos apenas de resultado, incluindo CMV; não são contados novamente como saída de caixa. Registros antigos sem `flow` mantêm a interpretação original de `ambos`.
- A mesa mostra o saldo atual, entradas e saídas do dia, valores a receber, dívida e próximo vencimento. As barras comparam os valores efetivos do dia. Não há funcionário fictício no financeiro.
- Até três avisos breves por lote destacam categorias do extrato, novas contas a receber, parcela próxima/em atraso, entrada no caixa negativo e resultado de um dia fechado. Vencimentos e eventos excepcionais têm prioridade. Os valores completos permanecem no painel financeiro original.
- Os avisos duram até seis segundos em 1×; figuras e avisos acompanham 2×/4× e congelam com a pausa. O controlador financeiro é separado dos lotes materiais e continua reconhecendo alterações na mesma hora. Reiniciar remove as figuras e mensagens da partida anterior.
- “Reiniciar jogo” foi movido do cabeçalho/ajuda para o topo de Visão Geral, mantendo a confirmação e o procedimento de reinício existente.

`tests/finance-scene.test.ts` passou: entrada de 123,456, saída de 105,375 e registro de resultado de -15 conciliados sem duplicidade, pagamento de consignação de 321,75 pela engine, movimentações de efeito líquido zero, vencimentos, fechamento diário, saldo negativo, ausência de repetição, controle de pausa/velocidade e expiração dos avisos. O teste também executa o controlador de animações com primitivas Three.js, sem navegador ou captura visual. Os 39 arquivos da engine mantêm exatamente o conteúdo da atualização anterior. A verificação TypeScript apresenta os mesmos 15 erros preexistentes, sem novos erros. Não foi feita inspeção gráfica no navegador.

## Gráficos no piso e quantidades por área

- `metrics-model.ts` deriva três gráficos dos últimos sete dias, incluindo o dia corrente parcial. Não altera a engine, seu histórico, o salvamento ou as regras comerciais.
- Vendas: duas linhas, balcão em laranja e contratos em azul. A quantidade total vem de `history[].sold` e `today.sold`; os despachos de contrato vêm das remessas, e o restante é balcão. A janela de sete dias está dentro dos dez dias de retenção de remessas concluídas. Os despachos à meia-noite integram o fechamento do dia anterior, como em `processDailyClose`. Não se divide receita pelo preço atual nem se usa a quantidade arredondada das descrições do extrato.
- O gráfico de vendas conta a venda no momento definido pela engine. Expedir no dia seguinte as caixas já vendidas não gera outra venda. A quantidade aguardando transporte aparece separadamente na doca 3.
- Finanças: colunas de lucro/prejuízo e gastos pelos mesmos critérios da DRE. Capital inicial e movimentos apenas de caixa não viram lucro. O prejuízo aparece abaixo da linha de zero. O gráfico de caixa, no espaço livre ao lado de Vendas, mostra entradas e saídas e exclui movimentos somente de resultado. Contas a receber aparecem como entrada somente no pagamento.
- Os gráficos usam os dias do extrato para finanças e os fechamentos para unidades vendidas. São as duas fontes existentes no jogo, que têm a regra de virada de dia descrita acima. Ausência de fechamento aparece como lacuna, sem inventar valores. Zero é representado como zero, sem barras mínimas artificiais.
- `chart-drawing.ts` desenha eixos, escalas, legendas e séries. O mesmo desenho é usado nas texturas do piso, na vista Canvas e na ampliação. O toque sobre um gráfico ou o botão de gráficos da câmera abre uma janela com seleção do gráfico e tabela de valores por dia, inclusive para teclado.
- Quatro cartões indicam insumos, produtos reservados para contratos, produtos disponíveis para balcão e mercadorias vendidas que aguardam a doca 3. Os insumos são somados por unidade de medida; kg, litros e unidades não são misturados. Os valores são apresentados com até duas casas decimais e preservam a precisão original no estado.
- As posições dos cartões se ajustam para reduzir sobreposição. As figuras e os gráficos acompanham a cena; o controle de rótulos também controla os cartões. A expansão dos imóveis mantém os gráficos dentro da envoltória da operação compartilhada.
- A antiga representação de barras sobre a mesa e o armário foram reposicionados para liberar o piso do financeiro, mantendo as animações de lançamentos, documentos e avisos.

Verificação: `tests/metrics.test.ts` passou com 216 horas da engine e nove fechamentos diários; conferiu os gráficos contra os fluxos observados e a DRE, inclusive preço alterado, unidades fracionárias, consignação, prejuízo, caixa líquido zero, reinício, recarga, lacunas e retenção. Uma adaptação de Canvas que registra chamadas conferiu a emissão dos três gráficos e quatro cartões no modo de compatibilidade e a ausência de coordenadas não finitas. Isso não constitui inspeção gráfica no navegador. O teste de atividade financeira anterior também passou. A compilação Vite passou; a verificação TypeScript manteve os mesmos 15 erros preexistentes de autenticação/mercado, sem novos erros.

## Menu inicial, configuração e tutorial opcional — versão 6

- `MainMenu.tsx` e `main-menu.css` acrescentam o painel inicial com Tutorial, Novo Jogo, Continue, Configuração e Sair, resumo real da partida, cena pausada ao fundo e confirmação de substituição de partida. Continue fica desativado sem salvamento ou sessão em memória. O menu suporta teclado, controles de formulário nativos e confirmação modal nativa.
- Tutorial inicia o roteiro de dez passos. Novo Jogo ignora apenas as etapas de onboarding. O botão de pular durante o tutorial mantém o estado econômico, inclusive decisões já executadas. `session-model.ts` deriva as liberações dos passos existentes; não simula ações nem concede ativos adicionais. Crédito e investidores continuam sujeitos à progressão original.
- `GameProvider` recebeu somente dois parâmetros opcionais: estado inicial selecionado e suspensão do intervalo pelo menu. O valor de pausa/velocidade da partida não é sobrescrito. O restante do reducer, as fórmulas, os dados iniciais e o formato do salvamento permanecem iguais.
- A sessão e `useDockFrame` permanecem montados enquanto a interface de jogo é substituída pelo menu. Isso preserva as filas da doca 3 e o tutorial em memória. A cena interativa é desmontada ao sair para o menu e a tela Sair libera também a cena de fundo.
- `session-storage.ts` grava o estado e seu checkpoint de docas na mesma ação. Em falha, tenta restaurar o par anterior e informa a indisponibilidade, mantendo a partida atual em memória. Não há gravação de tutorial incompleto. Abrir o menu inicial não cria uma partida nem sobrescreve um save válido.
- As preferências de rótulos, câmera e velocidade inicial ficam em registro separado no navegador e sobrevivem a uma nova partida. A velocidade escolhida nas configurações se aplica apenas a novas partidas; os controles de pausa, 1×, 2× e 4× continuam disponíveis durante o jogo.
- Menu no cabeçalho salva e suspende a operação. Esc fecha o painel aberto ou abre o menu. Reiniciar jogo continua em Visão Geral e usa a confirmação do menu. A tela de falência oferece retorno ao menu. Sair mostra a orientação para fechar a aba; não tenta fechar uma aba aberta pelo usuário.

Verificação: `session-menu.test.tsx` confere dados originais, tutorial parcial, limite de liberações, leitura sem escrita no menu, configurações, restauração exata de estado/docas, falha de escrita e expedição da fila noturna após recarga. `session-lifecycle.test.tsx` monta o App com React 18 e relógio controlado, exercita os botões, suspensão real do intervalo, confirmação/cancelamento, Continue, configuração, Sair, tutorial em memória, pular tutorial, fila noturna, pagehide, falha e nova tentativa de salvar e atalho Esc. O renderizador da cena não é iniciado nesses testes; eles não constituem inspeção gráfica. `tests/run-menu-tests.mjs` executa ambos, usando `react-test-renderer@18.3.1` como dependência opcional de desenvolvimento.

Os testes anteriores de docas (14 horas noturnas) e gráficos (216 horas, nove fechamentos) também passaram nesta atualização. A compilação Vite passou e a verificação TypeScript manteve os 15 erros preexistentes, sem erros novos. Dos 39 arquivos de engine comparados com a versão 5, apenas `GameContext.tsx` mudou, com a inicialização e suspensão opcionais descritas acima.
