package com.lorebook.api.ai.infrastructure;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.lorebook.api.ai.application.WorkChatProvider.Failure;
import com.lorebook.api.ai.application.WorkChatProvider.FailureReason;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class GeminiChatResponseTest {
    private final GeminiChatResponse response = new GeminiChatResponse(new ObjectMapper());

    @Test
    void joinsVisiblePartsAndKeepsProviderUsage() {
        var result = response.read(200, """
                {
                  "candidates": [{"finishReason":"STOP", "content":{"role":"model", "parts":[
                    {"thought":true, "text":"Raciocínio interno"},
                    {"text":"Uma frase."},
                    {"text":"\\nOutra frase.", "thoughtSignature":"opaque"}
                  ]}}],
                  "usageMetadata":{"promptTokenCount":20,"candidatesTokenCount":6,"thoughtsTokenCount":2}
                }
                """);
        assertEquals("Uma frase.\nOutra frase.", result.reply());
        assertEquals(20, result.inputTokens());
        assertEquals(8, result.outputTokens());
    }

    @Test
    void reportsPromptAndCandidateBlocks() {
        assertFailure(200, """
                {"promptFeedback":{"blockReason":"SAFETY"}}
                """, FailureReason.PROVIDER_BLOCKED);
        assertFailure(200, """
                {"candidates":[{"finishReason":"RECITATION","content":{"parts":[]}}]}
                """, FailureReason.PROVIDER_BLOCKED);
    }

    @Test
    void rejectsTruncatedEmptyAndMalformedResponses() {
        assertFailure(200, """
                {"candidates":[{"finishReason":"MAX_TOKENS","content":{"parts":[{"text":"Resposta incompleta"}]}}]}
                """, FailureReason.INCOMPLETE_RESPONSE);
        assertFailure(200, """
                {"candidates":[{"finishReason":"STOP","content":{"parts":[{"thought":true,"text":"Raciocínio"}]}}]}
                """, FailureReason.INVALID_RESPONSE);
        assertFailure(200, "<html>temporariamente indisponível</html>", FailureReason.INVALID_RESPONSE);
    }

    @Test
    void distinguishesInvalidKeysAndQuotaFromRequestErrors() {
        Map.of(401, FailureReason.PROVIDER_AUTH, 402, FailureReason.PROVIDER_BILLING,
                403, FailureReason.PROVIDER_ACCESS, 404, FailureReason.PROVIDER_MODEL,
                429, FailureReason.PROVIDER_LIMIT, 422, FailureReason.PROVIDER_REQUEST,
                503, FailureReason.PROVIDER_ERROR, 504, FailureReason.TIMEOUT)
                .forEach((status, reason) -> assertFailure(status, "{}", reason));
        assertFailure(400, """
                {"error":{"status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}
                """, FailureReason.PROVIDER_AUTH);
        assertFailure(400, """
                {"error":{"status":"FAILED_PRECONDITION"}}
                """, FailureReason.PROVIDER_ACCESS);
        assertFailure(400, """
                {"error":{"status":"INVALID_ARGUMENT","details":[]}}
                """, FailureReason.PROVIDER_REQUEST);
    }

    private void assertFailure(int status, String body, FailureReason reason) {
        assertEquals(reason, assertThrows(Failure.class, () -> response.read(status, body)).reason());
    }
}
