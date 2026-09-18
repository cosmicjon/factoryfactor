# Contribuir com o FactoryFactor

## Fluxo de trabalho

1. Descreva a tarefa em uma issue, incluindo o resultado esperado.
2. Atualize sua cópia de `main` e crie uma branch `feat/nome`, `fix/nome` ou `docs/nome`.
3. Faça alterações com escopo definido. Preserve a engine quando a tarefa for exclusivamente visual.
4. Execute `node tests/run-core-tests.mjs` e `npm run build` antes de abrir o pull request. Para mudanças visuais, confira a cena no navegador e informe qual renderizador foi usado.
5. Abra o pull request para `main` explicando problema, mudança, validação e limitações. Peça revisão a outro integrante da equipe.
6. Integre após a revisão e os testes. A publicação do jogo é uma etapa separada.

## Cuidados com as regras do jogo

- Mantenha produção, dinheiro e quantidades conciliados com a engine. A cena não pode criar mercadorias ou registrar a mesma venda novamente.
- Preserve unidades inteiras, identificação de lotes, destinos das três docas e mercadorias aguardando expedição.
- Preserve o carregamento de partidas anteriores. Documente qualquer migração de estado e teste a retomada.
- Mudanças de preço, capacidade, progressão, jornadas e contratos devem explicar o efeito para o jogador.
- Interface e documentação para o jogador em português do Brasil.
- Use o gerenciador npm e mantenha `package-lock.json` consistente. Não inclua `node_modules/`, `dist/`, saves ou credenciais.

## Testes adicionais quando forem relevantes

Os testes de menu utilizam um renderizador React opcional:

```sh
npm install --no-save --package-lock=false react-test-renderer@18.3.1
node tests/run-menu-tests.mjs
```

Para alterações em autenticação, mercado ou tipos compartilhados, execute também `npm run typecheck`. Compare os diagnósticos com a pendência inicial de 15 erros; não apresente a verificação como aprovada enquanto houver erros. Registre a resolução dessa pendência em uma tarefa própria, sem ocultar arquivos do compilador apenas para obter aprovação.

## Acesso da equipe

O proprietário deve adicionar os integrantes escolhidos nas configurações de colaboradores do repositório. O fluxo de revisão descrito aqui é uma convenção de trabalho; este arquivo não configura proteção de branch ou permissões de acesso.
