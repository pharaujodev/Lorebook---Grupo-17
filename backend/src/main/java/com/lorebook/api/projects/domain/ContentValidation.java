package com.lorebook.api.projects.domain;

import java.util.Set;
import java.util.regex.Pattern;

public final class ContentValidation {

    private static final String SPACE = "[\\s\\p{Z}\\uFEFF]";
    private static final Pattern TRIM = Pattern.compile("^" + SPACE + "+|" + SPACE + "+$");
    private static final Pattern WORD_SEPARATOR = Pattern.compile(SPACE + "+");
    private static final Set<String> STATUSES = Set.of("Rascunho", "Revisão", "Concluído");

    private ContentValidation() {
    }

    public static String title(String value) {
        String title = trim(value);
        if (title.isEmpty()) throw new InvalidContent("Informe um título.");
        if (title.length() > 80) throw new InvalidContent("Use até 80 caracteres no título.");
        return title;
    }

    public static String conflictTitle(String title) {
        String suffix = " (conflito)";
        if (title.endsWith(suffix)) return title;
        int end = Math.min(title.length(), 80 - suffix.length());
        if (Character.isHighSurrogate(title.charAt(end - 1))) end--;
        return title.substring(0, end).stripTrailing() + suffix;
    }

    public static String genre(String value) {
        String genre = trim(value);
        if (genre.length() > 40) throw new InvalidContent("Use até 40 caracteres no gênero.");
        return genre;
    }

    public static ChapterDraft draft(String title, String status, String text) {
        if (status == null || !STATUSES.contains(status)) throw new InvalidContent("Status inválido.");
        if (text == null) throw new InvalidContent("Informe o conteúdo do capítulo.");
        rejectNullCharacter(text);
        String trimmedContent = trim(text);
        int words = trimmedContent.isEmpty() ? 0 : WORD_SEPARATOR.split(trimmedContent).length;
        return new ChapterDraft(title(title), status, text, words);
    }

    private static String trim(String value) {
        if (value == null) return "";
        rejectNullCharacter(value);
        return TRIM.matcher(value).replaceAll("");
    }

    private static void rejectNullCharacter(String text) {
        if (text.indexOf(0) >= 0) throw new InvalidContent("Remova caracteres nulos do texto.");
    }

    public static final class InvalidContent extends RuntimeException {
        public InvalidContent(String message) {
            super(message);
        }
    }
}
