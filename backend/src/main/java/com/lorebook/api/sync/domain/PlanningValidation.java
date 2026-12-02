package com.lorebook.api.sync.domain;

import com.lorebook.api.projects.domain.ContentValidation;
import com.lorebook.api.projects.domain.ContentValidation.InvalidContent;
import com.lorebook.api.sync.domain.ProjectSync.PlanningEntry;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public final class PlanningValidation {

    private static final Set<String> CATEGORIES = Set.of("Mundo", "Local", "Regra", "Evento", "Organização", "Outro");

    private PlanningValidation() {}

    public static List<PlanningEntry> normalize(List<PlanningEntry> entries) {
        if (entries == null) return null;
        var seen = new HashSet<String>();
        return entries.stream().map(entry -> {
            if (entry == null || entry.id() == null || entry.id().isBlank() || entry.id().length() > 150
                    || !seen.add(text(entry.id())) || entry.kind() == null) {
                throw new InvalidContent("Identificador de planejamento inválido ou repetido.");
            }
            String id = text(entry.id());
            String title = ContentValidation.title(entry.title());
            String description = text(entry.text());
            return switch (entry.kind()) {
                case "character" -> new PlanningEntry(id, entry.kind(), title, description,
                        text(entry.role()), text(entry.age()), text(entry.goal()), text(entry.conflict()), null);
                case "note" -> new PlanningEntry(id, entry.kind(), title, description, null, null, null, null, null);
                case "canon" -> {
                    if (entry.category() == null || !CATEGORIES.contains(entry.category())) {
                        throw new InvalidContent("Categoria inválida para a Bíblia da obra.");
                    }
                    yield new PlanningEntry(id, entry.kind(), title, description, null, null, null, null, entry.category());
                }
                default -> throw new InvalidContent("Tipo de planejamento inválido.");
            };
        }).toList();
    }

    private static String text(String input) {
        if (input == null) return "";
        if (input.indexOf(0) >= 0) throw new InvalidContent("Remova caracteres nulos do texto.");
        return input.strip();
    }
}
