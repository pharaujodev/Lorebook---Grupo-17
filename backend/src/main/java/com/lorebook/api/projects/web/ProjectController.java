package com.lorebook.api.projects.web;

import com.lorebook.api.projects.application.ListProjects;
import com.lorebook.api.projects.application.ManageProjects;
import com.lorebook.api.projects.domain.Project;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {

    private final ListProjects listProjects;
    private final ManageProjects projects;

    public ProjectController(ListProjects listProjects, ManageProjects projects) {
        this.listProjects = listProjects;
        this.projects = projects;
    }

    @GetMapping
    public List<Project> list(@AuthenticationPrincipal Jwt user) {
        return listProjects.execute(UUID.fromString(user.getSubject()));
    }

    @GetMapping("/{projectId}")
    public Project get(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId) {
        return projects.get(UUID.fromString(user.getSubject()), projectId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Project create(@AuthenticationPrincipal Jwt user, @RequestBody ProjectInput input) {
        return projects.create(UUID.fromString(user.getSubject()), input.title(), input.genre());
    }

    @PutMapping("/{projectId}")
    public Project update(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId, @RequestBody ProjectInput input) {
        return projects.update(UUID.fromString(user.getSubject()), projectId, input.title(), input.genre());
    }

    @DeleteMapping("/{projectId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt user, @PathVariable UUID projectId) {
        projects.delete(UUID.fromString(user.getSubject()), projectId);
    }

    public record ProjectInput(String title, String genre) {
    }
}
