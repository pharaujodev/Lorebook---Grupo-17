package com.lorebook.api.ai.domain;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Ficha compacta da obra enviada ao chat: título, personagens, Bíblia e sumário, dentro de um
 * orçamento fixo de caracteres. O que a pergunta cita entra completo; o resto entra em uma linha.
 * Notas só entram quando citadas, porque são rascunho e não fato da obra.
 */
public final class WorkBrief {
    public static final int MAX_CHARACTERS = 3000;
    static final int SUMMARY_LINE = 160;
    static final int FULL_ENTRY = 600;
    static final int MAX_CHAPTERS_LISTED = 40;
    private static final int MIN_NAME_WORD = 4;

    private WorkBrief() {}

    public record Work(String title, String genre, List<ChapterTitle> chapters, List<Entry> entries) {
        public Work {
            chapters = chapters == null ? List.of() : List.copyOf(chapters);
            entries = entries == null ? List.of() : List.copyOf(entries);
        }
    }

    public record ChapterTitle(int number, String title) {}

    /** Entrada de planejamento: kind é character, canon ou note. */
    public record Entry(String kind, String title, String text, String role, String goal, String conflict,
                        String category) {}

    /** Nomes de personagens e títulos da Bíblia, usados para ordenar buscas por evento. */
    public static List<String> names(Work work) {
        return work.entries().stream().filter(entry -> !isNote(entry)).map(Entry::title).toList();
    }

    /** Entradas cujo título (ou uma palavra marcante dele, como o primeiro nome) aparece na pergunta. */
    public static List<Entry> mentioned(Work work, String question) {
        String normalizedQuestion = " " + String.join(" ", SearchText.words(SearchText.normalize(question))) + " ";
        Set<String> questionWords = new HashSet<>(SearchText.words(normalizedQuestion));
        return work.entries().stream().filter(entry -> {
            List<String> titleWords = SearchText.words(SearchText.normalize(entry.title()));
            if (titleWords.isEmpty()) return false;
            if (normalizedQuestion.contains(" " + String.join(" ", titleWords) + " ")) return true;
            return titleWords.stream().anyMatch(word -> word.length() >= MIN_NAME_WORD
                    && !WorkContextQuery.IGNORED_WORDS.contains(word) && questionWords.contains(word));
        }).toList();
    }

    public static String render(Work work, String question) {
        var brief = new Budget(MAX_CHARACTERS);
        brief.add("FICHA DA OBRA (cadastro do autor: é planejamento, não prova de que algo aconteceu nos capítulos)");
        String genre = clean(work.genre());
        brief.add("Obra: " + clean(work.title()) + (genre.isEmpty() ? "" : " — gênero: " + genre));
        if (!work.chapters().isEmpty()) {
            ChapterTitle last = work.chapters().getLast();
            brief.add("Capítulos: " + work.chapters().size() + ". Último: " + last.number() + " — " + clean(last.title()));
        }

        List<Entry> cited = mentioned(work, question);
        if (!cited.isEmpty()) {
            brief.add("Citados na pergunta:");
            for (Entry entry : cited) brief.add("- " + cut(full(entry), FULL_ENTRY));
        }

        List<Entry> characters = others(work, cited, "character");
        if (!characters.isEmpty()) {
            brief.add("Personagens:");
            for (Entry entry : characters) {
                brief.addOrFallback("- " + cut(characterLine(entry), SUMMARY_LINE), "- " + clean(entry.title()));
            }
        }

        List<Entry> canon = others(work, cited, "canon");
        if (!canon.isEmpty()) {
            brief.add("Bíblia:");
            for (Entry entry : canon) {
                brief.addOrFallback("- " + cut(canonLine(entry), SUMMARY_LINE), "- " + clean(entry.title()));
            }
        }

        if (!work.chapters().isEmpty()) {
            brief.add("Sumário:");
            work.chapters().stream().limit(MAX_CHAPTERS_LISTED)
                    .forEach(chapter -> brief.add(chapter.number() + ". " + cut(clean(chapter.title()), 80)));
        }
        return brief.text();
    }

    private static List<Entry> others(Work work, List<Entry> cited, String kind) {
        return work.entries().stream().filter(entry -> kind.equals(entry.kind()) && !cited.contains(entry)).toList();
    }

    private static String full(Entry entry) {
        return switch (entry.kind()) {
            case "character" -> "Personagem: " + characterLine(entry)
                    + field("conflito", entry.conflict()) + field("descrição", entry.text());
            case "canon" -> "Bíblia — " + canonLine(entry);
            default -> "Nota (rascunho): " + clean(entry.title()) + field("texto", entry.text());
        };
    }

    private static String characterLine(Entry entry) {
        String role = clean(entry.role());
        return clean(entry.title()) + (role.isEmpty() ? "" : " (" + role + ")") + field("objetivo", entry.goal());
    }

    private static String canonLine(Entry entry) {
        String category = clean(entry.category());
        String text = clean(entry.text());
        return (category.isEmpty() ? "" : "[" + category + "] ") + clean(entry.title()) + (text.isEmpty() ? "" : ": " + text);
    }

    private static String field(String label, String value) {
        String text = clean(value);
        return text.isEmpty() ? "" : "; " + label + ": " + text;
    }

    private static boolean isNote(Entry entry) {
        return "note".equals(entry.kind());
    }

    /** Uma linha por item: quebras de linha do autor viram espaço, para a ficha manter o formato. */
    private static String clean(String value) {
        return value == null ? "" : value.replaceAll("\\s+", " ").strip();
    }

    private static String cut(String text, int limit) {
        return text.length() <= limit ? text : text.substring(0, limit - 1).stripTrailing() + "…";
    }

    private static final class Budget {
        private final int limit;
        private final List<String> lines = new ArrayList<>();
        private int used;

        Budget(int limit) {
            this.limit = limit;
        }

        boolean add(String line) {
            int cost = line.length() + (lines.isEmpty() ? 0 : 1);
            if (used + cost > limit) return false;
            lines.add(line);
            used += cost;
            return true;
        }

        void addOrFallback(String line, String fallback) {
            if (!add(line)) add(fallback);
        }

        String text() {
            return String.join("\n", lines);
        }
    }
}
