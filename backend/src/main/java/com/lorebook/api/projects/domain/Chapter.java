package com.lorebook.api.projects.domain;

import java.util.UUID;

public record Chapter(UUID id, int number, String title, String status, int words, String content, long revision) {
}
