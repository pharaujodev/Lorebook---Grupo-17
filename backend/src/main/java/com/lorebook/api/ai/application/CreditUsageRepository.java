package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.CreditUsageSummary.DailyUsage;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Consultas agregadas de consumo e compra de créditos. */
public interface CreditUsageRepository {
    /** Créditos efetivamente cobrados por dia (horário de São Paulo) desde o instante informado. */
    List<DailyUsage> dailyUsage(UUID user, Instant from);

    /** Créditos comprados na loja desde o instante informado. */
    int purchasedSince(UUID user, Instant from);
}
