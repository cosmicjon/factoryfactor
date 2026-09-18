# Contratos e expedição por lotes

## Comportamento

- Proposta e assinatura usam a mesma avaliação dos termos atuais. Ela considera os turnos restantes antes de cada despacho, contratos ativos, peças prontas, carga de máquina de cada produto e ordens abertas quando esse modo está selecionado. Estoque não é contado duas vezes. Acabamento usa a qualidade dos lotes existentes e a qualidade atual para produção futura. Bloqueios de assinatura e avisos de risco são apresentados em um único resultado.
- A capacidade é a das máquinas operando e com operadores. Uma semana de vendas fracas não reduz artificialmente a capacidade de uma máquina nova. A projeção pressupõe manutenção dos insumos, da equipe e do funcionamento das máquinas; não garante execução futura nem inclui horas extras na previsão.
- Um lote por ordem de fabricação; na produção automática, um lote por produto e dia. Peças inteiras, com retirada FIFO. A prioridade de produção contratual não multiplica a quantidade a fabricar.
- Cada pallet contém um produto, um lote e um destino. Contratos recebem suas reservas e saldo livre, sem consumir a reserva de outro cliente. Balcão consome apenas o Estoque Balcão. A reserva mantém a janela dos próximos dois dias e a exclusividade. A qualidade da carga é calculada a partir dos lotes retirados.
- Embalagens: suportes em caixas de 10 peças; gabinetes com proteção individual; redutores em caixotes de 2 peças. Até quatro embalagens por pallet. Outros produtos usam caixas identificadas de cinco peças. Embalagens parciais contêm peças inteiras.
- Vendas noturnas aguardam em pallets por lote na área violeta, separadas dos saldos vendáveis. Ao abrir a doca, ocorre somente o transporte, sem uma segunda venda. Checkpoints conservam as identidades dos lotes aguardando.
- Estoques grandes usam pilhas numeradas de pallets do mesmo lote. A cena mostra até três níveis de cada pilha e o rótulo informa seu total. As áreas expandem dentro dos limites calculados da planta.
- Logística → Expedição detalha os produtos, lotes, quantidades, embalagens, pallets e clientes. As abas continuam navegáveis por toque, setas e teclado, sem indicação animada ou transição lateral automática.
- Reserva configurável permanece em Estoque → Resumo (padrão R$ 5.000). Mantidos capital de giro até R$ 5.000 no dia 7, laboratório de R$ 6.000 e Gabinete com 150 peças/qualidade 72. O botão noturno agora se chama “Pular para 8h”; segue processando cada hora e para em alertas importantes.

## Compatibilidade

Saves antigos recebem lotes para suas unidades completas. Resíduos fracionários permanecem no saldo econômico; não são apresentados como uma peça física. Não há alteração no identificador ou na versão do salvamento. Campos novos são opcionais. Tutorial continua com o aviso de não persistência existente.

## Verificação

`tests/expedition-contracts.test.ts` cobre equivalência entre avaliação e assinatura, produtos com cargas diferentes, prazos, estoque sem máquina em funcionamento, qualidade do lote, exclusividade, reservas sem duplicação, retirada FIFO, embalagens, limites da planta, 48 horas conciliadas, fila noturna persistida e manifesto de contrato.

A suíte principal inclui os cenários anteriores de caixa, progressão, salto noturno, força de trabalho, snapshots, docas, finanças, gráficos, expansão e simulação da engine.

Inspeção na prévia: navegação sem animação, contratação/alocação de operador, produção, aba Expedição e cenário controlado com suportes, gabinetes e redutores separados nas três áreas. O navegador utilizou o modo isométrico de compatibilidade; WebGL não foi validado. Os 15 erros TypeScript antigos em AuthScreen, MarketStation e marketReducer permanecem fora deste ajuste.
