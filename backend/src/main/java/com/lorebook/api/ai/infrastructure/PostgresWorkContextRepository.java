package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.WorkContextRepository;
import com.lorebook.api.ai.domain.WorkChat.Source;
import com.lorebook.api.ai.domain.WorkContextQuery;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class PostgresWorkContextRepository implements WorkContextRepository {
    private final JdbcClient jdbc;

    PostgresWorkContextRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Passage> find(UUID user, UUID project, WorkContextQuery query) {
        if (query.terms().isEmpty() && query.chapterNumber() == null) return List.of();
        boolean hasTerms = !query.terms().isEmpty();
        String relevance = hasTerms ? "ts_rank_cd(fragment.document, search.query, 32)" : "0.0";
        String searchJoin = hasTerms
                ? "CROSS JOIN to_tsquery('pg_catalog.portuguese', lorebook.chapter_search_text(:terms)) AS search(query)" : "";
        String searchFilter = hasTerms ? "AND fragment.document @@ search.query" : "";
        String chapterFilter = query.chapterNumber() == null ? "" : "AND chapter.number = :number";
        var statement = jdbc.sql("""
                WITH best_per_chapter AS (
                    SELECT DISTINCT ON (chapter.id)
                        chapter.id, chapter.number, chapter.sync_key, chapter.title, fragment.passage_start,
                        %s AS relevance
                    FROM lorebook.chapter_search_fragments fragment
                    JOIN lorebook.chapters chapter ON chapter.id = fragment.chapter_id
                    JOIN lorebook.projects project ON project.id = chapter.project_id
                    %s
                    WHERE project.id = :project AND project.owner_user_id = :user
                    %s %s
                    ORDER BY chapter.id, relevance DESC, fragment.passage_start
                ),
                selected AS (
                    SELECT * FROM best_per_chapter
                    ORDER BY relevance DESC, number
                    LIMIT 3
                )
                SELECT selected.sync_key, selected.number, selected.title,
                       btrim(substr(chapter.content, selected.passage_start, 1000)) AS passage
                FROM selected JOIN lorebook.chapters chapter ON chapter.id = selected.id
                ORDER BY selected.relevance DESC, selected.number
                """.formatted(relevance, searchJoin, searchFilter, chapterFilter))
                .param("project", project).param("user", user);
        if (hasTerms) statement.param("terms", query.terms());
        if (query.chapterNumber() != null) statement.param("number", query.chapterNumber());
        return statement.query((row, index) -> new Passage(
                new Source(row.getString("sync_key"), row.getInt("number"), row.getString("title")),
                row.getString("passage"))).list();
    }
}
