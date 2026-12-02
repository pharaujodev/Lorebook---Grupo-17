package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.CreditUsageSummary;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Monta o resumo de consumo dos últimos dias exibido no extrato. */
@Service
public class CreditUsageReport {
    private final CreditUsageRepository usage;
    private final Clock clock;

    public CreditUsageReport(CreditUsageRepository usage, Clock clock) {
        this.usage = usage;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public CreditUsageSummary lastDays(UUID user) {
        Instant now = clock.instant();
        Instant from = CreditUsageSummary.periodStart(now);
        return CreditUsageSummary.of(now, usage.dailyUsage(user, from), usage.purchasedSince(user, from));
    }
}
