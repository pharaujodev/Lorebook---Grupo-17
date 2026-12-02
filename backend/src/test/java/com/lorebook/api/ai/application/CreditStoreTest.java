package com.lorebook.api.ai.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.lorebook.api.ai.domain.CreditPurchase.Input;
import com.lorebook.api.ai.domain.CreditPurchase.Order;
import com.lorebook.api.ai.domain.CreditPurchase.Package;
import java.lang.reflect.Proxy;
import java.time.Clock;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CreditStoreTest {
    @Test
    void repeteMesmoOrderIdSemCriarCobrancaNemConsultarPrecoAtual() {
        UUID author = UUID.randomUUID();
        UUID id = UUID.randomUUID();
        Clock clock = Clock.systemUTC();
        var pack = new Package(UUID.randomUUID(), "credits-50", "50 créditos", 50, 490, true, false);
        var original = Order.create(id, author, pack, "PIX_SIMULATED", false, clock.instant(), 0);
        var orders = respostas(CreditOrderRepository.class, Map.of("find", Optional.of(original)));
        var credits = respostas(CreditRepository.class, Map.of("lockAccount", true, "accountActive", true, "balance", 20L));
        var gateway = respostas(PaymentGateway.class, Map.of("method", "EXISTING_PAYMENT_METHOD"));
        var store = new CreditStore(orders, credits, gateway, clock, "simulated");

        var returned = store.submit(author, new Input(id, "credits-150", true));

        assertThat(returned.id()).isEqualTo(id);
        assertThat(returned.packageCode()).isEqualTo("credits-50");
        assertThat(returned.priceCents()).isEqualTo(490);
    }

    private static <T> T respostas(Class<T> type, Map<String, ?> calls) {
        return type.cast(Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type}, (proxy, method, args) -> {
            if (!calls.containsKey(method.getName())) {
                throw new AssertionError("Chamada inesperada: " + method.getName());
            }
            return calls.get(method.getName());
        }));
    }
}
