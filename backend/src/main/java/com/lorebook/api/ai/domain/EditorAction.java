package com.lorebook.api.ai.domain;

import java.util.Arrays;
import java.util.Optional;

/** Catálogo das ações de IA do editor: identificador da API, preço em créditos e se exige trecho selecionado. */
public enum EditorAction {
    REWRITE("rewrite", 1, true),
    CONTINUE("continue", 2, false),
    IMPROVE_DIALOGUE("improve-dialogue", 1, true),
    INTENSIFY_EMOTION("intensify-emotion", 1, true);

    private final String id;
    private final int price;
    private final boolean needsSelection;

    EditorAction(String id, int price, boolean needsSelection) {
        this.id = id;
        this.price = price;
        this.needsSelection = needsSelection;
    }

    public String id() {
        return id;
    }

    public int price() {
        return price;
    }

    public boolean needsSelection() {
        return needsSelection;
    }

    public static Optional<EditorAction> from(String id) {
        return Arrays.stream(values()).filter(action -> action.id.equals(id)).findFirst();
    }
}
