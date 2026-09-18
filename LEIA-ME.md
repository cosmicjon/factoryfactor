# FactoryFactor — projeto com menu inicial

O jogo agora abre com um menu clássico: **Tutorial, Novo Jogo, Continue, Configuração e Sair**. Os gráficos na fábrica, as quantidades por área e os demais ajustes anteriores permanecem disponíveis.

## Menu e partidas

- **Tutorial:** começa o roteiro original de dez passos. Pode ser pulado durante a partida, preservando as compras, contratações e outras decisões já feitas. O salvamento começa quando o roteiro é concluído ou pulado.
- **Novo Jogo:** começa sem tutorial, com os mesmos recursos iniciais e o relógio pausado. Libera os setores do roteiro; recursos dependentes de progresso posterior continuam seguindo as regras originais.
- **Continue:** retoma a partida em andamento ou o último salvamento deste navegador. Fica desativado quando não há partida disponível.
- **Configuração:** salva a preferência de rótulos, câmera ao entrar na fábrica e velocidade inicial de novas partidas. Uma partida retomada mantém sua velocidade anterior.
- **Sair:** mantém a simulação parada e mostra uma tela de encerramento. O navegador permite fechar a aba manualmente; o botão não promete fechar a janela por código.

Durante o jogo, use **Menu** no cabeçalho. **Esc** fecha primeiro o painel aberto; na cena, abre o menu. O menu suspende o relógio e preserva o estado anterior de pausa/velocidade. **Reiniciar jogo** continua em Visão Geral e pede confirmação antes de começar novamente sem tutorial.

O salvamento ocorre a cada virada de dia, ao abrir o menu e nos eventos de ocultação/saída da aba. A fila da doca 3 é guardada junto ao estado correspondente, sem contabilizar vendas novamente. O tutorial incompleto pode ser retomado enquanto a aba estiver aberta, mas não é gravado até ser concluído ou pulado. Falhas ao salvar são informadas no menu; mantenha a aba aberta e tente novamente nesse caso.

## Executar

Com Node.js e npm instalados, abra esta pasta no terminal:

```sh
npm ci
npm run dev
```

Abra o endereço informado pelo Vite. Para gerar a publicação, execute `npm run build`; a saída fica em `dist/`. `npm run preview` serve essa saída localmente.

## Continuar no Bolt

Importe o código-fonte preservando `src/`, `package.json` e `package-lock.json`. Mantenha a engine e os requisitos atuais: pausa, 1×, 2× e 4× disponíveis em todos os dias, três docas distintas, equipe oculta fora do turno e Reiniciar jogo em Visão Geral.

`BOLT_PROMPT.md` foi herdado do anexo original e contém regras antigas, inclusive bloqueios de velocidade após o dia 90 e declarações de verificações sem erros. Essas partes não descrevem a versão atual. O relato atualizado está em `VISUAL_IMPLEMENTATION.md`.

O aplicativo usa a partida local. Autenticação, salvamento na nuvem, mercado multijogador e pagamentos ainda exigem conclusão e configuração. Credenciais locais e dependências instaladas não fazem parte do ZIP. O arquivo também não contém partidas gravadas no navegador ou dados de serviços externos.

## Verificações

Os testes de estado, salvamento e ciclo de vida do menu passaram, incluindo componentes React montados com relógio controlado. A alteração necessária em `src/game/GameContext.tsx` permite receber a partida escolhida e suspender o intervalo no menu. Os outros 38 arquivos em `src/game` e `src/shared` permanecem iguais aos da versão 5; as regras de economia e produção não foram alteradas.

Para repetir os testes do menu, instale o renderizador de testes opcional sem mudar as dependências de produção:

```sh
npm install --no-save --package-lock=false react-test-renderer@18.3.1
node tests/run-menu-tests.mjs
```

A compilação Vite passou. A verificação TypeScript apresenta os mesmos 15 erros preexistentes de autenticação e mercado, sem erros novos. Não foi feita inspeção gráfica no navegador nesta atualização.
