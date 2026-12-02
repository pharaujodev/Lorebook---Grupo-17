package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.CreditRepository;
import com.lorebook.api.ai.domain.Credits.Grant;
import com.lorebook.api.ai.domain.Credits.Receipt;
import com.lorebook.api.ai.domain.Credits.Status;
import com.lorebook.api.ai.domain.Credits.Usage;
import com.lorebook.api.ai.domain.WorkChat.Completion;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class PostgresCreditRepository implements CreditRepository {
    private final JdbcClient jdbc;

    public PostgresCreditRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public boolean lockAccount(UUID user) {
        return jdbc.sql("SELECT user_id FROM lorebook.accounts WHERE user_id = :user FOR UPDATE")
                .param("user", user).query(UUID.class).optional().isPresent();
    }

    @Override
    public boolean accountActive(UUID user) {
        return jdbc.sql("SELECT status = 'ACTIVE' FROM lorebook.accounts WHERE user_id = :user")
                .param("user", user).query(Boolean.class).single();
    }

    @Override
    public void recoverExpired(UUID user) {
        jdbc.sql("""
                UPDATE lorebook.ai_chat_requests SET status = 'REFUNDED', failure = 'TIMEOUT', finished_at = now()
                WHERE user_id = :user AND status = 'RESERVED' AND created_at < now() - INTERVAL '2 minutes'
                """).param("user", user).update();
    }

    @Override
    public long balance(UUID user) {
        return jdbc.sql("""
                SELECT COALESCE((SELECT SUM(credits) FROM lorebook.ai_credit_grants WHERE user_id = :user), 0)
                     - COALESCE((SELECT SUM(credits) FROM lorebook.ai_chat_requests
                                 WHERE user_id = :user AND status IN ('RESERVED', 'CHARGED')), 0)
                """).param("user", user).query(Long.class).single();
    }

    @Override
    public List<Usage> usage(UUID user) {
        return jdbc.sql("""
                SELECT id, 'GRANT' AS kind, credits, created_at, reason, granted_by,
                       NULL AS model, NULL::int AS input_tokens, NULL::int AS output_tokens, NULL AS failure,
                       NULL AS action, source
                FROM lorebook.ai_credit_grants WHERE user_id = :user
                UNION ALL
                SELECT id, status AS kind, credits, created_at, NULL, NULL::uuid,
                       model, input_tokens, output_tokens, failure, action, NULL AS source
                FROM lorebook.ai_chat_requests WHERE user_id = :user
                ORDER BY created_at DESC, id DESC LIMIT 40
                """).param("user", user).query((row, index) -> new Usage(
                row.getObject("id", UUID.class), row.getString("kind"), row.getInt("credits"),
                row.getObject("created_at", OffsetDateTime.class).toInstant(), row.getString("reason"),
                row.getObject("granted_by", UUID.class), row.getString("model"),
                row.getObject("input_tokens", Integer.class), row.getObject("output_tokens", Integer.class),
                row.getString("failure"), row.getString("action"), row.getString("source"))).list();
    }

    @Override
    public Optional<Receipt> request(UUID id) {
        return jdbc.sql("SELECT id, user_id, project_id, status FROM lorebook.ai_chat_requests WHERE id = :id")
                .param("id", id).query((row, index) -> new Receipt(row.getObject("id", UUID.class),
                        row.getObject("user_id", UUID.class), row.getObject("project_id", UUID.class),
                        Status.valueOf(row.getString("status")))).optional();
    }

    @Override
    public boolean reserve(UUID id, UUID user, UUID project, String model, int credits, String action) {
        return jdbc.sql("""
                INSERT INTO lorebook.ai_chat_requests (id, user_id, project_id, status, model, credits, action)
                VALUES (:id, :user, :project, 'RESERVED', :model, :credits, :action) ON CONFLICT (id) DO NOTHING
                """).param("id", id).param("user", user).param("project", project)
                .param("model", model).param("credits", credits).param("action", action, Types.VARCHAR).update() == 1;
    }

    @Override
    public boolean charge(UUID id, Completion completion) {
        return jdbc.sql("""
                UPDATE lorebook.ai_chat_requests SET status = 'CHARGED', input_tokens = :input,
                    output_tokens = :output, finished_at = now()
                WHERE id = :id AND status = 'RESERVED'
                """).param("id", id).param("input", completion.inputTokens(), Types.INTEGER)
                .param("output", completion.outputTokens(), Types.INTEGER).update() == 1;
    }

    @Override
    public void refund(UUID id, String reason) {
        jdbc.sql("""
                UPDATE lorebook.ai_chat_requests SET status = 'REFUNDED', failure = :reason, finished_at = now()
                WHERE id = :id AND status = 'RESERVED'
                """).param("id", id).param("reason", reason).update();
    }

    @Override
    public boolean hasPending(UUID user, UUID project) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM lorebook.ai_chat_requests
                               WHERE user_id = :user AND project_id = :project AND status = 'RESERVED')
                """).param("user", user).param("project", project).query(Boolean.class).single();
    }

    @Override
    public boolean grant(UUID actor, UUID user, Grant grant) {
        return jdbc.sql("""
                INSERT INTO lorebook.ai_credit_grants (id, user_id, granted_by, credits, reason)
                VALUES (:id, :user, :actor, :credits, :reason)
                ON CONFLICT (id) DO UPDATE SET id = EXCLUDED.id
                WHERE ai_credit_grants.user_id = EXCLUDED.user_id AND ai_credit_grants.granted_by = EXCLUDED.granted_by
                  AND ai_credit_grants.credits = EXCLUDED.credits AND ai_credit_grants.reason = EXCLUDED.reason
                """).param("id", grant.id()).param("user", user).param("actor", actor)
                .param("credits", grant.credits()).param("reason", grant.reason()).update() == 1;
    }
}
