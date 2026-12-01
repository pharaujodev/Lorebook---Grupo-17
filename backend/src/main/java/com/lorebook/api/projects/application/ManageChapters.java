package com.lorebook.api.projects.application;

import com.lorebook.api.projects.domain.Chapter;
import com.lorebook.api.projects.domain.ChapterDraft;
import com.lorebook.api.projects.domain.ChapterSave;
import com.lorebook.api.projects.domain.ContentValidation;
import com.lorebook.api.projects.domain.ContentValidation.InvalidContent;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ManageChapters {

    private final ProjectRepository projects;
    private final ChapterRepository chapters;

    public ManageChapters(ProjectRepository projects, ChapterRepository chapters) {
        this.projects = projects;
        this.chapters = chapters;
    }

    public List<Chapter> list(UUID ownerId, UUID projectId) {
        requireProject(projects.exists(projectId, ownerId));
        return chapters.findByProjectId(projectId);
    }

    public Chapter get(UUID ownerId, UUID projectId, UUID chapterId) {
        requireProject(projects.exists(projectId, ownerId));
        return chapters.findByIdAndProjectId(chapterId, projectId).orElseThrow(ManageChapters::unavailable);
    }

    @Transactional
    public Chapter create(UUID ownerId, UUID projectId, String title) {
        String validatedTitle = ContentValidation.title(title);
        requireProject(projects.lock(projectId, ownerId));
        Chapter created = chapters.create(projectId, validatedTitle);
        projects.touch(projectId);
        return created;
    }

    @Transactional
    public ChapterSave save(UUID ownerId, UUID projectId, UUID chapterId, String title, String status, String content,
            Long expectedRevision, UUID operationId) {
        requireProject(projects.lock(projectId, ownerId));
        if (expectedRevision != null && (expectedRevision < 1 || operationId == null)) {
            throw new InvalidContent("Informe a revisão e o identificador da operação.");
        }
        if (operationId != null) {
            var previous = chapters.receipt(projectId, operationId);
            if (previous.isPresent()) {
                var receipt = previous.get();
                if (!receipt.chapterId().equals(chapterId)) throw new InvalidContent("Operação já usada nesta obra.");
                Chapter saved = chapters.findByIdAndProjectId(receipt.savedId(), projectId).orElseThrow(ManageChapters::unavailable);
                Chapter original = saved.id().equals(chapterId) ? null
                        : chapters.findByIdAndProjectId(chapterId, projectId).orElse(null);
                return new ChapterSave(saved, original);
            }
        }
        Chapter current = chapters.findByIdAndProjectId(chapterId, projectId).orElseThrow(ManageChapters::unavailable);
        ChapterDraft draft = ContentValidation.draft(title == null ? current.title() : title, status, content);
        boolean conflict = expectedRevision != null && current.revision() != expectedRevision;
        UUID target = chapterId;
        if (conflict) {
            String copyTitle = ContentValidation.conflictTitle(draft.title());
            draft = new ChapterDraft(copyTitle, draft.status(), draft.content(), draft.words());
            target = chapters.create(projectId, copyTitle).id();
        }
        Chapter saved = chapters.update(target, projectId, draft).orElseThrow(ManageChapters::unavailable);
        projects.touch(projectId);
        if (operationId != null) chapters.record(projectId, operationId, chapterId, saved.id());
        return new ChapterSave(saved, conflict ? current : null);
    }

    @Transactional
    public void delete(UUID ownerId, UUID projectId, UUID chapterId) {
        requireProject(projects.lock(projectId, ownerId));
        if (!chapters.delete(chapterId, projectId)) throw unavailable();
        projects.touch(projectId);
    }

    private static void requireProject(boolean available) {
        if (!available) throw new ContentUnavailable("Obra indisponível para esta conta.");
    }

    private static ContentUnavailable unavailable() {
        return new ContentUnavailable("Capítulo indisponível para esta obra.");
    }
}
