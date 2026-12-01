package com.lorebook.api.projects.infrastructure;

import com.lorebook.api.projects.application.ChapterRepository;
import com.lorebook.api.projects.domain.Chapter;
import com.lorebook.api.projects.domain.ChapterDraft;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class PostgresChapterRepository implements ChapterRepository {

    private final JdbcClient jdbc;

    public PostgresChapterRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Chapter> findByProjectId(UUID projectId) {
        return jdbc.sql("""
                SELECT id, number, title, status, words, content, edit_revision
                FROM lorebook.chapters WHERE project_id = :projectId ORDER BY number
                """).param("projectId", projectId).query(PostgresChapterRepository::chapter).list();
    }

    @Override
    public Optional<Chapter> findByIdAndProjectId(UUID chapterId, UUID projectId) {
        return jdbc.sql("""
                SELECT id, number, title, status, words, content, edit_revision
                FROM lorebook.chapters WHERE id = :chapterId AND project_id = :projectId
                """).param("chapterId", chapterId).param("projectId", projectId)
                .query(PostgresChapterRepository::chapter).optional();
    }

    @Override
    public Chapter create(UUID projectId, String title) {
        // A aplicação bloqueia a obra durante a transação para alocar o próximo número.
        return jdbc.sql("""
                INSERT INTO lorebook.chapters (project_id, number, title)
                SELECT :projectId, COALESCE(MAX(number), 0) + 1, :title
                FROM lorebook.chapters WHERE project_id = :projectId
                RETURNING id, number, title, status, words, content, edit_revision
                """).param("projectId", projectId).param("title", title)
                .query(PostgresChapterRepository::chapter).single();
    }

    @Override
    public Optional<Chapter> update(UUID chapterId, UUID projectId, ChapterDraft draft) {
        return jdbc.sql("""
                UPDATE lorebook.chapters SET title = :title, status = :status, words = :words, content = :content
                WHERE id = :chapterId AND project_id = :projectId
                RETURNING id, number, title, status, words, content, edit_revision
                """).param("chapterId", chapterId).param("projectId", projectId)
                .param("title", draft.title()).param("status", draft.status())
                .param("words", draft.words()).param("content", draft.content())
                .query(PostgresChapterRepository::chapter).optional();
    }

    @Override
    public boolean delete(UUID chapterId, UUID projectId) {
        return jdbc.sql("DELETE FROM lorebook.chapters WHERE id = :chapterId AND project_id = :projectId")
                .param("chapterId", chapterId).param("projectId", projectId).update() == 1;
    }

    @Override
    public Optional<SaveReceipt> receipt(UUID projectId, UUID operationId) {
        return jdbc.sql("""
                SELECT chapter_id, saved_id FROM lorebook.chapter_save_receipts
                WHERE project_id = :projectId AND operation_id = :operationId
                """).param("projectId", projectId).param("operationId", operationId)
                .query((rs, row) -> new SaveReceipt(rs.getObject("chapter_id", UUID.class),
                        rs.getObject("saved_id", UUID.class))).optional();
    }

    @Override
    public void record(UUID projectId, UUID operationId, UUID chapterId, UUID savedId) {
        jdbc.sql("""
                INSERT INTO lorebook.chapter_save_receipts (project_id, operation_id, chapter_id, saved_id)
                VALUES (:projectId, :operationId, :chapterId, :savedId)
                """).param("projectId", projectId).param("operationId", operationId)
                .param("chapterId", chapterId).param("savedId", savedId).update();
    }

    private static Chapter chapter(ResultSet row, int number) throws SQLException {
        return new Chapter(row.getObject("id", UUID.class), row.getInt("number"), row.getString("title"),
                row.getString("status"), row.getInt("words"), row.getString("content"), row.getLong("edit_revision"));
    }
}
