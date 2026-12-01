package com.lorebook.api.sync.domain;

import java.util.List;
import java.util.UUID;

public final class ProjectSync {
    private ProjectSync() {}

    public record Chapter(String key, int number, String title, String status, String content) {}
    public record PlanningEntry(String id, String kind, String title, String text, String role, String age,
            String goal, String conflict, String category) {}
    public record Manuscript(String title, String genre, List<Chapter> chapters, List<PlanningEntry> planning) {}
    public record Snapshot(long revision, Manuscript manuscript) {}
    public record Change(UUID operationId, Long baseRevision, Manuscript manuscript) {}
    public record Receipt(UUID projectId, long revision, boolean deleted, boolean conflict, UUID copyId, Long copyRevision) {}
    public record Head(long revision, boolean deleted) {}
}
