package com.lorebook.api.projects.application;

import com.lorebook.api.projects.domain.Project;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectRepository {

    List<Project> findByOwnerId(UUID ownerId);

    Optional<Project> findByIdAndOwnerId(UUID projectId, UUID ownerId);

    UUID create(UUID ownerId, String title, String genre);

    boolean update(UUID projectId, UUID ownerId, String title, String genre);

    boolean delete(UUID projectId, UUID ownerId);

    boolean exists(UUID projectId, UUID ownerId);

    boolean lock(UUID projectId, UUID ownerId);

    void touch(UUID projectId);
}
