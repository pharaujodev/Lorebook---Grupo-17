package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.WorkContextRepository;
import com.lorebook.api.ai.domain.WorkBrief;
import com.lorebook.api.ai.domain.WorkBrief.ChapterTitle;
import com.lorebook.api.ai.domain.WorkBrief.Entry;
import com.lorebook.api.ai.domain.WorkChat.Source;
import com.lorebook.api.ai.domain.WorkContextQuery;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Repository
class PostgresWorkContextRepository implements WorkContextRepository {
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    PostgresWorkContextRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    @Override
    public List<Passage> find(UUID user, UUID project, WorkContextQuery query) {
        boolean required = !query.requiredTerms().isEmpty();
        boolean ranking = !query.rankingTerms().isEmpty();
        if (!required && query.chapterNumber() == null) return List.of();
        // Termos obrigatórios filtram os trechos; termos de ordenação só pesam no ranking (peso 2).
        String relevance = (required ? "ts_rank_cd(fragment.document, required.query, 32)" : "0.0")
                + (ranking ? " + 2 * ts_rank_cd(fragment.document, ranking.query, 32)" : "");
        String joins = (required
                ? "CROSS JOIN to_tsquery('pg_catalog.portuguese', lorebook.chapter_search_text(:required)) AS required(query)\n" : "")
                + (ranking
                ? "CROSS JOIN to_tsquery('pg_catalog.portuguese', lorebook.chapter_search_text(:ranking)) AS ranking(query)" : "");
        String searchFilter = required ? "AND fragment.document @@ required.query" : "";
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
                """.formatted(relevance, joins, searchFilter, chapterFilter))
                .param("project", project).param("user", user);
        if (required) statement.param("required", query.requiredTerms());
        if (ranking) statement.param("ranking", query.rankingTerms());
        if (query.chapterNumber() != null) statement.param("number", query.chapterNumber());
        return statement.query((row, index) -> new Passage(
                new Source(row.getString("sync_key"), row.getInt("number"), row.getString("title")),
                row.getString("passage"))).list();
    }

    @Override
    public Optional<Passage> chapter(UUID user, UUID project, int number) {
        return jdbc.sql("""
                SELECT chapter.sync_key, chapter.number, chapter.title,
                       btrim(substr(chapter.content, 1, :limit)) AS excerpt,
                       char_length(chapter.content) > :limit AS continues
                FROM lorebook.chapters chapter
                JOIN lorebook.projects project ON project.id = chapter.project_id
                WHERE project.id = :project AND project.owner_user_id = :user AND chapter.number = :number
                """).param("project", project).param("user", user).param("number", number)
                .param("limit", CHAPTER_EXCERPT)
                .query((row, index) -> new Passage(
                        new Source(row.getString("sync_key"), row.getInt("number"), row.getString("title")),
                        row.getString("excerpt") + (row.getBoolean("continues")
                                ? "\n[O capítulo continua além deste trecho inicial.]" : "")))
                .optional();
    }

    @Override
    public Optional<WorkBrief.Work> work(UUID user, UUID project) {
        List<ChapterTitle> chapters = jdbc.sql("""
                SELECT chapter.number, chapter.title
                FROM lorebook.chapters chapter
                JOIN lorebook.projects project ON project.id = chapter.project_id
                WHERE project.id = :project AND project.owner_user_id = :user
                ORDER BY chapter.number
                """).param("project", project).param("user", user)
                .query((row, index) -> new ChapterTitle(row.getInt("number"), row.getString("title"))).list();
        return jdbc.sql("""
                SELECT title, genre, planning::text AS planning FROM lorebook.projects
                WHERE id = :project AND owner_user_id = :user
                """).param("project", project).param("user", user)
                .query((row, index) -> new WorkBrief.Work(row.getString("title"), row.getString("genre"), chapters,
                        entries(row.getString("planning"))))
                .optional();
    }

    private List<Entry> entries(String planning) {
        var entries = new ArrayList<Entry>();
        for (JsonNode node : json.readTree(planning)) {
            entries.add(new Entry(text(node, "kind"), text(node, "title"), text(node, "text"), text(node, "role"),
                    text(node, "goal"), text(node, "conflict"), text(node, "category")));
        }
        return entries;
    }

    /** Campos ausentes ou nulos (por exemplo, papel em uma nota) viram texto vazio. */
    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || !value.isString() ? "" : value.asString();
    }
}
