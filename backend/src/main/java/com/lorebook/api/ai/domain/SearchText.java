package com.lorebook.api.ai.domain;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/** Normalização compartilhada pela busca e pela ficha: minúsculas, sem acentos e separada em palavras. */
public final class SearchText {
    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern WORD = Pattern.compile("[\\p{L}\\p{N}]+");

    private SearchText() {}

    public static String normalize(String text) {
        if (text == null) return "";
        return MARKS.matcher(Normalizer.normalize(text.toLowerCase(Locale.ROOT), Normalizer.Form.NFD))
                .replaceAll("").strip();
    }

    /** Palavras de um texto já normalizado; apenas letras e números, seguros para to_tsquery. */
    public static List<String> words(String normalized) {
        var words = new ArrayList<String>();
        var matcher = WORD.matcher(normalized);
        while (matcher.find()) words.add(matcher.group());
        return words;
    }
}
