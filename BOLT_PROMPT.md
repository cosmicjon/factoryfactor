# FactoryFactor · próxima implantação no Bolt

A versão privada usa apenas o plano grátis. Nenhuma compra de teste é aceita no cliente. Manter os salvamentos locais e o histórico. Não criar mercado entre jogadores, duelos por arquivo, exportações de resultados ou conexões WebSocket. Usar Supabase Auth e HTTPS para dados, sem canais Realtime.

## Licenças permanentes

- Configurar os três preços Stripe em BRL como compra única. Bronze 199 centavos, Silver 399 e Gold 599. Definir política de upgrade e reembolso antes da venda.
- Validar a conta na função de checkout. Escolher o preço no servidor por um catálogo fechado. Não aceitar montante nem identificação de outro usuário fornecidos pelo cliente.
- Validar o webhook do Stripe e a situação de pagamento. Conferir conta, moeda, preço, pedido e reembolso. Processar eventos repetidos uma única vez em transação. Não conceder direitos por URL de sucesso, perfil editável ou salvamento.
- Criar tabela privada de direitos por usuário. Permitir ao titular apenas leitura do próprio plano. A mudança para um plano pago retoma a partida suspensa sem multa retroativa. Substituir o provedor de licenças em src/game/licensing.ts e preservar a pausa manual.
- O SQL histórico de perfis e assinaturas não autoriza operações premium. Revisar políticas e migrações antes de conectar qualquer banco já existente. Não apagar dados em produção.

## CEO Ranking

Criar uma sessão autenticada exclusiva para Silver e Gold pelo servidor. Um registro associa conta, cenário inicial, semente, versão das regras, desafio e sequência. Manter os resultados oficiais separados das partidas locais. Não importar o histórico do cliente.

Receber exclusivamente comandos permitidos com sequência e identificador de operação. Validar a identidade da sessão a cada requisição. Repetições retornam a resposta gravada. Rejeitar lacunas e transições inválidas. O servidor processa a simulação ou reproduz os eventos com gerador determinístico de aleatoriedade e estado inicial registrado. Persistir o estado e avançar a sequência na mesma transação.

Calcular o resultado exclusivamente sobre o histórico produzido no servidor. O módulo src/game/ceo.ts contém as regras de cálculo e classificação. Um resultado por partida, melhor pontuação por conta e empates na mesma posição. Oferecer uma consulta HTTPS paginada com apelido, posição e pontos. Não publicar identificadores de conta nem dados financeiros. Testar duas contas, isolamento, repetição de comando, perda de conexão, alteração de save, placar forjado, reembolso e restauração.
