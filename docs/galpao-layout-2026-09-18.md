# Reorganização do galpão

Produção usa as vagas de máquina adquiridas, em fileiras de até três máquinas. Uma planta de três vagas ocupa uma faixa de 19 × 5 unidades da cena, liberando a área central para expedição. P&D fica atrás do estoque de insumos: o primeiro laboratório usa 4,5 × 4,5 unidades e o setor cresce com os laboratórios instalados.

A expedição usa blocos de pallets no centro e na lateral direita, com corredores até as docas. Contratos, Estoque Balcão e vendas aguardando saída ocupam endereços separados. Cada pallet mantém produto e lote; níveis adicionais aparecem em estantes, até três níveis. As animações localizam o lote de origem/destino e passam pelos corredores. Pesquisadores acompanham a nova posição do laboratório.

O contorno do galpão depende da capacidade de armazenagem adquirida, das vagas de máquina e dos laboratórios. Quantidades e número de lotes não alongam mais o prédio. Se um salvamento muito fragmentado ultrapassar os endereços da cena, marcadores explícitos resumem os pallets restantes e a relação em Logística informa todas as quantidades e lotes separados. Esse resumo é apenas visual e não aumenta a capacidade do jogo.

Nenhum arquivo de `src/game` foi alterado. Dinheiro, estoque, produção, reservas e partidas salvas conservam as regras existentes.

## Verificação

- Cenário de 1.380 pontos de armazenagem, três máquinas e um laboratório: 348 peças em 62 pallets, distribuídos em várias colunas dentro do galpão.
- 1.700 peças em lotes fragmentados: quantidades, lotes e destinos preservados; endereços exclusivos, sem expansão do contorno.
- Percursos das docas passam por vãos entre fileiras e corredores livres.
- Testes existentes de expansão cobrem nove imóveis, 43 vagas de máquina, 16 laboratórios e 20 ampliações; produção, contratos e filas noturnas também passam.
- Inspeção visual em vista superior, vista inicial e contêiner de 690 px. Cliques abrem P&D e a área central de expedição.
- O navegador utilizou o renderizador isométrico de compatibilidade. WebGL não foi inspecionado. Corrigida a pintura das faces ocultas e da ordem do piso nessa alternativa, além dos nomes dos setores no chão.
- A verificação TypeScript continua apontando os 15 erros anteriores em AuthScreen, MarketStation e marketReducer; não surgiram erros nos arquivos desta alteração.

Executar verificações funcionais com `node tests/run-core-tests.mjs` e compilação com `npm run build`.
