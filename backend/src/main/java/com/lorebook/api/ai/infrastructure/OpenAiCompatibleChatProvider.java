package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.CompatibleChatProvider;
import com.lorebook.api.ai.application.WorkChatProvider.Failure;
import com.lorebook.api.ai.application.WorkChatProvider.FailureReason;
import com.lorebook.api.ai.domain.AiIntegration;
import com.lorebook.api.ai.domain.WorkChat.Completion;
import com.lorebook.api.ai.domain.WorkChat.Message;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import javax.net.ssl.SSLException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
class OpenAiCompatibleChatProvider implements CompatibleChatProvider {
    private static final Logger LOG = LoggerFactory.getLogger(OpenAiCompatibleChatProvider.class);
    private static final int MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    private final ObjectMapper json;
    private final AiEndpointPolicy endpoints;

    OpenAiCompatibleChatProvider(ObjectMapper json, AiEndpointPolicy endpoints) {
        this.json = json;
        this.endpoints = endpoints;
    }

    @Override
    public boolean localAvailable() {
        return endpoints.localAvailable();
    }

    @Override
    public boolean requiresKey(String endpoint) {
        return !AiEndpointPolicy.LOCAL_OLLAMA.equals(endpoint);
    }

    @Override
    public String validateEndpoint(String endpoint) {
        return endpoints.normalize(endpoint);
    }

    @Override
    public List<String> models(String endpoint, String key) {
        var request = request(endpoint, "/models", key, 20).GET().build();
        JsonNode models = exchange(request).path("data");
        if (!models.isArray()) throw new Failure(FailureReason.INVALID_RESPONSE);
        var ids = new java.util.TreeSet<String>();
        for (JsonNode entry : models) {
            String id = entry.path("id").asString("");
            if (AiIntegration.validModel(id)) ids.add(id);
        }
        return List.copyOf(ids.stream().limit(500).toList());
    }

    @Override
    public Completion answer(String endpoint, String key, String model, List<Message> messages) {
        boolean local = !requiresKey(endpoint);
        Map<String, Object> payload = generationPayload(URI.create(endpoint).getHost(), model, messages, local);
        var request = request(endpoint, "/chat/completions", key, local ? 90 : 35)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))).build();
        return completion(exchange(request));
    }

    @Override
    public Completion answer(String endpoint, String key, String model, List<Message> messages, Consumer<String> onText) {
        String host = URI.create(endpoint).getHost();
        if (onText == null || !"api.groq.com".equals(host)) return answer(endpoint, key, model, messages);

        Map<String, Object> payload = generationPayload(host, model, messages, false);
        payload.put("stream", true);
        var request = request(endpoint, "/chat/completions", key, 35)
                .setHeader("Accept", "text/event-stream")
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))).build();
        return exchange(request, info -> info.statusCode() == 200
                ? new GroqChatStream(json, onText, MAX_RESPONSE_BYTES)
                : HttpResponse.BodySubscribers.replacing(null));
    }

    static Map<String, Object> generationPayload(String host, String model, List<Message> messages, boolean local) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("model", model);
        payload.put("messages", messages);
        payload.put("stream", false);
        boolean groq = "api.groq.com".equals(host);
        boolean completionTokens = "api.openai.com".equals(host) || groq;
        payload.put(completionTokens ? "max_completion_tokens" : "max_tokens", local ? 500 : 1500);
        if (groq) {
            switch (model) {
                case "openai/gpt-oss-20b" -> payload.put("reasoning_effort", "low");
                case "qwen/qwen3.8-27b" -> payload.put("reasoning_effort", "none");
                default -> { }
            }
        }
        return payload;
    }

    private HttpRequest.Builder request(String endpoint, String path, String key, int timeoutSeconds) {
        var request = HttpRequest.newBuilder(URI.create(validateEndpoint(endpoint) + path))
                .timeout(Duration.ofSeconds(timeoutSeconds)).header("Accept", "application/json");
        if (key != null) request.header("Authorization", "Bearer " + key);
        return request;
    }

    private JsonNode exchange(HttpRequest request) {
        try {
            byte[] body = exchange(request, info -> new BoundedJsonBody(MAX_RESPONSE_BYTES));
            JsonNode result = json.readTree(body);
            if (result == null || !result.isObject()) throw new Failure(FailureReason.INVALID_RESPONSE);
            return result;
        } catch (JacksonException failure) {
            throw new Failure(FailureReason.INVALID_RESPONSE);
        }
    }

    private <T> T exchange(HttpRequest request, HttpResponse.BodyHandler<T> handler) {
        var responseFuture = http.sendAsync(request, handler);
        try {
            var response = responseFuture.get(request.timeout().orElseThrow().toSeconds(), java.util.concurrent.TimeUnit.SECONDS);
            if (response.statusCode() != 200) {
                var reason = errorReason(response.statusCode());
                LOG.warn("Falha no serviço de IA (HTTP {}, {}).", response.statusCode(), reason);
                throw new Failure(reason);
            }
            return response.body();
        } catch (java.util.concurrent.TimeoutException failure) {
            responseFuture.cancel(true);
            throw new Failure(FailureReason.TIMEOUT);
        } catch (InterruptedException failure) {
            responseFuture.cancel(true);
            Thread.currentThread().interrupt();
            throw new Failure(FailureReason.INTERRUPTED);
        } catch (java.util.concurrent.ExecutionException failure) {
            Throwable cause = failure.getCause();
            if (cause instanceof Failure known) throw known;
            throw new Failure(cause instanceof HttpTimeoutException ? FailureReason.TIMEOUT
                    : cause instanceof SSLException ? FailureReason.PROVIDER_TLS : FailureReason.PROVIDER_NETWORK);
        }
    }

    private static FailureReason errorReason(int status) {
        return switch (status) {
            case 400, 422 -> FailureReason.PROVIDER_REQUEST;
            case 401 -> FailureReason.PROVIDER_AUTH;
            case 402 -> FailureReason.PROVIDER_BILLING;
            case 403 -> FailureReason.PROVIDER_ACCESS;
            case 404 -> FailureReason.PROVIDER_MODEL;
            case 408, 504 -> FailureReason.TIMEOUT;
            case 429 -> FailureReason.PROVIDER_LIMIT;
            default -> FailureReason.PROVIDER_ERROR;
        };
    }

    private static Completion completion(JsonNode payload) {
        JsonNode choice = payload.path("choices").path(0);
        requireFinished(choice.path("finish_reason").asString(""));
        JsonNode content = choice.path("message").path("content");
        StringBuilder reply = new StringBuilder();
        if (content.isString()) {
            reply.append(content.asString());
        } else if (content.isArray()) {
            for (JsonNode part : content) {
                if ("text".equals(part.path("type").asString("")) && part.path("text").isString()) {
                    reply.append(part.path("text").asString());
                }
            }
        }

        return completion(reply.toString(), payload.path("usage"));
    }

    static void requireFinished(String finishReason) {
        switch (finishReason) {
            case "stop" -> { }
            case "length" -> throw new Failure(FailureReason.INCOMPLETE_RESPONSE);
            case "content_filter" -> throw new Failure(FailureReason.PROVIDER_BLOCKED);
            default -> throw new Failure(FailureReason.INVALID_RESPONSE);
        }
    }

    static Completion completion(String text, JsonNode usage) {
        if (text.isBlank()) throw new Failure(FailureReason.INVALID_RESPONSE);
        return new Completion(text, tokens(usage.path("prompt_tokens")), tokens(usage.path("completion_tokens")));
    }

    private static Integer tokens(JsonNode count) {
        return count.isIntegralNumber() && count.canConvertToInt() && count.asInt() >= 0 ? count.asInt() : null;
    }
}
