package com.lorebook.api.sync.infrastructure;

import com.lorebook.api.projects.domain.ContentValidation;
import com.lorebook.api.sync.application.SyncRepository;
import com.lorebook.api.sync.domain.ProjectSync.Chapter;
import com.lorebook.api.sync.domain.ProjectSync.Head;
import com.lorebook.api.sync.domain.ProjectSync.Manuscript;
import com.lorebook.api.sync.domain.ProjectSync.PlanningEntry;
import com.lorebook.api.sync.domain.ProjectSync.Receipt;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Repository
public class PostgresSyncRepository implements SyncRepository {
    private final JdbcClient jdbc;
    private final JdbcTemplate batch;
    private final ObjectMapper json;
    private static final TypeReference<List<PlanningEntry>> PLANNING_TYPE = new TypeReference<>() {};

    public PostgresSyncRepository(JdbcClient jdbc, JdbcTemplate batch, ObjectMapper json) {
        this.jdbc = jdbc;
        this.batch = batch;
        this.json = json;
    }

    @Override
    public void lockAccount(UUID owner) {
        jdbc.sql("SELECT user_id FROM lorebook.accounts WHERE user_id = :owner FOR UPDATE")
                .param("owner", owner).query(UUID.class).single();
    }

    @Override
    public Optional<Head> head(UUID owner, UUID project, boolean lock) {
        var current = jdbc.sql("""
                SELECT sync_revision FROM lorebook.projects WHERE id = :id AND owner_user_id = :owner
                """ + (lock ? " FOR UPDATE" : ""))
                .param("id", project).param("owner", owner).query(Long.class).optional();
        return current.map(revision -> new Head(revision, false)).or(() -> jdbc.sql("""
                SELECT revision FROM lorebook.sync_tombstones WHERE project_id = :id AND owner_id = :owner
                """).param("id", project).param("owner", owner).query(Long.class).optional()
                .map(revision -> new Head(revision, true)));
    }

    @Override
    public Optional<Receipt> receipt(UUID owner, UUID operation) {
        return jdbc.sql("""
                SELECT project_id, revision, deleted, conflict, copy_id, copy_revision
                FROM lorebook.sync_receipts WHERE owner_id = :owner AND operation_id = :operation
                """).param("owner", owner).param("operation", operation)
                .query((rs, row) -> new Receipt(rs.getObject("project_id", UUID.class), rs.getLong("revision"),
                        rs.getBoolean("deleted"), rs.getBoolean("conflict"), rs.getObject("copy_id", UUID.class),
                        rs.getObject("copy_revision", Long.class))).optional();
    }

    @Override
    public void record(UUID owner, UUID operation, Receipt receipt) {
        jdbc.sql("""
                INSERT INTO lorebook.sync_receipts (owner_id, operation_id, project_id, revision, deleted, conflict, copy_id, copy_revision)
                VALUES (:owner, :operation, :id, :revision, :deleted, :conflict, :copy, :copyRevision)
                """).param("owner", owner).param("operation", operation).param("id", receipt.projectId())
                .param("revision", receipt.revision()).param("deleted", receipt.deleted()).param("conflict", receipt.conflict())
                .param("copy", receipt.copyId()).param("copyRevision", receipt.copyRevision()).update();
    }

    @Override
    public Manuscript manuscript(UUID project) {
        List<Chapter> chapters = jdbc.sql("""
                SELECT sync_key, number, title, status, content FROM lorebook.chapters
                WHERE project_id = :id ORDER BY number
                """).param("id", project).query((rs, row) -> new Chapter(rs.getString("sync_key"), rs.getInt("number"),
                rs.getString("title"), rs.getString("status"), rs.getString("content"))).list();
        return jdbc.sql("SELECT title, genre, planning::text FROM lorebook.projects WHERE id = :id")
                .param("id", project).query((rs, row) -> new Manuscript(rs.getString("title"), rs.getString("genre"), chapters,
                        json.readValue(rs.getString("planning"), PLANNING_TYPE))).single();
    }

    @Override
    public boolean createProject(UUID owner, UUID project, Manuscript manuscript) {
        return jdbc.sql("""
                INSERT INTO lorebook.projects (id, owner_user_id, title, genre, planning)
                SELECT :id, :owner, :title, :genre, COALESCE(CAST(:planning AS jsonb), '[]'::jsonb)
                WHERE NOT EXISTS(SELECT 1 FROM lorebook.sync_tombstones WHERE project_id = :id)
                ON CONFLICT (id) DO NOTHING
                """).param("id", project).param("owner", owner).param("title", manuscript.title())
                .param("genre", manuscript.genre()).param("planning", planningJson(manuscript)).update() == 1;
    }

    @Override
    public long updateProject(UUID owner, UUID project, Manuscript manuscript) {
        return jdbc.sql("""
                UPDATE lorebook.projects SET title = :title, genre = :genre, updated_at = now(),
                    planning = COALESCE(CAST(:planning AS jsonb), planning)
                WHERE id = :id AND owner_user_id = :owner RETURNING sync_revision
                """).param("id", project).param("owner", owner).param("title", manuscript.title())
                .param("genre", manuscript.genre()).param("planning", planningJson(manuscript)).query(Long.class).single();
    }

    private String planningJson(Manuscript manuscript) {
        return manuscript.planning() == null ? null : json.writeValueAsString(manuscript.planning());
    }

    @Override
    public void replaceChapters(UUID project, Manuscript manuscript) {
        batch.execute("SET CONSTRAINTS lorebook.chapters_project_id_number_key DEFERRED");
        List<String> keys = manuscript.chapters().stream().map(Chapter::key).toList();
        if (keys.isEmpty()) {
            jdbc.sql("DELETE FROM lorebook.chapters WHERE project_id = :id").param("id", project).update();
            return;
        }
        jdbc.sql("DELETE FROM lorebook.chapters WHERE project_id = :id AND sync_key NOT IN (:keys)")
                .param("id", project).param("keys", keys).update();
        batch.batchUpdate("""
                INSERT INTO lorebook.chapters (project_id, sync_key, number, title, status, words, content)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT ON CONSTRAINT chapter_sync_key DO UPDATE SET number = EXCLUDED.number, title = EXCLUDED.title,
                    status = EXCLUDED.status, words = EXCLUDED.words, content = EXCLUDED.content
                """, manuscript.chapters(), 200, (statement, chapter) -> {
            statement.setObject(1, project);
            statement.setString(2, chapter.key());
            statement.setInt(3, chapter.number());
            statement.setString(4, chapter.title());
            statement.setString(5, chapter.status());
            statement.setInt(6, ContentValidation.draft(chapter.title(), chapter.status(), chapter.content()).words());
            statement.setString(7, chapter.content());
        });
    }

    @Override
    public void deleteProject(UUID owner, UUID project) {
        jdbc.sql("DELETE FROM lorebook.projects WHERE id = :id AND owner_user_id = :owner")
                .param("id", project).param("owner", owner).update();
    }
}
