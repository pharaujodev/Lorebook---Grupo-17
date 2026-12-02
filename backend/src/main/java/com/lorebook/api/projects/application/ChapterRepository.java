package com.lorebook.api.projects.application;

import com.lorebook.api.projects.domain.Chapter;
import com.lorebook.api.projects.domain.ChapterDraft;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChapterRepository {

    List<Chapter> findByProjectId(UUID projectId);

    Optional<Chapter> findByIdAndProjectId(UUID chapterId, UUID projectId);

    Chapter create(UUID projectId, String title);

    Optional<Chapter> update(UUID chapterId, UUID projectId, ChapterDraft draft);

    boolean delete(UUID chapterId, UUID projectId);

    Optional<SaveReceipt> receipt(UUID projectId, UUID operationId);

    void record(UUID projectId, UUID operationId, UUID chapterId, UUID savedId);

    record SaveReceipt(UUID chapterId, UUID savedId) {}
}
