package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.CreditPurchase.Order;

public interface PaymentGateway {
    String mode();
    String method();

    // A implementação futura usa order.id() como chave de idempotência no provedor.
    String createCharge(Order order);
    PaymentInstructions instructions(Order order);

    record PaymentInstructions(String method, String qrExample) {}
    record Confirmation(String providerReference, int amountCents, boolean approved) {}
}
