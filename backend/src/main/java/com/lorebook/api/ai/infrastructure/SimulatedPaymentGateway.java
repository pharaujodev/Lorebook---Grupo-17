package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.PaymentGateway;
import com.lorebook.api.ai.domain.CreditPurchase.Order;
import org.springframework.stereotype.Component;

@Component
class SimulatedPaymentGateway implements PaymentGateway {
    @Override
    public String mode() {
        return "simulated";
    }

    @Override
    public String method() {
        return "PIX_SIMULATED";
    }

    @Override
    public String createCharge(Order order) {
        return "simulated:" + order.id();
    }

    @Override
    public PaymentInstructions instructions(Order order) {
        return new PaymentInstructions(method(), "EXEMPLO-" + order.id());
    }

    Confirmation resultFor(Order order) {
        return new Confirmation(order.providerReference(), order.priceCents(), !order.simulateDecline());
    }
}
