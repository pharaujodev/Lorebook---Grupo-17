package com.lorebook.api.ai.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.lorebook.api.ai.domain.CreditPurchase.Input;
import com.lorebook.api.ai.domain.CreditPurchase.Order;
import com.lorebook.api.ai.domain.CreditPurchase.Package;
import com.lorebook.api.ai.domain.CreditPurchase.PurchaseDay;
import com.lorebook.api.ai.domain.CreditPurchase.Status;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CreditPurchaseTest {
    private static final Instant NOW = Instant.parse("2026-11-30T12:00:00Z");
    private final UUID user = UUID.randomUUID();
    private final UUID orderId = UUID.randomUUID();
    private final Package pack = new Package(UUID.randomUUID(), "credits-50", "50 créditos", 50, 490, true, false);

    @Test
    void concedeBonusDeBoasVindasUmaVezNaCriacaoDaConta() {
        assertThat(WelcomeBonus.forAccountCreation(true)).isEqualTo(20);
        assertThat(WelcomeBonus.forAccountCreation(false)).isZero();
    }

    @Test
    void retomaOPedidoSalvoPeloMesmoOrderIdParaSeuDono() {
        Order order = pending();
        assertThat(order.id()).isEqualTo(orderId);
        assertThat(order.ownedBy(user)).isSameAs(order);
        assertThatThrownBy(() -> order.ownedBy(UUID.randomUUID())).isInstanceOf(AiProblem.class);
    }

    @Test
    void congelaPrecoEQuantidadeDoPacoteNaCriacaoDoPedido() {
        Order order = pending();
        Package updated = new Package(pack.id(), pack.code(), pack.name(), 60, 590, true, false);
        Order next = Order.create(UUID.randomUUID(), user, updated, "PIX_SIMULATED", false, NOW, 0);
        assertThat(order.priceCents()).isEqualTo(490);
        assertThat(order.credits()).isEqualTo(50);
        assertThat(next.priceCents()).isEqualTo(590);
        assertThat(next.credits()).isEqualTo(60);
    }

    @Test
    void confirmaPagamentoSomenteQuandoOValorRecebidoConfere() {
        Order order = pending();
        assertThat(order.status()).isEqualTo(Status.PENDING);
        assertThat(order.afterConfirmation(NOW, 491, true, 0)).isEqualTo(Status.PENDING);
        assertThat(order.afterConfirmation(NOW, 490, true, 0)).isEqualTo(Status.PAID);
    }

    @Test
    void mantemPedidoPagoAoReceberConfirmacaoRepetida() {
        Order order = pending();
        Order paid = new Order(order.id(), order.userId(), order.packageId(), order.packageCode(), order.packageName(),
                order.credits(), order.priceCents(), Status.PAID, order.paymentMethod(), false,
                "confirmed", order.createdAt(), NOW, order.expiresAt());
        assertThat(paid.afterConfirmation(NOW.plusSeconds(60), 490, false, 5)).isEqualTo(Status.PAID);
    }

    @Test
    void recusaOuExpiraOPedidoSemAutorizarOCredito() {
        Order order = pending();
        assertThat(order.afterConfirmation(NOW, 490, false, 0)).isEqualTo(Status.DECLINED);
        assertThat(order.afterConfirmation(NOW.plusSeconds(900), 490, true, 0)).isEqualTo(Status.EXPIRED);
    }

    @Test
    void protegeOLimiteDeCincoComprasPagasNoDiaDeSaoPaulo() {
        assertThatThrownBy(() -> Order.create(orderId, user, pack, "PIX_SIMULATED", false, NOW, 5))
                .isInstanceOf(AiProblem.class).hasMessageContaining("cinco compras");
        assertThat(pending().afterConfirmation(NOW, 490, true, 4)).isEqualTo(Status.PAID);
        assertThat(pending().afterConfirmation(NOW, 490, true, 5)).isEqualTo(Status.DECLINED);
        assertThat(PurchaseDay.forInstant(Instant.parse("2026-11-30T02:59:59Z")).end())
                .isEqualTo(Instant.parse("2026-11-30T03:00:00Z"));
    }

    @Test
    void impedeACompraDeUmPacoteInativo() {
        Package inactive = new Package(pack.id(), pack.code(), pack.name(), 50, 490, false, false);
        assertThatThrownBy(() -> Order.create(orderId, user, inactive, "PIX_SIMULATED", false, NOW, 0))
                .isInstanceOf(AiProblem.class).hasMessageContaining("inativo");
    }

    @Test
    void aceitaAOpcaoDeRecusaSomenteEmModoSimulado() {
        assertThat(new Input(orderId, pack.code(), true).declineIn("simulated")).isTrue();
        assertThat(new Input(orderId, pack.code(), null).declineIn("disabled")).isFalse();
        assertThatThrownBy(() -> new Input(orderId, pack.code(), false).declineIn("disabled"))
                .isInstanceOf(AiProblem.class).hasMessageContaining("pagamentos simulados");
    }

    private Order pending() {
        return Order.create(orderId, user, pack, "PIX_SIMULATED", false, NOW, 0);
    }
}
