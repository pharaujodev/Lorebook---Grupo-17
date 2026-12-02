package com.lorebook.api.ai.application;

import com.lorebook.api.ai.application.PaymentGateway.PaymentInstructions;
import com.lorebook.api.ai.domain.AiProblem;
import com.lorebook.api.ai.domain.AiProblem.Code;
import com.lorebook.api.ai.domain.CreditPurchase.Input;
import com.lorebook.api.ai.domain.CreditPurchase.Order;
import com.lorebook.api.ai.domain.CreditPurchase.Package;
import com.lorebook.api.ai.domain.CreditPurchase.PurchaseDay;
import com.lorebook.api.ai.domain.CreditPurchase.Status;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CreditStore {
    private final CreditOrderRepository orders;
    private final CreditRepository credits;
    private final PaymentGateway gateway;
    private final Clock clock;
    private final String mode;

    public CreditStore(CreditOrderRepository orders, CreditRepository credits, PaymentGateway gateway, Clock clock,
                       @Value("${lorebook.payments.mode:simulated}") String mode) {
        this.orders = orders;
        this.credits = credits;
        this.gateway = gateway;
        this.clock = clock;
        this.mode = mode;
    }

    public Catalog catalog() {
        return new Catalog(mode, orders.packages(true));
    }

    public List<Package> allPackages() {
        return orders.packages(false);
    }

    public Package changePackage(String code, boolean active) {
        return orders.setPackageActive(code, active)
                .orElseThrow(() -> new AiProblem(Code.MISSING, "Pacote indisponível."));
    }

    @Transactional
    public View submit(UUID user, Input input) {
        boolean decline = input.declineIn(mode);
        UUID id = input.orderId();
        if (!credits.lockAccount(user) || !credits.accountActive(user)) {
            throw new AiProblem(Code.MISSING, "Conta indisponível.");
        }
        var existing = orders.find(id);
        if (existing.isPresent()) return project(existing.get().ownedBy(user));
        if (!mode.equals(gateway.mode())) throw new AiProblem(Code.PAUSED, "A loja está indisponível.");
        Package pack = orders.findPackage(input.packageCode()).orElseThrow(() -> new AiProblem(Code.MISSING, "Pacote indisponível."));
        Instant now = clock.instant();
        Order order = Order.create(id, user, pack, gateway.method(), decline,
                now, orders.paidDuring(user, PurchaseDay.forInstant(now)));
        if (orders.insert(order)) orders.attachCharge(id, gateway.createCharge(order));
        return view(user, id);
    }

    public View view(UUID user, UUID id) {
        return project(orders.find(id).orElseThrow(() -> new AiProblem(Code.MISSING, "Pedido indisponível.")).ownedBy(user));
    }

    private View project(Order order) {
        PaymentInstructions payment = order.status() == Status.PENDING && order.paymentMethod().equals(gateway.method())
                ? gateway.instructions(order) : null;
        return new View(order.id(), order.packageCode(), order.packageName(), order.credits(), order.priceCents(),
                order.status(), order.paymentMethod(), order.createdAt(), order.paidAt(), order.expiresAt(),
                credits.balance(order.userId()), payment);
    }

    public record Catalog(String paymentMode, List<Package> packages) {}

    public record View(UUID id, String packageCode, String packageName, int credits, int priceCents, Status status,
                       String paymentMethod, Instant createdAt, Instant paidAt, Instant expiresAt, long balance,
                       PaymentInstructions payment) {}
}
