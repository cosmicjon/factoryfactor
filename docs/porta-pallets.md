# Porta-pallets da produção

Em **Estoque → Resumo**, o jogador escolhe instalar **1 rack** ou **2 racks**. Um rack acrescenta 150 pontos básicos de armazenagem; dois acrescentam 300. O bônus do almoxarife é aplicado aos pontos, sem gerar estruturas adicionais. Os preços exibidos e cobrados usam a mesma função. A opção de dois racks conserva o preço e o ganho da expansão anterior. Compras sucessivas usam a capacidade atual para calcular o próximo preço.

Cada unidade inclui dois racks de representação inicial. As ampliações antigas de 300 pontos correspondem a dois racks adicionais, sem nova cobrança. O número de estruturas é derivado dos imóveis e das ampliações salvas, por isso não há novo campo de migração. Produtos, lotes, caixa e capacidade de uma partida carregada não são ajustados pela renderização.

As estruturas fixas ficam atrás das máquinas, distribuídas em quatro ruas. Cada módulo tem duas posições no piso e três níveis, totalizando seis posições para pallets. Um novo módulo ocupa a próxima rua; após a quarta, os módulos seguintes prolongam as mesmas ruas. A instalação acompanha as vagas de máquinas quando a operação adquire imóveis. Os corredores ficam entre as estruturas e se ligam às docas. Clicar em um rack abre Estoque.

Racks vazios continuam na cena. Apenas os racks instalados oferecem níveis superiores; posições livres no piso têm um único nível. Cada pallet preserva seu produto e lote. A representação resumida para fragmentação excessiva continua identificada na cena e detalhada em Logística, sem aumentar a capacidade do jogo.

## Verificação

- Compras de um e dois racks, preço e ganho, rejeição por caixa insuficiente e quantidade inválida, bônus do almoxarife e retomada de salvamentos antigos e novos.
- 41 tamanhos de ampliação, de 0 a 6.000 pontos em passos de 150: quatro ruas, endereços fixos dos módulos existentes, seis posições por rack e limites do galpão.
- Carga de 3.000 peças conciliada em cada tamanho, sem criação de estantes pela quantidade de produtos.
- Suite funcional existente passou, incluindo lotes, contratos, docas, jornadas, financeiro, gráficos, imóveis e 720 horas de simulação.
- Na interface, compra de um rack por R$ 4.800 e depois dois por R$ 10.200: caixa de R$ 17.000, cinco racks e 1.350 pontos preservados após recarregar e continuar.
- Vista inicial e superior inspecionadas com seis racks e 312 peças, em contêiner de 690 px; clique no rack selecionou Estoque. O navegador usou o modo isométrico de compatibilidade; WebGL não foi validado.
- TypeScript mantém os 15 erros anteriores em AuthScreen, MarketStation e marketReducer. Nenhum erro novo nos arquivos desta alteração.

Executar os testes com `node tests/run-core-tests.mjs`.
