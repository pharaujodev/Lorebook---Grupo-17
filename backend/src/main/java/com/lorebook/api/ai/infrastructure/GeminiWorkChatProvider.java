package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.WorkChatProvider;
import com.lorebook.api.ai.domain.AiIntegration.ModelOption;
import com.lorebook.api.ai.domain.WorkChat.Completion;
import com.lorebook.api.ai.domain.WorkChat.Message;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import javax.net.ssl.SSLException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@Component
public class GeminiWorkChatProvider implements WorkChatProvider {
    private static final Logger LOG = LoggerFactory.getLogger(GeminiWorkChatProvider.class);
    private static final int RESPONSE_SECONDS = 35;

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
    private final ObjectMapper json;
    private final GeminiChatResponse responses;
    private final String apiKey;
    private final String model;

    public GeminiWorkChatProvider(ObjectMapper json, @Value("${lorebook.ai.gemini-api-key}") String apiKey,
                                   @Value("${lorebook.ai.gemini-model}") String model) {
        this.json = json;
        this.responses = new GeminiChatResponse(json);
        this.apiKey = apiKey.strip();
        this.model = model.strip();
        if (!this.model.matches("gemini-[0-9][a-z0-9.-]*")) {
            throw new IllegalArgumentException("LOREBOOK_GEMINI_MODEL precisa ser o identificador de um modelo Gemini.");
        }
    }

    @Override
    public boolean configured() {
        return !apiKey.isEmpty();
    }

    @Override
    public String model() {
        return model;
    }

    @Override
    public List<ModelOption> models() {
        var options = new ArrayList<>(List.of(new ModelOption("gemini-3.5-flash-lite", "Rápido"),
                new ModelOption("gemini-3.8-flash", "Avançado")));
        if (options.stream().noneMatch(option -> option.id().equals(model))) {
            options.add(new ModelOption(model, "Modelo definido no servidor"));
        }
        return List.copyOf(options);
    }

    @Override
    public Completion answer(String selectedModel, List<Message> messages) {
        if (models().stream().noneMatch(option -> option.id().equals(selectedModel))) {
            throw new Failure(FailureReason.PROVIDER_MODEL);
        }
        try {
            URI endpoint = URI.create("https://generativelanguage.googleapis.com/v1beta/models/" + selectedModel + ":generateContent");
            String body = json.writeValueAsString(payload(messages));
            var request = HttpRequest.newBuilder(endpoint)
                    .timeout(Duration.ofSeconds(RESPONSE_SECONDS))
                    .header("x-goog-api-key", apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body)).build();
            var response = exchange(request);
            try {
                return responses.read(response.statusCode(), response.body());
            } catch (Failure failure) {
                LOG.warn("Falha na API Gemini (HTTP {}, {}).", response.statusCode(), failure.reason());
                throw failure;
            }
        } catch (Failure failure) {
            throw failure;
        } catch (RuntimeException error) {
            LOG.warn("Falha ao preparar ou ler a chamada do Gemini ({}).", error.getClass().getSimpleName());
            throw new Failure(FailureReason.PROVIDER_ERROR);
        }
    }

    private static Map<String, Object> payload(List<Message> messages) {
        var systemParts = new ArrayList<Map<String, String>>();
        var contents = new ArrayList<Map<String, Object>>();
        for (Message message : messages) {
            var part = Map.of("text", message.content());
            switch (message.role()) {
                case "system" -> systemParts.add(part);
                case "user" -> contents.add(Map.of("role", "user", "parts", List.of(part)));
                case "assistant" -> contents.add(Map.of("role", "model", "parts", List.of(part)));
                default -> throw new Failure(FailureReason.PROVIDER_REQUEST);
            }
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        if (!systemParts.isEmpty()) payload.put("systemInstruction", Map.of("parts", systemParts));
        payload.put("contents", contents);
        payload.put("generationConfig", Map.of("maxOutputTokens", 1000));
        return payload;
    }

    private HttpResponse<String> exchange(HttpRequest request) {
        var response = http.sendAsync(request, HttpResponse.BodyHandlers.ofString());
        try {
            return response.get(RESPONSE_SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {
            response.cancel(true);
            Thread.currentThread().interrupt();
            throw new Failure(FailureReason.INTERRUPTED);
        } catch (TimeoutException ignored) {
            response.cancel(true);
            throw new Failure(FailureReason.TIMEOUT);
        } catch (ExecutionException error) {
            Throwable cause = error.getCause();
            FailureReason reason = cause instanceof HttpTimeoutException ? FailureReason.TIMEOUT
                    : cause instanceof SSLException ? FailureReason.PROVIDER_TLS : FailureReason.PROVIDER_NETWORK;
            LOG.warn("Falha de conexão com a API Gemini ({}).", reason);
            throw new Failure(reason);
        }
    }
}
