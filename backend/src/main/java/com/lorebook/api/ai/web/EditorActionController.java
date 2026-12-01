package com.lorebook.api.ai.web;

import com.lorebook.api.ai.application.EditorActionService;
import com.lorebook.api.ai.domain.AiProblem;
import com.lorebook.api.ai.domain.AiProblem.Code;
import com.lorebook.api.ai.domain.EditorAction;
import com.lorebook.api.ai.domain.EditorActionResult;
import com.lorebook.api.ai.domain.EditorRequest;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Ações de IA do editor: a obra vem do endereço e o autor, do token. */
@RestController
@RequestMapping("/api/projects/{projectId}/ai/actions")
public class EditorActionController {
    private final EditorActionService actions;

    public EditorActionController(EditorActionService actions) {
        this.actions = actions;
    }

    @PostMapping
    EditorActionResult run(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId,
                           @RequestBody ActionInput input) {
        return actions.run(UUID.fromString(user.getSubject()), projectId, input.toDomain());
    }

    record ActionInput(UUID requestId, String action, String chapterTitle, String before, String selection,
                       String after, String instruction) {
        EditorRequest toDomain() {
            EditorAction known = EditorAction.from(action)
                    .orElseThrow(() -> new AiProblem(Code.INVALID, "Escolha uma ação de IA válida."));
            return new EditorRequest(requestId, known, chapterTitle, before, selection, after, instruction);
        }
    }
}
