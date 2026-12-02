package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.CreditUsageRepository;
import com.lorebook.api.ai.domain.CreditUsageSummary.DailyUsage;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class PostgresCreditUsageRepository implements CreditUsageRepository {
    private final JdbcClient jdbc;

    PostgresCreditUsageRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Só pedidos cobrados contam; reservas em andamento e estornos ficam de fora. Ação nula = chat. */
    @Override
    public List<DailyUsage> dailyUsage(UUID user, Instant from) {
        return jdbc.sql("""
                SELECT (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS day,
                       COALESCE(sum(credits) FILTER (WHERE action IS NULL), 0) AS chat,
                       COALESCE(sum(credits) FILTER (WHERE action IS NOT NULL), 0) AS editor
                FROM lorebook.ai_chat_requests
                WHERE user_id = :user AND status = 'CHARGED' AND created_at >= :from
                GROUP BY day
                """).param("user", user).param("from", OffsetDateTime.ofInstant(from, ZoneOffset.UTC))
                .query((row, index) -> new DailyUsage(row.getObject("day", LocalDate.class),
                        row.getInt("chat"), row.getInt("editor")))
                .list();
    }

    @Override
    public int purchasedSince(UUID user, Instant from) {
        return jdbc.sql("""
                SELECT COALESCE(sum(credits), 0) FROM lorebook.ai_credit_grants
                WHERE user_id = :user AND source = 'PURCHASE' AND created_at >= :from
                """).param("user", user).param("from", OffsetDateTime.ofInstant(from, ZoneOffset.UTC))
                .query(Integer.class).single();
    }
}
