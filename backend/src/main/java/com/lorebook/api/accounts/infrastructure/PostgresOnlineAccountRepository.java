package com.lorebook.api.accounts.infrastructure;

import com.lorebook.api.accounts.application.OnlineAccountRepository;
import com.lorebook.api.accounts.domain.AccountSummary;
import com.lorebook.api.accounts.domain.DatabaseSummary;
import com.lorebook.api.accounts.domain.OnlineAccount;
import com.lorebook.api.accounts.domain.OnlineAccount.Role;
import com.lorebook.api.accounts.domain.OnlineAccount.Status;
import com.lorebook.api.ai.domain.WelcomeBonus;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class PostgresOnlineAccountRepository implements OnlineAccountRepository {

    private static final String SUMMARY = """
            SELECT a.user_id, a.email, a.role, a.status,
                   (SELECT count(*) FROM lorebook.projects p WHERE p.owner_user_id = a.user_id) AS project_count
            FROM lorebook.accounts a
            """;
    private final JdbcClient jdbc;

    public PostgresOnlineAccountRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<OnlineAccount> find(UUID id) {
        return jdbc.sql("SELECT user_id, email, role, status FROM lorebook.accounts WHERE user_id = :id")
                .param("id", id).query(PostgresOnlineAccountRepository::account).optional();
    }

    @Override
    @Transactional
    public void createIfAbsent(UUID id, String email) {
        boolean created = jdbc.sql("""
                INSERT INTO lorebook.accounts (user_id, email)
                VALUES (:id, :email)
                ON CONFLICT (user_id) DO NOTHING
                """).param("id", id).param("email", email).update() == 1;
        int bonus = WelcomeBonus.forAccountCreation(created);
        if (bonus == 0) return;
        jdbc.sql("""
                INSERT INTO lorebook.ai_credit_grants (id, user_id, credits, reason, source)
                VALUES (gen_random_uuid(), :id, :bonus, 'Bônus de boas-vindas', 'WELCOME')
                ON CONFLICT (user_id) WHERE source = 'WELCOME' DO NOTHING
                """).param("id", id).param("bonus", bonus).update();
    }

    @Override
    public List<AccountSummary> listSummaries() {
        return jdbc.sql(SUMMARY + "ORDER BY a.created_at, a.user_id")
                .query(PostgresOnlineAccountRepository::summary).list();
    }

    @Override
    public Optional<AccountSummary> findSummary(UUID id) {
        return jdbc.sql(SUMMARY + "WHERE a.user_id = :id")
                .param("id", id).query(PostgresOnlineAccountRepository::summary).optional();
    }

    @Override
    public boolean updateUserStatus(UUID id, Status status) {
        return jdbc.sql("UPDATE lorebook.accounts SET status = :status WHERE user_id = :id AND role = 'USER'")
                .param("id", id).param("status", status.name()).update() == 1;
    }

    @Override
    public DatabaseSummary diagnostics() {
        return jdbc.sql("""
                SELECT (SELECT count(*) FROM lorebook.projects) AS projects,
                       (SELECT count(*) FROM lorebook.chapters) AS chapters,
                       (SELECT count(*) FROM lorebook.accounts) AS users,
                       (SELECT count(*) FROM lorebook.projects WHERE owner_user_id IS NULL) AS unowned_projects
                """).query((row, index) -> new DatabaseSummary(row.getInt("projects"), row.getInt("chapters"),
                        row.getInt("users"), row.getInt("unowned_projects"))).single();
    }

    private static AccountSummary summary(ResultSet row, int index) throws SQLException {
        var account = account(row, index);
        return new AccountSummary(account.id(), account.name(), account.email(), account.role(),
                account.status(), row.getInt("project_count"));
    }

    private static OnlineAccount account(ResultSet row, int index) throws SQLException {
        String email = row.getString("email");
        int at = email.indexOf('@');
        String name = at > 0 ? email.substring(0, at) : "Conta online";
        return new OnlineAccount(row.getObject("user_id", UUID.class), name, email,
                Role.valueOf(row.getString("role")), Status.valueOf(row.getString("status")));
    }
}
