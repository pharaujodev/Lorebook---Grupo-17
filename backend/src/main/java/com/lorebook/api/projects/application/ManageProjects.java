package com.lorebook.api.projects.application;

import com.lorebook.api.projects.domain.ContentValidation;
import com.lorebook.api.projects.domain.Project;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ManageProjects {

    private final ProjectRepository projects;

    public ManageProjects(ProjectRepository projects) {
        this.projects = projects;
    }

    public Project get(UUID ownerId, UUID projectId) {
        return projects.findByIdAndOwnerId(projectId, ownerId)
                .orElseThrow(ManageProjects::unavailable);
    }

    @Transactional
    public Project create(UUID ownerId, String title, String genre) {
        UUID id = projects.create(ownerId, ContentValidation.title(title), ContentValidation.genre(genre));
        return get(ownerId, id);
    }

    @Transactional
    public Project update(UUID ownerId, UUID id, String title, String genre) {
        boolean updated = projects.update(id, ownerId, ContentValidation.title(title), ContentValidation.genre(genre));
        if (!updated) throw unavailable();
        return get(ownerId, id);
    }

    public void delete(UUID ownerId, UUID id) {
        if (!projects.delete(id, ownerId)) throw unavailable();
    }

    private static ContentUnavailable unavailable() {
        return new ContentUnavailable("Obra indisponível para esta conta.");
    }
}
