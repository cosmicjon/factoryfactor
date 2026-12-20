# FactoryFactor · Operação e entregas

A versão privada Teste 3D v2 corresponde ao commit do Sites `6311f599e17e96a8e10d6439d9ff2c2eefd6dcf0`. O commit `3d501ddb2e402b95297b5cfc13f29834039b5897` na branch `feat/fluxo-v2` importa a árvore idêntica `02ccb1bd7d77651e8e437eb3949e91d5dcc6ffc3` sobre o ancestral GitHub `eb994a147a6836ae7d24d72b50f05b8805c4fd76`.

## Como conferir

Em Estoque → Resumo, confira consumo planejado, saldo e compras nas próximas 24 horas. As datas das compras aparecem mesmo fora desse horizonte. A simulação usa a programação atual, perdas de estoque, turnos, horas extras aprovadas e entradas confirmadas. Exclui novas decisões, quebras aleatórias e renegociações. A experiência, a perícia, o cansaço e a moral definem a antecedência do funcionário. Um aviso permanece na tela e o histórico recebe um registro por risco contínuo de produto e material.

Na cena, toque em uma máquina, rack ou doca ou use Inspecionar fluxo. O X restaura todos os fluxos. A fábrica calcula capacidade em conjunto. Para identificar os produtos ligados a cada máquina, o código distribui o trabalho na ordem dos equipamentos, sem mudar a produção. As quantidades mostradas são dos lotes da linha, inclusive quando duas máquinas participam do mesmo produto.

Em Logística, a reserva segue prazo e depois ID. Mantém-se a janela de dois dias da v2 e a exclusividade. Uma reserva parcial aparece como Reservado. A carga completa fica Na doca. A doca 2 atende todos os contratos, separados pelo ID do pedido e do lote. O gráfico comercial continua registrando saídas no despacho. O cliente recebe a carga e o contrato avança na chegada.

## Testes de operação

- Com 11 unidades e um pedido de 10, a base mostrou 11 prontas. A branch separou 10 reservadas e 1 livre. Com outro pedido de 10, o segundo recebeu somente 1. O balcão não conseguiu retirar nenhuma. Com mais 9, saíram dois manifestos distintos e as duas entregas foram confirmadas na chegada.
- Ana avisou às 8h do dia 1 sobre o ABS do Gabinete Técnico. Houve produção parcial às 12h e parada total às 13h. A compra tinha chegada marcada para as 8h do dia 3. A antecipação da compra para as 12h do dia 1 removeu o risco. Os testes também variam perícia e turno.
- O save local de teste foi gerado pelo código original da v2 com uma entrega em trânsito já contabilizada. O navegador abriu o save na branch e exibiu 10 em trânsito para AgroPeças. A migração também foi testada duas vezes no mesmo estado.
- Chromium em WebGL 2 por SwiftShader a 1366 × 820 e com WebGL desativado a 390 × 844. Verificados seletor, três docas, rack, máquina e previsão de estoque. O teste móvel usou viewport emulado.
- A compilação Vite passou. As 12 suítes de núcleo e as 2 de menu passaram. O teste montado usa temporizadores de disparo único, como o provedor, e soma a fila noturna por lote. O TypeScript ainda emite os mesmos 15 erros da base em AuthScreen, MarketStation e marketReducer.

## Partida isolada

O teste iniciou um jogo novo às 8h, com R$ 32.000, e avançou 2.160 horas. A estratégia contratou um operador, manteve a bancada inicial, comprou insumos, fez sete manutenções e priorizou ofertas viáveis de suportes, uma por vez. O script usa ações do reducer. A parada por falta de insumo conta a hora com demanda e capacidade em que a linha inteira ficou sem trabalho por falta de material. Uma hora com produção parcial não entra no contador.

| Dias decorridos | Caixa | Peças | Cargas recebidas pelo cliente | Contratos concluídos | Horas paradas |
|---|---:|---:|---:|---:|---:|
| 30 | R$ 41.057,61 | 1.386 | 8 | 6 | 0 |
| 60 | R$ 59.063,29 | 2.767 | 14 | 9 | 0 |
| 90 | R$ 80.149,54 | 4.140 | 20 | 10 | 0 |

Com a mesma política, a v2 terminou com R$ 83.248,72, 4.178 peças e 6 contratos marcados como concluídos. A v2 já contava despachos. A sequência de ofertas e assinaturas divergiu entre as partidas. Uma rodada por versão é insuficiente para atribuir a diferença de caixa ao balanceamento. A referência anterior de R$ 234.581,33, 6.930 peças e 11 contratos foi mantida separada. Preços, demanda e custos permaneceram intactos.

O arquivo `tests/session90-results.json` contém os 90 fechamentos acumulados. Para repetir a partir da raiz, use Node 24 e execute os comandos abaixo. A dependência opcional do teste de menu fica fora do projeto.

```sh
npm ci
npm run build
node tests/run-core-tests.mjs
npm install --prefix /tmp/ff-menu react-test-renderer@18.3.1
FACTORY_TEST_RENDERER=/tmp/ff-menu/node_modules/react-test-renderer node tests/run-menu-tests.mjs
node_modules/.bin/esbuild tests/session90.ts --bundle --platform=node --outfile=/tmp/session90.cjs
node /tmp/session90.cjs
npm run typecheck
```
