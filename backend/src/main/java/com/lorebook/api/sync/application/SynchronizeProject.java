package com.lorebook.api.sync.application;

import com.lorebook.api.projects.application.ContentUnavailable;
import com.lorebook.api.projects.domain.ContentValidation;
import com.lorebook.api.projects.domain.ContentValidation.InvalidContent;
import com.lorebook.api.sync.domain.PlanningValidation;
import com.lorebook.api.sync.domain.ProjectSync.Chapter;
import com.lorebook.api.sync.domain.ProjectSync.Change;
import com.lorebook.api.sync.domain.ProjectSync.Head;
import com.lorebook.api.sync.domain.ProjectSync.Manuscript;
import com.lorebook.api.sync.domain.ProjectSync.Receipt;
import com.lorebook.api.sync.domain.ProjectSync.Snapshot;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SynchronizeProject {
    private final SyncRepository repository;

    public SynchronizeProject(SyncRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Snapshot read(UUID owner, UUID project, Long knownRevision) {
        Head head = repository.head(owner, project, false).orElseThrow(SynchronizeProject::unavailable);
        if (knownRevision != null && !head.deleted() && knownRevision == head.revision()) return null;
        return new Snapshot(head.revision(), head.deleted() ? null : repository.manuscript(project));
    }

    @Transactional
    public Receipt apply(UUID owner, UUID project, Change change) {
        if (change == null || change.operationId() == null || change.baseRevision() == null || change.baseRevision() < 0) {
            throw new InvalidContent("Operação de sincronização inválida.");
        }
        repository.lockAccount(owner);
        var previous = repository.receipt(owner, change.operationId());
        if (previous.isPresent()) {
            if (!previous.get().projectId().equals(project)) throw new InvalidContent("Operação já usada nesta conta.");
            return previous.get();
        }

        Manuscript incoming = normalize(change.manuscript());
        Head head = repository.head(owner, project, true).orElse(null);
        Receipt result;
        if (head == null) {
            if (change.baseRevision() != 0 || incoming == null) throw unavailable();
            if (!repository.createProject(owner, project, incoming)) throw unavailable();
            repository.replaceChapters(project, incoming);
            result = new Receipt(project, 1, false, false, null, null);
        } else if (head.deleted()) {
            result = incoming == null ? new Receipt(project, head.revision(), true, false, null, null)
                    : preserveConflict(owner, project, head, incoming);
        } else if (head.revision() != change.baseRevision()) {
            result = incoming == null ? new Receipt(project, head.revision(), false, true, null, null)
                    : preserveConflict(owner, project, head, incoming);
        } else if (incoming == null) {
            repository.deleteProject(owner, project);
            result = new Receipt(project, head.revision() + 1, true, false, null, null);
        } else {
            long revision = repository.updateProject(owner, project, incoming);
            repository.replaceChapters(project, incoming);
            result = new Receipt(project, revision, false, false, null, null);
        }
        repository.record(owner, change.operationId(), result);
        return result;
    }

    private Receipt preserveConflict(UUID owner, UUID project, Head head, Manuscript incoming) {
        UUID copy = UUID.randomUUID();
        var copied = new Manuscript(ContentValidation.conflictTitle(incoming.title()), incoming.genre(), incoming.chapters(), incoming.planning());
        if (!repository.createProject(owner, copy, copied)) throw new IllegalStateException("Falha ao criar obra de conflito.");
        repository.replaceChapters(copy, copied);
        return new Receipt(project, head.revision(), head.deleted(), true, copy, 1L);
    }

    private static Manuscript normalize(Manuscript manuscript) {
        if (manuscript == null) return null;
        if (manuscript.chapters() == null) throw new InvalidContent("Informe os capítulos da obra.");
        var keys = new HashSet<String>();
        var numbers = new HashSet<Integer>();
        var chapters = new ArrayList<Chapter>();
        for (Chapter chapter : manuscript.chapters()) {
            if (chapter == null || chapter.key() == null || chapter.key().isBlank() || chapter.key().length() > 150
                    || chapter.key().indexOf(0) >= 0 || chapter.number() < 1
                    || !keys.add(chapter.key()) || !numbers.add(chapter.number())) {
                throw new InvalidContent("Os capítulos precisam de identificadores e números distintos.");
            }
            var draft = ContentValidation.draft(chapter.title(), chapter.status(), chapter.content());
            chapters.add(new Chapter(chapter.key(), chapter.number(), draft.title(), draft.status(), draft.content()));
        }
        return new Manuscript(ContentValidation.title(manuscript.title()), ContentValidation.genre(manuscript.genre()), chapters,
                PlanningValidation.normalize(manuscript.planning()));
    }

    private static ContentUnavailable unavailable() {
        return new ContentUnavailable("Obra indisponível para sincronização nesta conta.");
    }
}
