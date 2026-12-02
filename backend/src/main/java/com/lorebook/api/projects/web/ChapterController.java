package com.lorebook.api.projects.web;

import com.lorebook.api.projects.application.ManageChapters;
import com.lorebook.api.projects.domain.Chapter;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects/{projectId}/chapters")
public class ChapterController {

    private final ManageChapters chapters;

    public ChapterController(ManageChapters chapters) {
        this.chapters = chapters;
    }

    @GetMapping
    public List<Chapter> list(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId) {
        return chapters.list(UUID.fromString(user.getSubject()), projectId);
    }

    @GetMapping("/{chapterId}")
    public Chapter get(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId, @PathVariable UUID chapterId) {
        return chapters.get(UUID.fromString(user.getSubject()), projectId, chapterId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Chapter create(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId, @RequestBody NewChapter input) {
        return chapters.create(UUID.fromString(user.getSubject()), projectId, input.title());
    }

    @PutMapping("/{chapterId}")
    public SavedChapter save(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId, @PathVariable UUID chapterId,
            @RequestBody SaveChapter input) {
        var result = chapters.save(UUID.fromString(user.getSubject()), projectId, chapterId, input.title(), input.status(),
                input.content(), input.expectedRevision(), input.operationId());
        var chapter = result.chapter();
        return new SavedChapter(chapter.id(), chapter.number(), chapter.title(), chapter.status(), chapter.words(),
                chapter.content(), chapter.revision(), result.original());
    }

    @DeleteMapping("/{chapterId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId, @PathVariable UUID chapterId) {
        chapters.delete(UUID.fromString(user.getSubject()), projectId, chapterId);
    }

    public record NewChapter(String title) {
    }

    public record SavedChapter(UUID id, int number, String title, String status, int words, String content,
            long revision, Chapter original) {
    }

    public record SaveChapter(String title, String status, String content, Long expectedRevision, UUID operationId) {
    }
}
