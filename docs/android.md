# FactoryFactor para Android

A base é deploy/bolt-v51 em 86b1d18. O modo livre roda a engine no WebView com os recursos do Vite incorporados. O APK de teste usa com.cosmicjon.factoryfactor.preview e chave de desenvolvimento. Uma reinstalação com outra chave pode exigir remover o anterior e perder o save. O app de produção tem outro identificador. Não há transferência automática entre navegador, teste e produção.

## Compilar

Use Node 22 ou 24, JDK 21, Android SDK 35, build-tools 35.0.0 e ANDROID_HOME. No Linux, execute os comandos na raiz após configurar as variáveis públicas de .env.example em .env.local. A primeira compilação baixa dependências.

```sh
npm ci
npm run typecheck
npm test
npm run android:preview
```

O último comando monta dist com o site, android/latest.json e APK. O menu web consulta o manifesto no mesmo domínio HTTPS. O link aparece quando o manifesto é válido. Para avisos dentro do app defina VITE_FF_ANDROID_MANIFEST antes do build com a URL HTTPS completa e permita a origem https://localhost no CORS do manifesto. O botão abre o arquivo para instalação manual. Evite compartilhar o manifesto de teste com produção.

Para produção, configure no ambiente seguro FF_KEYSTORE (caminho absoluto), FF_STORE_PASSWORD, FF_KEY_ALIAS, FF_KEY_PASSWORD, FF_CERT_SHA256 (hexadecimal minúsculo sem separadores) e FF_RELEASE_NOTES. Mantenha cópia segura da chave fora do Git. Atualize versionCode, versionName em android/app/build.gradle e build em AndroidMenu.tsx a cada versão. Execute npm run android:release. O empacotamento confere a assinatura e o certificado esperado. Publique dist somente após homologação. Não rode vite build novamente sobre o resultado, pois ele limpa dist. Use application/vnd.android.package-archive para APK.

## Ranking de 90 dias

Aplique as migrações 20261227160000_ff_v51.sql e 20261229000100_ff_runs.sql em ordem no Supabase de destino. Revise o histórico existente antes de aplicar. A primeira versão do SQL foi ajustada para usar aspas na coluna position. Em projeto já migrado, verifique a função ff_board_v51 sem repetir migrações aplicadas. Gere o código da Edge Function com npm run rank:build e use supabase functions deploy ff-rank no projeto vinculado. As credenciais administrativas ficam exclusivamente no ambiente da função.

O servidor confere a sessão e a compra Silver ou Gold. Cada partida recebe uma semente e um identificador. O cliente envia o histórico no máximo até 20 mil ações e 1,5 milhão de caracteres. A função valida até 48 ações novas por chamada, verifica o resumo SHA-256 do prefixo, executa as regras e grava com controle de concorrência. A sincronização ocorre a cada 24 ações, no retorno à rede, periodicamente e pelo menu. Aguarde a confirmação antes de substituir uma partida. O servidor calcula o placar, sem aceitar saves ou pontuações externas. A repetição de ações válidas não distingue automação de jogo humano. Validar limites de CPU com fábricas grandes, configurar cotas e retenção antes de abrir o ranking. Mudanças incompatíveis exigem nova versão do protocolo e tratamento das partidas antigas.

## Homologação

1. Instalar em aparelho com WebView atualizado e WebGL 2. Iniciar em modo avião e verificar câmera, toque, modelos, produção e som.
2. Salvar, aguardar a gravação e fechar o aplicativo. Conferir retomada, rotação e recuperação da cópia anterior após falha controlada. A gravação nativa é assíncrona. Uma interrupção abrupta pode perder as últimas ações.
3. Em homologação, conferir bloqueio de conta sem licença, início com Silver e Gold, desconexão, troca de conta, reenvio e fechamento no dia 90.
4. Conferir instalação sobre a versão anterior assinada com a mesma chave e persistência do save.
