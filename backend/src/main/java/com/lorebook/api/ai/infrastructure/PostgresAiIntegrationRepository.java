package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.AiIntegrationRepository;
import com.lorebook.api.ai.domain.AiIntegration.Settings;
import java.sql.Types;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class PostgresAiIntegrationRepository implements AiIntegrationRepository {
    private final JdbcClient jdbc;

    public PostgresAiIntegrationRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Settings read(boolean lock) {
        return jdbc.sql("""
                SELECT enabled, endpoint, encrypted_api_key, model, request_limit
                FROM lorebook.ai_chat_settings WHERE singleton
                """ + (lock ? " FOR UPDATE" : ""))
                .query((row, index) -> new Settings(row.getBoolean("enabled"), row.getString("endpoint"),
                        row.getString("encrypted_api_key"), row.getString("model"),
                        row.getObject("request_limit", Integer.class))).single();
    }

    @Override
    public void save(UUID actor, Settings settings) {
        jdbc.sql("""
                UPDATE lorebook.ai_chat_settings
                SET enabled = :enabled, endpoint = :endpoint, encrypted_api_key = :key, model = :model,
                    request_limit = :limit, changed_by = :actor, changed_at = now()
                WHERE singleton
                """)
                .param("enabled", settings.enabled()).param("endpoint", settings.endpoint(), Types.VARCHAR)
                .param("key", settings.encryptedKey(), Types.VARCHAR).param("model", settings.model(), Types.VARCHAR)
                .param("limit", settings.requestLimit(), Types.INTEGER).param("actor", actor).update();
    }

    @Override
    public long recentRequestCount() {
        return jdbc.sql("SELECT COUNT(*) FROM lorebook.ai_chat_requests WHERE created_at > now() - INTERVAL '24 hours'")
                .query(Long.class).single();
    }
}
