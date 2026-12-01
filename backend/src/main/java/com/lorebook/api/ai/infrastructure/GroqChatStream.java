package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.WorkChatProvider.Failure;
import com.lorebook.api.ai.application.WorkChatProvider.FailureReason;
import com.lorebook.api.ai.domain.WorkChat;
import com.lorebook.api.ai.domain.WorkChat.Completion;
import java.io.ByteArrayOutputStream;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.Flow;
import java.util.function.Consumer;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.MissingNode;

final class GroqChatStream implements HttpResponse.BodySubscriber<Completion> {
    private final CompletableFuture<Completion> result = new CompletableFuture<>();
    private final ByteArrayOutputStream line = new ByteArrayOutputStream();
    private final StringBuilder reply = new StringBuilder();
    private final ObjectMapper json;
    private final Consumer<String> onText;
    private final int byteLimit;
    private Flow.Subscription subscription;
    private JsonNode usage = MissingNode.getInstance();
    private String finishReason;
    private Completion completion;
    private int receivedBytes;

    GroqChatStream(ObjectMapper json, Consumer<String> onText, int byteLimit) {
        this.json = json;
        this.onText = onText;
        this.byteLimit = byteLimit;
    }

    @Override
    public CompletionStage<Completion> getBody() {
        return result;
    }

    @Override
    public void onSubscribe(Flow.Subscription subscription) {
        this.subscription = subscription;
        subscription.request(1);
    }

    @Override
    public void onNext(List<ByteBuffer> buffers) {
        try {
            for (ByteBuffer buffer : buffers) {
                receivedBytes += buffer.remaining();
                if (receivedBytes > byteLimit) throw new Failure(FailureReason.INVALID_RESPONSE);
                while (buffer.hasRemaining() && completion == null) {
                    byte next = buffer.get();
                    if (next == '\n') {
                        String event = line.toString(StandardCharsets.UTF_8);
                        line.reset();
                        readLine(event);
                    } else {
                        line.write(next);
                    }
                }
            }
            subscription.request(1);
        } catch (JacksonException failure) {
            fail(new Failure(FailureReason.INVALID_RESPONSE));
        } catch (RuntimeException failure) {
            fail(failure);
        }
    }

    private void readLine(String line) {
        if (!line.startsWith("data:")) return;
        String data = line.substring(5).strip();
        if ("[DONE]".equals(data)) {
            if (finishReason == null) throw new Failure(FailureReason.INCOMPLETE_RESPONSE);
            OpenAiCompatibleChatProvider.requireFinished(finishReason);
            completion = OpenAiCompatibleChatProvider.completion(reply.toString(), usage);
            return;
        }
        JsonNode event = json.readTree(data);
        if (event == null || !event.isObject() || event.hasNonNull("error")) {
            throw new Failure(FailureReason.INVALID_RESPONSE);
        }
        JsonNode eventUsage = event.path("usage");
        if (!eventUsage.isObject()) eventUsage = event.path("x_groq").path("usage");
        if (eventUsage.isObject()) usage = eventUsage;

        JsonNode choice = event.path("choices").path(0);
        JsonNode content = choice.path("delta").path("content");
        if (content.isString()) {
            String fragment = content.asString();
            if (reply.length() + fragment.length() > WorkChat.MAX_REPLY || fragment.indexOf(0) >= 0) {
                throw new Failure(FailureReason.INVALID_RESPONSE);
            }
            reply.append(fragment);
            if (!fragment.isEmpty()) onText.accept(fragment);
        }
        JsonNode reason = choice.path("finish_reason");
        if (reason.isString()) finishReason = reason.asString();
    }

    private void fail(RuntimeException failure) {
        result.completeExceptionally(failure);
        subscription.cancel();
    }

    @Override
    public void onError(Throwable failure) {
        result.completeExceptionally(failure);
    }

    @Override
    public void onComplete() {
        if (completion == null) {
            result.completeExceptionally(new Failure(FailureReason.INCOMPLETE_RESPONSE));
        } else {
            result.complete(completion);
        }
    }
}
