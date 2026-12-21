# Equipe e movimentação

Na fábrica, abra **Tarefas → Designar responsáveis**. Cada etapa aceita um funcionário preferencial. O modo automático prioriza o posto ou a função da etapa. A equipe de apoio assume quando o titular está fora do turno ou sem tempo suficiente. A mudança vale para as próximas horas da simulação.

| Etapa | Titular padrão | Apoio permitido |
|---|---|---|
| Receber compra | Almoxarife | Supervisor, operador |
| Abastecer máquina | Almoxarife | Operador, supervisor |
| Guardar produção | Operador | Almoxarife, supervisor |
| Separar contrato | Almoxarife | Operador, supervisor |
| Carregar contrato | Almoxarife | Supervisor, operador |
| Atender balcão | Vendedor | Supervisor, almoxarife, operador |
| Carregar balcão | Almoxarife | Operador, supervisor, vendedor |

O nível de carreira afeta a velocidade. Funcionários de nível inicial podem apoiar as áreas da tabela. Manutenção e pesquisa continuam especializadas. O apoio logístico não autoriza operar uma máquina sem designação.

## Regras de tempo

- A cada hora, cada pessoa em turno dispõe de 60 minutos de movimentação. A duração depende de função, volume, perícia, nível de carreira e fadiga. Apoio usa fator de 1,25 antes do arredondamento. Esse orçamento organiza as movimentações e não substitui o cálculo de capacidade das máquinas.
- Atrasos e trabalho acima de 30 minutos aumentam a fadiga de quem executa as tarefas. O descanso segue a regra anterior.
- A compra é paga ao pedir. A carga só entra no saldo utilizável depois da descarga. O trânsito externo segue o prazo do fornecedor ou do veículo.
- A ordem precisa de máquina equipada, operador, insumo e tempo para abastecer e armazenar a produção. O motor reserva as etapas do lote na mesma hora antes de consumir materiais. Pode haver várias etapas em uma hora.
- A reserva protege o saldo do contrato. A doca só recebe o lote completo depois da separação. O manifesto identifica os lotes. O despacho exige carregamento. O dia de vencimento fica disponível por inteiro, com multa no fechamento se o despacho continuar pendente. A chegada confirma a entrega.
- Pedidos de balcão aguardam disponibilidade. O faturamento usa o preço vigente ao atender e só ocorre com peças livres e equipe para atendimento e saída. A fila antiga de vendas já faturadas permanece compatível e não gera nova receita.

## Verificação

Execute `node tests/run-core-tests.mjs` após instalar as dependências. A suíte de movimentação cobre falta de função compatível, preferência do responsável, apoio, fila, fadiga, faturamento, retomada de ordem, conservação de lotes e reserva de tempo sem execução parcial. A partida de 90 dias usa o roteiro de `tests/session90.ts`. O registro desta versão fica em `tests/movement90-results.json`, separado do histórico da v3.

## Duração por lote

Os tempos iniciais de balanceamento são expressos em minutos simulados. A preparação é cobrada uma vez por lote e etapa. A parcela variável é a quantidade dividida pela taxa da etapa.

| Etapa | Preparação (min) | Quantidade por minuto |
|---|---:|---:|
| Descarga | 10 | 30 na unidade da compra (kg, L ou unidades) |
| Abastecimento | 5 | 8 peças previstas |
| Armazenagem | 5 | 6 peças |
| Separação para a doca 2 | 7 | 8 peças |
| Carregamento na doca 2 | 7 | 10 peças |
| Atendimento no balcão | 4 | 5 peças |
| Carregamento na doca 3 | 5 | 7 peças |

A base é multiplicada pelo fator de apoio e pelo fator de perícia, fadiga e carreira. O resultado é arredondado para cima em minutos. Descarga, separação e carregamento de contrato acima de uma hora mantêm o trabalho realizado mesmo com troca de turno. A alteração dos lotes de um contrato exige nova conferência. A entrada ou saída só se efetiva ao terminar. Na produção, o lote pode ser reduzido para caber no tempo disponível. O balcão mantém o limite de 40 peças por atendimento.

O tempo de máquina é separado da movimentação. Cada equipamento registra 60 vezes a carga processada dividida pela capacidade horária efetiva. O painel Tarefas mostra os minutos da última hora simulada.
