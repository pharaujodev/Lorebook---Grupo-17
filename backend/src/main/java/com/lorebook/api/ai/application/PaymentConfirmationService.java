package com.lorebook.api.ai.application;

import com.lorebook.api.ai.application.PaymentGateway.Confirmation;
import com.lorebook.api.ai.domain.CreditPurchase.PurchaseDay;
import com.lorebook.api.ai.domain.CreditPurchase.Status;
import java.time.Clock;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PaymentConfirmationService {
    private final CreditOrderRepository orders;
    private final CreditRepository credits;
    private final Clock clock;

    public PaymentConfirmationService(CreditOrderRepository orders, CreditRepository credits, Clock clock) {
        this.orders = orders;
        this.credits = credits;
        this.clock = clock;
    }

    @Transactional
    public void confirm(Confirmation confirmation) {
        var existing = orders.findByProvider(confirmation.providerReference());
        if (existing.isEmpty() || !credits.lockAccount(existing.get().userId())) return;
        var order = orders.findByProvider(confirmation.providerReference()).orElseThrow();
        if (order.status() != Status.PENDING) return;
        Instant now = clock.instant();
        Status result = order.afterConfirmation(now, confirmation.amountCents(), confirmation.approved(),
                orders.paidDuring(order.userId(), PurchaseDay.forInstant(now)));
        if (result == Status.PENDING) return;
        if (orders.settle(order.id(), result, now) && result == Status.PAID) {
            orders.grantPurchase(order, now);
        }
    }
}
