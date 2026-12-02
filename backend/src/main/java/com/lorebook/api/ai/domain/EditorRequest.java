package com.lorebook.api.ai.domain;

import com.lorebook.api.ai.domain.AiProblem.Code;
import java.util.UUID;

/**
 * Pedido de uma ação do editor. O app envia só a janela necessária: o trecho selecionado e um pouco
 * do texto antes e depois dele. Espaços e quebras de linha do manuscrito são preservados.
 */
public record EditorRequest(UUID requestId, EditorAction action, String chapterTitle, String before,
                            String selection, String after, String instruction) {
    public static final int MAX_SELECTION = 3000;
    public static final int MAX_BEFORE = 3000;
    public static final int MAX_AFTER = 1500;
    public static final int MAX_INSTRUCTION = 300;
    public static final int MAX_CHAPTER_TITLE = 80;

    public EditorRequest {
        chapterTitle = chapterTitle == null ? "" : chapterTitle.strip();
        before = before == null ? "" : before;
        selection = selection == null ? "" : selection;
        after = after == null ? "" : after;
        instruction = instruction == null ? "" : instruction.strip();
        if (requestId == null || action == null) throw invalid("Escolha uma ação de IA válida.");
        if (selection.length() > MAX_SELECTION) throw invalid("Selecione no máximo 3.000 caracteres.");
        if (before.length() > MAX_BEFORE || after.length() > MAX_AFTER || chapterTitle.length() > MAX_CHAPTER_TITLE) {
            throw invalid("O contexto enviado excede o limite.");
        }
        if (instruction.length() > MAX_INSTRUCTION) throw invalid("A instrução pode ter até 300 caracteres.");
        if (hasNull(chapterTitle, before, selection, after, instruction)) throw invalid("Remova caracteres nulos do texto.");
        if (action.needsSelection() && selection.isBlank()) throw invalid("Selecione um trecho do capítulo para esta ação.");
        if (before.isBlank() && selection.isBlank()) throw invalid("Escreva ou selecione um trecho antes de pedir à IA.");
    }

    private static boolean hasNull(String... values) {
        for (String value : values) if (value.indexOf(0) >= 0) return true;
        return false;
    }

    private static AiProblem invalid(String message) {
        return new AiProblem(Code.INVALID, message);
    }
}
