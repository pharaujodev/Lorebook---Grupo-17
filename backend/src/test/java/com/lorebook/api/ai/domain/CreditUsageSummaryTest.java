package com.lorebook.api.ai.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.lorebook.api.ai.domain.CreditUsageSummary.DailyUsage;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class CreditUsageSummaryTest {
    // 2026-12-02 01:30 UTC ainda é 1º de dezembro em São Paulo.
    private static final Instant NOW = Instant.parse("2026-12-02T01:30:00Z");

    @Test
    void periodoTemSeteDiasNoHorarioDeSaoPaulo() {
        assertThat(CreditUsageSummary.today(NOW)).isEqualTo(LocalDate.of(2026, 12, 1));
        assertThat(CreditUsageSummary.periodStart(NOW)).isEqualTo(Instant.parse("2026-11-25T03:00:00Z"));
    }

    @Test
    void diasSemUsoAparecemComZeroEmOrdem() {
        CreditUsageSummary summary = CreditUsageSummary.of(NOW, List.of(
                new DailyUsage(LocalDate.of(2026, 12, 1), 2, 3),
                new DailyUsage(LocalDate.of(2026, 11, 27), 1, 0)), 150);
        assertThat(summary.days().size()).isEqualTo(7);
        assertThat(summary.days().get(0).date()).isEqualTo(LocalDate.of(2026, 11, 25));
        assertThat(summary.days().get(6).date()).isEqualTo(LocalDate.of(2026, 12, 1));
        assertThat(summary.days().get(2).chat()).isEqualTo(1);
        assertThat(summary.days().get(3).chat()).isEqualTo(0);
        assertThat(summary.days().get(6).editor()).isEqualTo(3);
    }

    @Test
    void totaisSomamChatEditorEGuardamAsCompras() {
        CreditUsageSummary summary = CreditUsageSummary.of(NOW, List.of(
                new DailyUsage(LocalDate.of(2026, 12, 1), 2, 3),
                new DailyUsage(LocalDate.of(2026, 11, 27), 1, 0)), 150);
        assertThat(summary.chatCredits()).isEqualTo(3);
        assertThat(summary.editorCredits()).isEqualTo(3);
        assertThat(summary.purchasedCredits()).isEqualTo(150);
    }

    @Test
    void linhasForaDoPeriodoSaoIgnoradas() {
        CreditUsageSummary summary = CreditUsageSummary.of(NOW,
                List.of(new DailyUsage(LocalDate.of(2026, 11, 1), 9, 9)), 0);
        assertThat(summary.chatCredits()).isEqualTo(0);
        assertThat(summary.editorCredits()).isEqualTo(0);
    }
}
