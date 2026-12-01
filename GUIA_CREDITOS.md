# Créditos do LoreBook · V11

Prepare a conta online seguindo o [README do projeto](README.md#2-preparar-o-supabase-e-iniciar-a-api). O Flyway aplica `V11__credit_store.sql` ao iniciar a API. O saldo aparece na biblioteca, e a carteira dá acesso à loja e ao extrato.

O bônus de 20 créditos é lançado para contas novas e existentes. A loja inicia no modo `simulated`, definido em `lorebook.payments.mode`. O simulador confirma o pedido cerca de três segundos após o pagamento. Pedidos pendentes expiram em 15 minutos. O limite de cinco compras pagas por conta usa o dia civil de São Paulo.

## Arquivos principais

| Área | Arquivos |
| --- | --- |
| Migração e bônus | `V11__credit_store.sql`, `WelcomeBonus.java`, `PostgresOnlineAccountRepository.java` |
| Pacotes e pedidos | `CreditPurchase.java`, `CreditStore.java`, `CreditOrderRepository.java`, `PostgresCreditOrderRepository.java`, `CreditStoreController.java` |
| Simulação e confirmação | `PaymentGateway.java`, `SimulatedPaymentGateway.java`, `SimulatedPaymentScheduler.java`, `PaymentConfirmationService.java` |
| Carteira e extrato | `Credits.java`, `CreditWallets.java`, `PostgresCreditRepository.java`, `CreditHistory.tsx` |
| Loja, checkout e administração | `creditStore.ts`, `creditStoreApi.ts`, `useCreditStore.ts`, `useOrderStatus.ts`, `CreditStoreScreen.tsx`, `CreditCheckoutScreen.tsx`, `CreditPackageAdminCard.tsx` |
| Aviso compartilhado e volta à ação | `useInsufficientCredits.ts`, `CreditFlowHost.tsx`, `InsufficientCreditsDialog.tsx`, `useWorkChat.ts`, `useEditorAction.ts`, `EditorAiPanels.tsx`, `AiActionSheet.tsx`, `AiSuggestionPreview.tsx` |
| Testes | `CreditPurchaseTest.java`, `CreditStoreTest.java`, `ProjectsApiTest.java`, `credit-store.test.cjs`, `credit-store-showcase.test.cjs` |

## Teste manual

1. Entre com uma conta de teste. Abra **Conta → Carteira de créditos** e confira o lançamento **Boas-vindas** de 20 créditos. Entre de novo e confira que o lançamento aparece uma vez.
2. Use uma conta de teste com saldo zero e a Lore ativa. No chat, digite uma mensagem e pressione **Enviar**. No editor, selecione um trecho, abra **Ações de IA**, adicione uma instrução e tente **Reescrever trecho**. O aviso mostra o custo, o saldo e o menor pacote que cobre a diferença.
3. Escolha **Comprar créditos**. Confira o aviso de simulação e o QR ilustrativo. Marque **Simular pagamento recusado**, clique em **Pagar** e confira a recusa sem alteração de saldo.
4. Clique em **Tentar novamente** e, com a recusa desligada, clique em **Pagar**. Aguarde **Aprovado** e confira o novo saldo.
5. Clique em **Concluir e voltar**. No chat, a mensagem permanece no campo. No editor, a folha reabre e usa o mesmo trecho e a mesma instrução. Execute a ação e confira que o extrato registra o custo.
6. Abra o painel administrativo e desative um pacote. Confira se ele sai do catálogo da loja e reative-o no painel.

### Saldo zero em um banco de teste

Para preparar o cenário sem chamar um provedor de IA, execute o SQL abaixo **em um banco de teste**. Substitua os dois valores pelo UID da conta e pelo UUID da obra de teste dessa conta. A instrução registra um consumo fictício no extrato e é inócua se o saldo já estiver zerado.

```sql
WITH alvo (usuario, obra) AS (
    VALUES ('UID_DA_CONTA_DE_TESTE'::uuid, 'UUID_DA_OBRA_DE_TESTE'::uuid)
), saldo AS (
    SELECT a.usuario, a.obra,
           COALESCE((SELECT sum(credits) FROM lorebook.ai_credit_grants WHERE user_id = a.usuario), 0)
           - COALESCE((SELECT sum(credits) FROM lorebook.ai_chat_requests
                       WHERE user_id = a.usuario AND status IN ('RESERVED', 'CHARGED')), 0) AS total
    FROM alvo a
    JOIN lorebook.projects p ON p.id = a.obra AND p.owner_user_id = a.usuario
    JOIN lorebook.accounts u ON u.user_id = a.usuario
)
INSERT INTO lorebook.ai_chat_requests (id, user_id, project_id, status, model, credits, created_at, finished_at)
SELECT gen_random_uuid(), usuario, obra, 'CHARGED', 'teste-creditos', total::int,
       now() - INTERVAL '2 days', now() - INTERVAL '2 days'
FROM saldo WHERE total > 0;
```

## Testes automatizados

Rode `npm run typecheck` e `npm test` na raiz. Para a API, configure `LOREBOOK_TEST_DB_URL`, `LOREBOOK_TEST_DB_USER` e `LOREBOOK_TEST_DB_PASSWORD` para um banco de testes e rode `mvn test` na pasta `backend`.

O fluxo de compra e retorno foi validado no Expo Web com PostgreSQL local e provedor de IA simulado. O teste conferiu o caso de saldo insuficiente já conhecido e o erro `BALANCE` vindo do servidor quando o saldo mostrado estava desatualizado.
