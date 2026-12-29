# FactoryFactor · Android e servidor

Base de publicação web em deploy/bolt-v51. Manter o projeto Bolt existente e a persistência local de versão 6. Executar npm ci, npm run typecheck, npm test e npm run build. Publicar dist. No domínio factoryfactor-deploy-cv3i.bolt.host o menu oferece o APK de teste hospedado no Sites público. Um manifesto válido em /android/latest.json no Bolt substitui esse link. Não incorporar o APK dentro de outro APK.

## Homologação

Manter VITE_FF_CHECKOUT e VITE_FF_RANK em disabled na versão pública. A conta Supabase usa somente a URL e a chave pública do projeto de destino. Não confundir com a base antiga do ZIP. Não copiar chaves administrativas para VITE_.

Revisar o histórico do banco antes de aplicar as migrações ff_v51 e ff_runs. Executar npm run rank:build antes de implantar a função ff-rank. Implantar também ff-license-checkout e ff-license-webhook com a configuração em supabase/config.toml. Verificar o projeto vinculado antes de executar supabase functions deploy para cada nome. Configurar limites de requisição, monitorar tempo de processamento e verificar o isolamento entre contas. Habilitar VITE_FF_RANK=enabled somente depois de testar partidas Silver e Gold e o bloqueio de contas gratuitas.

## Pagamento único em reais

No ambiente de homologação usar apenas credenciais de teste de FF_STRIPE_KEY e FF_STRIPE_SIGNING_SECRET com FF_ENABLE_SALES=test. A chave secreta fica no servidor. Usar VITE_FF_CHECKOUT=enabled apenas no build de homologação. O checkout aceita as origens públicas exatas do Bolt e do Sites. O servidor define Bronze R$ 1,99, Silver R$ 3,99 e Gold R$ 5,99. O webhook verifica a assinatura e ignora a concessão de licenças reais para eventos de teste. A página de retorno não libera direitos.

Registrar checkout.session.completed, charge.refunded e charge.dispute.created no endpoint HTTPS /functions/v1/ff-license-webhook do projeto. Testar pagamento repetido, reembolso, disputa, revogação e retomada de sessão. Antes de vendas reais, definir política de upgrades e reembolsos, reconciliar sessões simultâneas e eventos fora de ordem. Manter FF_ENABLE_SALES desativado em produção até liberação expressa. Não desativar o processamento de estornos de vendas anteriores.
