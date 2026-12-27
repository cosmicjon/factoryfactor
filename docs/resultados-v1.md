# Resultados do FactoryFactor

O JSON usa o esquema `factoryfactor.results.v1` e as regras `factoryfactor.standard.v1`. Os identificadores de conquistas estão no catálogo de `src/game/achievements.ts`. Ao mudar critérios de comparação, publique uma nova versão de regras. Mude a versão do esquema se alterar a interpretação dos campos.

- `runId` identifica uma partida. Uma nova exportação da mesma partida é uma atualização. Evite somar resultados duplicados.
- `playerId` identifica um perfil local do navegador. O valor `anonymous` indica que a identificação estava indisponível. Esse campo não autentica uma conta.
- `origin` distingue uma partida nova padrão (standard), uma recuperada (legacy) e uma originada do tutorial (tutorial).
- `status` diferencia partida ativa (active), substituída (retired) e falência (bankrupt).
- `daily` guarda fechamentos em ordem cronológica. `closedAtHour` corresponde à meia-noite seguinte à data exibida no calendário comercial de 360 dias. `sold` inclui despachos contabilizados pelo jogo. `contracts` é acumulado. `netCents` é a receita menos as despesas registradas no período. Os campos terminados em Cents representam centavos de real. Dados antigos indisponíveis ficam nulos.
- `totals` soma os dias disponíveis. `current` registra o estado no momento da exportação e separa o dia ainda aberto em `openDay`.
- `awards` guarda o primeiro desbloqueio de cada objetivo. Hora e data nulas indicam reconhecimento retroativo sem data comprovada.
- `checkpoints` contém os cortes de 30, 60, 90, 180 e 360 dias de partidas padrão. Compare apenas cortes de mesma duração e regras. As métricas de produção, saídas e resultado são acumuladas até o corte.
- O CSV diário usa UTF-8, separador de campos ponto e vírgula, decimal com vírgula e campos financeiros em centavos. Desbloqueios sem data conhecida e o dia em curso ficam apenas no JSON.

## Uso competitivo futuro

Os relatórios locais têm `rated=false` e `verification=local-unverified`. Arquivos podem ser editados. Para um ranking oficial, associe cada partida a uma conta e valide o histórico em servidor com regras e condições iniciais registradas. Não promova um arquivo enviado pelo jogador a resultado oficial com base nas flags do próprio arquivo.
