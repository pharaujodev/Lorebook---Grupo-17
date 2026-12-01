package com.lorebook.api.ai.web;

import com.lorebook.api.ai.application.WorkChatService;
import com.lorebook.api.ai.domain.AiProblem;
import com.lorebook.api.ai.domain.AiProblem.Code;
import com.lorebook.api.ai.domain.WorkChat.Input;
import com.lorebook.api.ai.domain.WorkChat.View;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/projects/{projectId}/ai/chat")
public class WorkChatController {
    private static final byte[] EVENT_PREFIX = "data: ".getBytes(StandardCharsets.UTF_8);
    private static final byte[] EVENT_END = "\n\n".getBytes(StandardCharsets.UTF_8);
    private final WorkChatService chat;
    private final ObjectMapper json;

    public WorkChatController(WorkChatService chat, ObjectMapper json) {
        this.chat = chat;
        this.json = json;
    }

    @GetMapping
    View view(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId) {
        return chat.view(UUID.fromString(user.getSubject()), projectId);
    }

    @PostMapping
    View send(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId, @RequestBody ChatInput input) {
        return chat.send(UUID.fromString(user.getSubject()), projectId,
                input.toDomain());
    }

    @PostMapping(path = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    ResponseEntity<StreamingResponseBody> stream(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId,
                                                 @RequestBody ChatInput input, HttpServletResponse response) {
        UUID userId = UUID.fromString(user.getSubject());
        return ResponseEntity.ok()
                .contentType(MediaType.TEXT_EVENT_STREAM)
                .header(HttpHeaders.CACHE_CONTROL, "no-store, no-transform")
                .header("X-Accel-Buffering", "no")
                .body(output -> {
                    var writer = new ChatStreamWriter(output, response, json);
                    try {
                        View view = chat.send(userId, projectId, input.toDomain(), writer::delta);
                        writer.finish(new ResultFrame("result", view));
                    } catch (AiProblem problem) {
                        writer.finish(new ErrorFrame("error", problem.code(), problem.getMessage()));
                    }
                });
    }

    @DeleteMapping
    View clear(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId) {
        return chat.clear(UUID.fromString(user.getSubject()), projectId);
    }

    record ChatInput(UUID requestId, String question, String context, Boolean searchWork) {
        Input toDomain() {
            return new Input(requestId, question, context, Boolean.TRUE.equals(searchWork));
        }
    }
    record DeltaFrame(String type, String text) {}
    record ResultFrame(String type, View view) {}
    record ErrorFrame(String type, Code code, String message) {}

    private static final class ChatStreamWriter {
        private final OutputStream output;
        private final HttpServletResponse response;
        private final ObjectMapper json;
        private boolean finished;

        ChatStreamWriter(OutputStream output, HttpServletResponse response, ObjectMapper json) {
            this.output = output;
            this.response = response;
            this.json = json;
        }

        synchronized void delta(String text) {
            if (finished) return;
            try {
                write(new DeltaFrame("delta", text));
            } catch (IOException failure) {
                finished = true;
                throw new UncheckedIOException(failure);
            }
        }

        synchronized void finish(Object frame) throws IOException {
            if (finished) return;
            finished = true;
            write(frame);
        }

        private void write(Object frame) throws IOException {
            output.write(EVENT_PREFIX);
            output.write(json.writeValueAsBytes(frame));
            output.write(EVENT_END);
            response.flushBuffer();
        }
    }
}
