package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.WorkChatRepository;
import com.lorebook.api.ai.domain.WorkChat.Turn;
import com.lorebook.api.ai.domain.WorkChat.Source;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Repository
public class PostgresWorkChatRepository implements WorkChatRepository {
    private final JdbcClient jdbc;
    private final ObjectMapper json;
    private static final TypeReference<List<Source>> SOURCES = new TypeReference<>() {};

    public PostgresWorkChatRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    @Override
    public void insertTurn(UUID id, UUID user, UUID project, String question, String reply, List<Source> sources) {
        jdbc.sql("""
                INSERT INTO lorebook.ai_chat_turns (request_id, user_id, project_id, question, reply, sources)
                VALUES (:id, :user, :project, :question, :reply, CAST(:sources AS jsonb))
                """).param("id", id).param("user", user).param("project", project)
                .param("question", question).param("reply", reply).param("sources", json.writeValueAsString(sources)).update();
    }

    @Override
    public List<Turn> turns(UUID user, UUID project, int limit) {
        return jdbc.sql("""
                SELECT request_id, question, reply, created_at, sources FROM lorebook.ai_chat_turns
                WHERE user_id = :user AND project_id = :project
                ORDER BY created_at DESC, request_id DESC LIMIT :limit
                """).param("user", user).param("project", project).param("limit", limit)
                .query((row, index) -> new Turn(row.getObject("request_id", UUID.class),
                        row.getString("question"), row.getString("reply"),
                        row.getObject("created_at", OffsetDateTime.class).toInstant(),
                        json.readValue(row.getString("sources"), SOURCES))).list();
    }

    @Override
    public void clearTurns(UUID user, UUID project) {
        jdbc.sql("DELETE FROM lorebook.ai_chat_turns WHERE user_id = :user AND project_id = :project")
                .param("user", user).param("project", project).update();
    }
}
