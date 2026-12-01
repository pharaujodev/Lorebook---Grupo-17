package com.lorebook.api.projects.infrastructure;

import com.lorebook.api.projects.application.ProjectRepository;
import com.lorebook.api.projects.domain.Project;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class PostgresProjectRepository implements ProjectRepository {

    private static final String SUMMARY = """
            SELECT p.id, p.title, p.genre, p.updated_at, COUNT(c.id) AS chapters,
                   COALESCE(ROUND(100.0 * COUNT(c.id) FILTER (WHERE c.status = 'Concluído')
                                  / NULLIF(COUNT(c.id), 0)), 0)::int AS progress
            FROM lorebook.projects p
            LEFT JOIN lorebook.chapters c ON c.project_id = p.id
            WHERE p.owner_user_id = :ownerId
            """;
    private static final String FIND_OWNED = """
            SELECT id FROM lorebook.projects WHERE id = :id AND owner_user_id = :ownerId
            """;

    private final JdbcClient jdbc;

    public PostgresProjectRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Project> findByOwnerId(UUID ownerId) {
        return jdbc.sql(SUMMARY + "GROUP BY p.id ORDER BY p.updated_at DESC, p.id")
                .param("ownerId", ownerId).query(PostgresProjectRepository::project).list();
    }

    @Override
    public Optional<Project> findByIdAndOwnerId(UUID id, UUID ownerId) {
        return jdbc.sql(SUMMARY + "AND p.id = :id GROUP BY p.id")
                .param("id", id).param("ownerId", ownerId).query(PostgresProjectRepository::project).optional();
    }

    @Override
    public UUID create(UUID ownerId, String title, String genre) {
        return jdbc.sql("""
                INSERT INTO lorebook.projects (owner_user_id, title, genre)
                VALUES (:ownerId, :title, :genre) RETURNING id
                """).param("ownerId", ownerId).param("title", title).param("genre", genre)
                .query(UUID.class).single();
    }

    @Override
    public boolean update(UUID id, UUID ownerId, String title, String genre) {
        return jdbc.sql("""
                UPDATE lorebook.projects SET title = :title, genre = :genre, updated_at = now()
                WHERE id = :id AND owner_user_id = :ownerId
                """).param("id", id).param("ownerId", ownerId).param("title", title).param("genre", genre)
                .update() == 1;
    }

    @Override
    public boolean delete(UUID id, UUID ownerId) {
        return jdbc.sql("DELETE FROM lorebook.projects WHERE id = :id AND owner_user_id = :ownerId")
                .param("id", id).param("ownerId", ownerId).update() == 1;
    }

    @Override
    public boolean exists(UUID id, UUID ownerId) {
        return jdbc.sql(FIND_OWNED).param("id", id).param("ownerId", ownerId).query(UUID.class).optional().isPresent();
    }

    @Override
    public boolean lock(UUID id, UUID ownerId) {
        return jdbc.sql(FIND_OWNED + "FOR UPDATE").param("id", id).param("ownerId", ownerId)
                .query(UUID.class).optional().isPresent();
    }

    @Override
    public void touch(UUID id) {
        jdbc.sql("UPDATE lorebook.projects SET updated_at = now() WHERE id = :id").param("id", id).update();
    }

    private static Project project(ResultSet row, int number) throws SQLException {
        return new Project(row.getObject("id", UUID.class), row.getString("title"), row.getString("genre"),
                row.getObject("updated_at", OffsetDateTime.class).toInstant(), row.getInt("chapters"), row.getInt("progress"));
    }
}
