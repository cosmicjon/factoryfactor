# Base para desenvolvimento em equipe

## Origem

O código inicial foi preparado a partir da versão 14 do FactoryFactor no Sites, commit `8dc08005b9f7b99fba192532e4d6cabe12813338`. Os módulos executáveis e o lockfile foram preservados. A preparação acrescenta documentação e arquivos de colaboração; os caches gerados `*.tsbuildinfo` não foram incluídos.

## Sincronização da versão 15 — 20/09/2026

A base acompanha a versão 15 publicada no Sites, commit de origem `e129f85fd0c37c45fe47373400281a2a8fa8a56e`. A atualização copia os 17 arquivos de interface alterados desde a versão 14; os módulos da engine, as dependências e os arquivos de colaboração permanecem iguais.

- Painéis com opção de ampliar ou reduzir, pausa e seleção de velocidade no cabeçalho ampliado.
- Atalhos nas abas de resumo para as ações principais de cada setor.
- Indicadores ajustados para telas estreitas e informações secundárias em seções recolhíveis.
- Pesquisa, imóveis, marketing, internacional e sustentabilidade organizados em abas.
- Aviso compacto do RH, com aprovação ou recusa de horas extras em painel próprio.

Nesta sincronização, os onze grupos de testes centrais e a compilação Vite passaram localmente. A pendência anterior de TypeScript permanece registrada no README.

A validação visual da versão publicada incluiu as abas dos setores, larguras de computador e celular, preservação dos campos ao alternar abas e decisões de horas extras. Isso não substitui uma nova partida longa nem a validação WebGL pendente abaixo.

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
