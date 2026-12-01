package com.lorebook.api.projects.domain;

import java.time.Instant;
import java.util.UUID;

public record Project(UUID id, String title, String genre, Instant updatedAt, int chapters, int progress) {
}
