package com.lorebook.api.ai.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.lorebook.api.ai.application.WorkChatProvider.Failure;
import com.lorebook.api.ai.application.WorkChatProvider.FailureReason;
import com.lorebook.api.ai.domain.WorkChat.Completion;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Flow;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class GroqChatStreamTest {
    private final List<String> visible = new ArrayList<>();
    private final GroqChatStream stream = new GroqChatStream(new ObjectMapper(), visible::add, 4096);

    @BeforeEach
    void connect() {
        stream.onSubscribe(new Flow.Subscription() {
            @Override public void request(long count) {}
            @Override public void cancel() {}
        });
    }

    @Test
    void emitsOnlyVisibleTextAcrossNetworkBoundariesAndSettlesOnDone() {
        push("""
                data: {"choices":[{"delta":{"reasoning":"oculto"}}]}

                data: {"choices":[{"delta":{"content":"Olá"}}]}

                """);
        assertThat(visible).containsExactly("Olá");
        assertThat(stream.getBody().toCompletableFuture()).isNotDone();

        push("""
                data: {"choices":[{"delta":{"content":", autora!"},"finish_reason":"stop"}]}

                data: {"choices":[],"usage":{"prompt_tokens":40,"completion_tokens":10}}

                data: [DONE]

                """);
        stream.onComplete();
        assertThat(stream.getBody().toCompletableFuture().join()).isEqualTo(new Completion("Olá, autora!", 40, 10));
    }

    @Test
    void requiresCompleteGenerationBeforeReturningResult() {
        push("""
                data: {"choices":[{"delta":{"content":"Olá"},"finish_reason":"stop"}]}

                """);
        stream.onComplete();
        assertThatThrownBy(() -> stream.getBody().toCompletableFuture().join())
                .hasCauseInstanceOf(Failure.class).hasRootCauseMessage(FailureReason.INCOMPLETE_RESPONSE.name());
    }

    private void push(String events) {
        for (byte value : events.getBytes(StandardCharsets.UTF_8)) {
            stream.onNext(List.of(ByteBuffer.wrap(new byte[]{value})));
        }
    }
}
