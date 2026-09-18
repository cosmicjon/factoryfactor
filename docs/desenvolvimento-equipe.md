# Base para desenvolvimento em equipe

## Origem

O código inicial foi preparado a partir da versão 14 do FactoryFactor no Sites, commit `8dc08005b9f7b99fba192532e4d6cabe12813338`. Os módulos executáveis e o lockfile foram preservados. A preparação acrescenta documentação e arquivos de colaboração; os caches gerados `*.tsbuildinfo` não foram incluídos.

## Próximas tarefas

1. Resolver os 15 erros TypeScript anteriores em autenticação e mercado; depois tornar `npm run typecheck` uma verificação obrigatória da integração.
2. Concluir Supabase Auth sem remover o jogo local. Revisar `src/game/SupabaseAccountStore.ts`, `src/game/SupabaseSaveStore.ts` e `src/integrations/bolt.ts` antes de escolher uma única interface de integração.
3. Revisar e unificar o esquema de dados: a interface `BoltCloudGateway` usa `ff_saves` e `ff_save_game`, enquanto o SQL anterior segue outra estrutura. Não aplicar o SQL antigo presumindo que essa interface já esteja conectada.
4. Concluir salvamento por usuário, controle de revisão e tratamento de conflitos. Preservar também a fila da doca 3 e as configurações da partida.
5. Implementar checkout e portal Stripe no servidor, com confirmação de assinatura por webhook e processamento idempotente. Configurar produtos e preços em ambiente de teste antes de usar cobranças reais.
6. Definir benefícios pagos. Pausa e velocidades continuam livres; o prompt antigo não deve reintroduzir bloqueios já removidos.
7. Validar o renderizador WebGL em um dispositivo compatível, além do modo isométrico de compatibilidade.
8. Definir o processo de publicação no Bolt ou no Sites após a revisão das mudanças. Este repositório não configura publicação automática.

## Verificações automáticas

O arquivo `.github/workflows/ci.yml` usa Node.js 24, instala pelo lockfile, executa os testes centrais e compila o cliente. A execução usa apenas leitura do repositório e não recebe chaves de serviços externos.

Referências dos componentes de integração: [actions/checkout](https://github.com/actions/checkout) e [actions/setup-node](https://github.com/actions/setup-node).
