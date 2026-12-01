package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.WorkChatProvider.Failure;
import com.lorebook.api.ai.application.WorkChatProvider.FailureReason;
import com.lorebook.api.ai.domain.WorkChat.Completion;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

final class GeminiChatResponse {
    private final ObjectMapper json;

    GeminiChatResponse(ObjectMapper json) {
        this.json = json;
    }

    Completion read(int status, String body) {
        if (status != 200) throw new Failure(errorReason(status, body));

        JsonNode payload = decode(body);
        if (payload == null || !payload.isObject()) throw new Failure(FailureReason.INVALID_RESPONSE);

        String block = payload.path("promptFeedback").path("blockReason").asString("");
        if (!block.isEmpty() && !"BLOCK_REASON_UNSPECIFIED".equals(block)) {
            throw new Failure(FailureReason.PROVIDER_BLOCKED);
        }
        JsonNode candidate = payload.path("candidates").path(0);
        switch (candidate.path("finishReason").asString("")) {
            case "STOP" -> { }
            case "MAX_TOKENS" -> throw new Failure(FailureReason.INCOMPLETE_RESPONSE);
            case "SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "MODEL_ARMOR" ->
                    throw new Failure(FailureReason.PROVIDER_BLOCKED);
            default -> throw new Failure(FailureReason.INVALID_RESPONSE);
        }

        JsonNode parts = candidate.path("content").path("parts");
        if (!parts.isArray()) throw new Failure(FailureReason.INVALID_RESPONSE);
        StringBuilder reply = new StringBuilder();
        for (JsonNode part : parts) {
            JsonNode text = part.path("text");
            if (!part.path("thought").asBoolean(false) && text.isString()) reply.append(text.asString());
        }
        String text = reply.toString();
        if (text.isBlank()) throw new Failure(FailureReason.INVALID_RESPONSE);

        JsonNode usage = payload.path("usageMetadata");
        return new Completion(text, tokens(usage.path("promptTokenCount")), outputTokens(usage));
    }

    private FailureReason errorReason(int status, String body) {
        return switch (status) {
            case 400 -> badRequestReason(body);
            case 401 -> FailureReason.PROVIDER_AUTH;
            case 402 -> FailureReason.PROVIDER_BILLING;
            case 403 -> FailureReason.PROVIDER_ACCESS;
            case 404 -> FailureReason.PROVIDER_MODEL;
            case 408, 504 -> FailureReason.TIMEOUT;
            case 429 -> FailureReason.PROVIDER_LIMIT;
            case 422 -> FailureReason.PROVIDER_REQUEST;
            default -> FailureReason.PROVIDER_ERROR;
        };
    }

    private FailureReason badRequestReason(String body) {
        JsonNode payload = decode(body);
        if (payload == null) return FailureReason.PROVIDER_REQUEST;
        JsonNode error = payload.path("error");
        for (JsonNode detail : error.path("details")) {
            if ("API_KEY_INVALID".equals(detail.path("reason").asString(""))) return FailureReason.PROVIDER_AUTH;
        }
        if ("FAILED_PRECONDITION".equals(error.path("status").asString(""))) return FailureReason.PROVIDER_ACCESS;
        return FailureReason.PROVIDER_REQUEST;
    }

    private JsonNode decode(String body) {
        try {
            return json.readTree(body);
        } catch (JacksonException ignored) {
            return null;
        }
    }

    private static Integer outputTokens(JsonNode usage) {
        Integer candidates = tokens(usage.path("candidatesTokenCount"));
        Integer thoughts = tokens(usage.path("thoughtsTokenCount"));
        if (candidates == null || thoughts == null) return candidates == null ? thoughts : candidates;
        long total = (long) candidates + thoughts;
        return total <= Integer.MAX_VALUE ? (int) total : null;
    }

    private static Integer tokens(JsonNode count) {
        return count.isIntegralNumber() && count.canConvertToInt() && count.asInt() >= 0 ? count.asInt() : null;
    }
}
