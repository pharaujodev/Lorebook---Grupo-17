package com.lorebook.api.ai.domain;

import com.lorebook.api.ai.domain.AiProblem.Code;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class Credits {
    private Credits() {}

    public record Receipt(UUID id, UUID userId, UUID projectId, Status status) {}

    public enum Status { RESERVED, CHARGED, REFUNDED }

    public record Usage(UUID id, String kind, int credits, Instant createdAt, String reason, UUID grantedBy,
                        String model, Integer inputTokens, Integer outputTokens, String failure, String action, String source) {}

    public record Wallet(long balance, List<Usage> entries) {}

    public record AuthorEntry(UUID id, String kind, int credits, Instant createdAt, String reason, String action, String source) {}

    public record AuthorWallet(long balance, List<AuthorEntry> entries) {}

    public record Grant(UUID id, int credits, String reason) {
        public Grant {
            reason = reason == null ? "" : reason.strip();
            if (id == null || credits < 1 || credits > 1000 || reason.isEmpty()
                    || reason.length() > 240 || reason.indexOf(0) >= 0) {
                throw new AiProblem(Code.INVALID, "Informe de 1 a 1.000 créditos e uma justificativa.");
            }
        }
    }

}
