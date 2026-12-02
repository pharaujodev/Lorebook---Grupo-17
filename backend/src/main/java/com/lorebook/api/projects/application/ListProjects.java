package com.lorebook.api.projects.application;

import com.lorebook.api.projects.domain.Project;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class ListProjects {

    private final ProjectRepository projects;

    public ListProjects(ProjectRepository projects) {
        this.projects = projects;
    }

    public List<Project> execute(UUID authenticatedOwnerId) {
        return projects.findByOwnerId(authenticatedOwnerId);
    }
}
