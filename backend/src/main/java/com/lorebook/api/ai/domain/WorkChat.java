package com.lorebook.api.ai.domain;

import com.lorebook.api.ai.domain.AiProblem.Code;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class WorkChat {
    public static final int PRICE = 1;
    public static final int MAX_QUESTION = 1600;
    public static final int MAX_CONTEXT = 6000;
    public static final int MAX_REPLY = 12000;
    public static final int HISTORY_TURNS = 4;
    public static final int HISTORY_CHARACTERS = 6000;

    private WorkChat() {}

    public record Input(UUID requestId, String question, String context, boolean searchWork) {
        public Input {
            question = question == null ? "" : question.strip();
            context = context == null ? "" : context.strip();
            if (requestId == null || question.isEmpty() || question.length() > MAX_QUESTION
                    || context.length() > MAX_CONTEXT || question.indexOf(0) >= 0 || context.indexOf(0) >= 0) {
                throw new AiProblem(Code.INVALID, "Confira a mensagem e o tamanho do contexto antes de enviar.");
            }
        }
    }

    public record Source(String chapterKey, int number, String title) {}

    public record Turn(UUID id, String question, String reply, Instant createdAt, List<Source> sources) {}

    public record View(List<Turn> turns, long balance, int price, boolean available) {}

    public record Message(String role, String content) {}

    public record Completion(String reply, Integer inputTokens, Integer outputTokens) {}
}
