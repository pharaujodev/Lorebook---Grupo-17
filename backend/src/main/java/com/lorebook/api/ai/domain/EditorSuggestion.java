package com.lorebook.api.ai.domain;

import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Limpa e valida a resposta da IA antes da prévia. Remove embalagens comuns (cercas de Markdown,
 * frases como "Aqui está o trecho:", aspas em volta) e recusa respostas vazias ou grandes demais.
 */
public final class EditorSuggestion {
    static final int CONTINUE_LIMIT = 4000;
    static final int MIN_SELECTION_LIMIT = 1200;
    static final int MAX_LIMIT = 9000;
    private static final Pattern FENCE = Pattern.compile("^```[\\p{L}]*\\R([\\s\\S]*?)\\R?```$");
    private static final Pattern PREAMBLE = Pattern.compile(
            "^(aqui est[aá]|claro|segue|eis|certo|pronto|vers[aã]o|trecho|texto|continua[cç][aã]o)[^\\n]{0,80}:\\s*\\R+",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private EditorSuggestion() {}

    /** Texto pronto para a prévia, ou vazio se a resposta não puder ser usada. */
    public static Optional<String> clean(String reply, EditorRequest request) {
        if (reply == null || reply.indexOf(0) >= 0) return Optional.empty();
        String text = reply.strip();
        var fence = FENCE.matcher(text);
        if (fence.matches()) text = fence.group(1).strip();
        text = PREAMBLE.matcher(text).replaceFirst("").strip();
        text = unquote(text);
        if (text.isEmpty() || text.length() > limit(request)) return Optional.empty();
        return Optional.of(text);
    }

    static int limit(EditorRequest request) {
        if (request.action() == EditorAction.CONTINUE) return CONTINUE_LIMIT;
        return Math.min(MAX_LIMIT, Math.max(MIN_SELECTION_LIMIT, request.selection().length() * 3));
    }

    /** Tira aspas que envolvem a resposta inteira; aspas de falas dentro do texto ficam. */
    private static String unquote(String text) {
        if (text.length() < 2) return text;
        char first = text.charAt(0);
        char last = text.charAt(text.length() - 1);
        String inner = text.substring(1, text.length() - 1);
        boolean straight = first == '"' && last == '"' && inner.indexOf('"') < 0;
        boolean curly = first == '“' && last == '”' && inner.indexOf('“') < 0 && inner.indexOf('”') < 0;
        boolean guillemets = first == '«' && last == '»' && inner.indexOf('«') < 0;
        return straight || curly || guillemets ? inner.strip() : text;
    }
}
