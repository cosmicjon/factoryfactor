# FactoryFactor • produção Bolt

A versão web inclui Engenharia, CEP e as cinco correções da v23. Use a branch deploy/bolt-v51 e mantenha o banco gerenciado pelo Bolt do projeto FactoryFactor Deployment (sttbltwdggvsfennzsxk). Preserve os dados e o arquivo .env local. Não importe o banco do ZIP antigo.

## Publicação do servidor

1. Confira a conexão com sttbltwdggvsfennzsxk e o histórico das migrações. Aplique somente as pendentes nesta ordem, sem reinstalar o esquema inicial. Use 20261227160000_ff_v51.sql, 20261229000100_ff_runs.sql e 20261230000100_ff_checkout.sql.
2. Execute npm run rank:build. Implante ff-rank e ff-license-checkout com JWT e ff-license-webhook com verificação da assinatura Stripe no corpo bruto em vez de JWT. Preserve as demais funções. Use supabase/config.toml.
3. Cadastre no Stripe os eventos checkout.session.completed, charge.refunded e charge.dispute.created para https://sttbltwdggvsfennzsxk.supabase.co/functions/v1/ff-license-webhook. Use Secrets no Bolt para FF_STRIPE_KEY e FF_STRIPE_SIGNING_SECRET do mesmo ambiente. Mantenha FF_ENABLE_SALES=disabled até a validação. Não coloque segredos em arquivos ou variáveis VITE.
4. Para homologar em ambiente isolado, use FF_ENABLE_SALES=test com chave e assinatura de teste. Invoque o checkout autenticado com tier Bronze, Silver ou Gold. O site público oculta pagamentos em modo teste. Eventos de teste não concedem licenças de produção. Valide assinatura, confirmação, reenvio e revogação. Confira que Grátis e Bronze recebem 403 no ranking e que Silver e Gold iniciam e sincronizam partidas sem aceitar pontuação enviada pelo cliente.
5. Após validar, use FF_ENABLE_SALES=live com os dois segredos de produção. A compra é única por conta. Uma tentativa pendente reserva o plano por até 36 minutos. Reembolso ou disputa revoga o acesso. Em caso de falha, desative novas vendas e mantenha o webhook de estornos.
6. No domínio factoryfactor-deploy-cv3i.bolt.host a interface consulta a disponibilidade no servidor. Configure a URL e chave pública do banco no projeto Bolt. Outros domínios precisam das flags VITE_FF_RANK e VITE_FF_CHECKOUT em enabled e de autorização de origem para o checkout. Execute npm run typecheck, npm test e npm run build. Publique dist. Confira os logs de tempo de execução e os limites do plano durante uma partida completa antes de anunciar a abertura do ranking.
