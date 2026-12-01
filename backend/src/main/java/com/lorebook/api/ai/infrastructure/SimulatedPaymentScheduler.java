package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.CreditOrderRepository;
import com.lorebook.api.ai.application.PaymentConfirmationService;
import java.time.Clock;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class SimulatedPaymentScheduler {
    private static final Logger LOG = LoggerFactory.getLogger(SimulatedPaymentScheduler.class);
    private final CreditOrderRepository orders;
    private final PaymentConfirmationService confirmations;
    private final SimulatedPaymentGateway gateway;
    private final Clock clock;
    private final String mode;

    SimulatedPaymentScheduler(CreditOrderRepository orders, PaymentConfirmationService confirmations,
                              SimulatedPaymentGateway gateway, Clock clock,
                              @Value("${lorebook.payments.mode:simulated}") String mode) {
        this.orders = orders;
        this.confirmations = confirmations;
        this.gateway = gateway;
        this.clock = clock;
        this.mode = mode;
    }

    @Scheduled(fixedDelay = 500)
    void tick() {
        Instant now = clock.instant();
        orders.expireDue(now);
        if (!mode.equals(gateway.mode())) return;
        for (var order : orders.simulatedDue(gateway.method(), now.minusSeconds(3), now)) {
            try {
                confirmations.confirm(gateway.resultFor(order));
            } catch (RuntimeException failure) {
                LOG.error("Falha ao confirmar um pedido simulado.", failure);
            }
        }
    }
}
