# FactoryFactor

Jogo de gestão industrial em React, TypeScript, Vite e Three.js. A cena representa produção, equipe, materiais e expedição a partir do estado da partida.

Esta base de desenvolvimento corresponde à versão 15 do Sites, publicada em 20/09/2026. Inclui os porta-pallets e as expansões da versão anterior, além de painéis ampliáveis, ações principais acessíveis por atalhos, indicadores ajustados para telas estreitas e decisões de horas extras em painel próprio. Origem do código: commit `e129f85fd0c37c45fe47373400281a2a8fa8a56e`.

[Abrir o jogo publicado](https://factoryfactor-live.cosmicjon.chatgpt.site)

## Executar localmente

Use Node.js 24 e npm. A versão principal do Node está em `.nvmrc`.

```sh
npm ci
npm run dev
```

Abra o endereço exibido pelo Vite. A entrada atual é `src/main.tsx` → `src/App.tsx` → `src/visual/FactoryGame.tsx`. O modo local não precisa de chaves Supabase ou Stripe.

```sh
node tests/run-core-tests.mjs
npm run build
npm run preview
```

A compilação gera `dist/`. O workflow de integração executa os testes funcionais e a compilação em pushes e pull requests para `main`; ele não publica o site.

## Desenvolvimento em equipe

Leia [CONTRIBUTING.md](CONTRIBUTING.md). Trabalhe em branches curtas (`feat/`, `fix/`, `docs/`) e abra um pull request para revisão antes de integrar em `main`. Os modelos de issue e de pull request ajudam a registrar o problema, a mudança e a validação.

| Pasta | Responsabilidade |
| --- | --- |
| `src/game/` | Engine, economia, contratos, equipe e salvamento |
| `src/visual/` | Cena 3D, renderização de compatibilidade, docas, racks e gráficos |
| `src/components/` | Painéis e controles do jogador |
| `src/integrations/` | Interface preparada para integração com backend |
| `supabase/` | SQL e funções existentes para revisão e configuração |
| `server/` | Implementação anterior do mercado via WebSocket |
| `tests/` | Testes da engine, cena, docas, partidas e expansões |
| `docs/` | Decisões de implementação e ajustes recentes |

## Estado da base

- A aplicação principal utiliza partida local. Supabase, salvamento na nuvem, mercado e Stripe ainda precisam de integração e configuração completas.
- Pausa, 1×, 2× e 4× permanecem disponíveis em todos os dias.
- Os testes centrais cobrem onze grupos, incluindo contratos, docas, equipe, finanças e racks.
- `npm run typecheck` tem uma pendência conhecida de 15 erros nos módulos anteriores de autenticação e mercado. A compilação Vite não substitui essa verificação. A integração não trata TypeScript como aprovado nem executa esse comando como etapa obrigatória até essa pendência ser resolvida.
- Os relatórios antigos em `LEIA-ME.md`, `VISUAL_IMPLEMENTATION.md` e `tests/*verification.json` descrevem etapas anteriores. Consulte o código atual e os registros recentes em `docs/`.
- `BOLT_PROMPT.md` é histórico: suas instruções de bloquear velocidades após o dia 90 e suas afirmações de TypeScript sem erros não valem para esta versão. Não aplique esse arquivo integralmente. Leia [docs/desenvolvimento-equipe.md](docs/desenvolvimento-equipe.md) antes de adaptar o backend.

## Configuração e publicação

Use `.env.example` como referência de configuração local. Valores `VITE_*` são enviados ao navegador: credenciais privadas devem ficar no servidor. Arquivos `.env`, dependências instaladas e partidas salvas não fazem parte deste repositório.

A configuração de publicação existente do Sites foi preservada. Enviar commits ao GitHub não atualiza automaticamente o endereço do jogo. Uma integração de publicação deve ser configurada como tarefa separada, com revisão das alterações antes de publicar.
