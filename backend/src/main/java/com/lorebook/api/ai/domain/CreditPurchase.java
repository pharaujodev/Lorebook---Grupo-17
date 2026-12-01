package com.lorebook.api.ai.domain;

import com.lorebook.api.ai.domain.AiProblem.Code;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;

public final class CreditPurchase {
    private static final int DAILY_LIMIT = 5;
    private static final ZoneId PURCHASE_DAY_ZONE = ZoneId.of("America/Sao_Paulo");
    private static final Duration ORDER_LIFETIME = Duration.ofMinutes(15);

    private CreditPurchase() {}

    public enum Status { PENDING, PAID, DECLINED, EXPIRED }

    public record Package(UUID id, String code, String name, int credits, int priceCents,
                          boolean active, boolean featured) {}

    public record Input(UUID orderId, String packageCode, Boolean simulateDecline) {
        public Input {
            if (orderId == null || packageCode == null || packageCode.isBlank() || packageCode.length() > 40) {
                throw new AiProblem(Code.INVALID, "Informe o pedido e o pacote.");
            }
        }

        public boolean declineIn(String paymentMode) {
            if (simulateDecline != null && !paymentMode.equals("simulated")) {
                throw new AiProblem(Code.INVALID, "A opção de recusa está disponível em pagamentos simulados.");
            }
            return Boolean.TRUE.equals(simulateDecline);
        }
    }

    public record Order(UUID id, UUID userId, UUID packageId, String packageCode, String packageName,
                        int credits, int priceCents, Status status, String paymentMethod, boolean simulateDecline,
                        String providerReference, Instant createdAt, Instant paidAt, Instant expiresAt) {
        public static Order create(UUID id, UUID user, Package pack, String method, boolean decline,
                                   Instant now, long paidToday) {
            if (!pack.active()) throw new AiProblem(Code.INVALID, "Este pacote está inativo.");
            if (dailyLimitReached(paidToday)) {
                throw new AiProblem(Code.LIMIT, "Você atingiu o limite de cinco compras pagas hoje.");
            }
            return new Order(id, user, pack.id(), pack.code(), pack.name(), pack.credits(), pack.priceCents(),
                    Status.PENDING, method, decline, null, now, null, now.plus(ORDER_LIFETIME));
        }

        public Order ownedBy(UUID user) {
            if (!userId.equals(user)) throw new AiProblem(Code.MISSING, "Pedido indisponível.");
            return this;
        }

        public Status afterConfirmation(Instant now, int confirmedCents, boolean approved, long paidToday) {
            if (status != Status.PENDING) return status;
            if (!now.isBefore(expiresAt)) return Status.EXPIRED;
            if (confirmedCents != priceCents) return Status.PENDING;
            return approved && !dailyLimitReached(paidToday) ? Status.PAID : Status.DECLINED;
        }
    }

    public record PurchaseDay(Instant start, Instant end) {
        public static PurchaseDay forInstant(Instant now) {
            var day = now.atZone(PURCHASE_DAY_ZONE).toLocalDate();
            return new PurchaseDay(day.atStartOfDay(PURCHASE_DAY_ZONE).toInstant(),
                    day.plusDays(1).atStartOfDay(PURCHASE_DAY_ZONE).toInstant());
        }
    }

    private static boolean dailyLimitReached(long paidToday) {
        return paidToday >= DAILY_LIMIT;
    }
}
