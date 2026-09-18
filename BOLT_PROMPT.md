# Primeiro prompt para o Bolt

Cole o bloco abaixo no Bolt, com o projeto já importado.

---

## Contexto

Este é o **FactoryFactor**, um simulador de gestão de fábrica em React + TypeScript + Vite + Tailwind, já funcionando por inteiro em modo offline. São ~17.000 linhas, com `npm run typecheck`, `npm run lint` e `npm run build` passando limpos. **Não reescreva o jogo.** A simulação, o catálogo, as estações e a interface estão prontos e testados — uma partida completa de 90 dias foi jogada de ponta a ponta.

Seu trabalho é ligar o backend e a monetização. Tudo o que você precisa tocar já tem uma costura preparada no código.

## Como o jogo funciona hoje

- Estado inteiro num `useReducer` (`src/game/reducer.ts`), motor determinístico em `src/game/engine.ts` (1 tique = 1 hora de jogo).
- Save em `localStorage`, versionado.
- Roteiro de abertura de 10 passos que libera as estações uma a uma.
- **Dia 90 é a virada de fase**: a mesa de crédito abre nesse dia e o mercado entre jogadores deve abrir junto.

## Regra de negócio da monetização

| Recurso | Até o dia 90 | Do dia 90 em diante |
|---|---|---|
| Pausar / 2x / 4x | livre para todos | **só assinante** |
| Mercado entre jogadores | não existe | **só assinante, e precisa de conta** |
| Save na nuvem | — | **só assinante** |
| Avisos de linha parada | livre | **livre** — não coloque atrás do paywall |

O último item é decisão de produto, não esquecimento: o aviso que evita a fábrica quebrar em silêncio é legibilidade básica. Vende-se conveniência e precisão, não a informação que impede o jogador de perder sem entender por quê.

## O que fazer — nesta ordem

### 1. Bolt Database

Aplique `supabase/schema.sql`, que já está no projeto. Ele traz `profiles`, `saves`, catálogo, `seasons`, `market_orders`, `market_trades`, `market_listings`, os NPCs e as funções `place_order`, `cancel_order`, `buy_listing`, `refresh_npc_quotes`, com RLS em todas as tabelas.

Dois pontos do schema que **não podem ser simplificados**:

- **O casamento de ordens fica em `place_order`, no banco**, com `for update skip locked`. Se subir para o cliente, dois jogadores compram o mesmo lote ao mesmo tempo.
- **A trava premium é conferida em `assert_can_trade`**, que lê o plano em `profiles` e o dia de jogo dentro de `saves`. Trava só na interface é sugestão.

Agende `refresh_npc_quotes` a cada ~6 segundos (pg_cron ou Edge Function agendada).

### 2. Autenticação

Substitua **apenas o corpo** de `LocalAccountStore` em `src/game/accountStore.ts` por Supabase Auth:

```
current()   -> supabase.auth.getUser() + SELECT plan FROM profiles
signIn()    -> supabase.auth.signInWithPassword
signUp()    -> supabase.auth.signUp (o trigger cria o perfil)
signOut()   -> supabase.auth.signOut
subscribe() -> supabase.auth.onAuthStateChange + realtime em profiles
```

A interface `AccountStore` e o hook `useAccount` **não mudam**, e nenhum componente do jogo importa Supabase direto. `AccountProvider` (`src/game/account.tsx`) já aceita o store por injeção — passe o novo em `src/App.tsx`.

Crie as telas de entrar / criar conta. O jogo funciona sem login: quem não entra joga offline com save local.

### 3. Save na nuvem

Escreva um `SupabaseSaveStore` que implemente `SaveStore` (`src/game/saveStore.ts`) e injete com `setSaveStore`.

**Cuidado com a frequência:** `saveGame` é chamado a cada virada de dia; com o relógio a 4x isso é uma escrita a cada ~8 segundos por jogador. Faça debounce ou grave a cada N dias antes de apontar para o banco.

Mantenha o boot síncrono a partir do `localStorage` (`src/game/persistence.ts`) e hidrate da nuvem depois, quando a sessão resolver, comparando `saved_at` e despachando `LOAD_STATE` se o save remoto for mais novo. Pergunte ao jogador antes de sobrescrever um progresso local mais recente.

### 4. Assinatura

Tela de planos, checkout e escrita de `plan` / `plan_until` em `profiles`. O gateway fica a seu critério; o que o jogo precisa é que `is_subscriber()` responda a verdade.

As travas da interface já estão prontas e vão obedecer sozinhas: `src/game/entitlements.ts` decide tudo, e o cabeçalho em `src/components/Shell.tsx` já desabilita pausa e velocidade com cadeado e tooltip quando `podeControlarTempo` é falso.

Falta você criar: a tela de planos e um cartão de upsell que apareça ao chegar no dia 90.

### 5. Mercado entre jogadores

Existe uma implementação anterior em `src/game/market/` que está **órfã** — fora do `tsconfig` e não roteada. Aproveite dela:

- **`src/shared/orderBook.js`** — motor de casamento, útil como referência da regra; a versão que vale agora é a SQL.
- **`src/game/market/types.ts`** e **`protocol.ts`** — formatos de ordem, execução, anúncio e cotação. Reaproveite os tipos.
- **`src/components/stations/MarketStation.tsx`** — interface completa do livro, boleta, classificados e venda automática. **Reescreva contra o estado atual**: ela referencia campos de `GameState` que não existem mais (`state.market`, `state.escrow`, `state.multiplayer`, `state.autoSell`).

**Descarte `server/`** por inteiro. É um servidor WebSocket com `ws` que não roda no Bolt; o papel dele passa a ser das funções do banco e do Realtime.

Modelo de custódia que precisa ser mantido, porque é o que impede vender duas vezes o mesmo lote:

- **Venda reserva mercadoria de verdade** — as peças saem do estoque quando a ordem é postada.
- **Compra reserva caixa como compromisso** — o dinheiro só sai na execução; até lá fica indisponível.
- **Execuções são idempotentes por id** — reenvio na reconexão não credita duas vezes.

Use Realtime em `market_trades` e nas ordens do próprio jogador.

### 6. Catálogo no banco

Hoje o catálogo é código: `src/game/content.ts` (14 materiais, 4 equipamentos, 6 cargos) e `src/game/blueprints.ts` (12 projetos de produto em 5 famílias). Migre para `catalog_items`, `catalog_equipment` e `catalog_products`, gerando o seed a partir desses arquivos, e faça o cliente carregar do banco com o conteúdo atual como fallback offline.

Isso é o que permite lançar material, máquina e produto novos sem publicar versão do app — e é pré-requisito para o mercado, porque cliente e servidor precisam cotar o mesmo preço de referência.

## Como saber que deu certo

1. `npm run typecheck`, `npm run lint` e `npm run build` continuam limpos.
2. Sem login, o jogo abre e joga offline como hoje.
3. Com login gratuito no dia 91, pausa e velocidade aparecem com cadeado.
4. Com assinatura no dia 91, o controle de tempo volta e a estação Mercado abre.
5. Dois navegadores com contas diferentes: uma ordem de venda de um casa com a compra do outro, e os dois veem a execução sem recarregar.
6. `place_order` chamada direto pela API REST por um usuário gratuito é **recusada pelo banco**.

O item 6 é o que separa paywall de enfeite. Teste ele.

## Convenções do projeto

- Interface e comentários em **português do Brasil**, sem jargão não traduzido (o código diz "o que entra em cada peça", não "BOM").
- Comentários explicam **por quê**, não o quê.
- Tailwind, tema escuro, sem biblioteca de componentes.
- Nada de `any`; `strict` ligado e `noUnusedLocals` ativo.
