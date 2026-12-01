package com.lorebook.api.sync.web;

import com.lorebook.api.sync.application.SynchronizeProject;
import com.lorebook.api.sync.domain.ProjectSync.Change;
import com.lorebook.api.sync.domain.ProjectSync.Receipt;
import com.lorebook.api.sync.domain.ProjectSync.Snapshot;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping({"/api/sync/projects/{project}", "/api/sync/v2/projects/{project}"})
public class SyncController {
    private final SynchronizeProject service;

    public SyncController(SynchronizeProject service) {
        this.service = service;
    }

    @GetMapping
    ResponseEntity<Snapshot> read(@AuthenticationPrincipal Jwt token, @PathVariable UUID project,
            @RequestParam(required = false) Long knownRevision) {
        Snapshot snapshot = service.read(UUID.fromString(token.getSubject()), project, knownRevision);
        return snapshot == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(snapshot);
    }

    @PutMapping
    Receipt apply(@AuthenticationPrincipal Jwt token, @PathVariable UUID project, @RequestBody Change change) {
        return service.apply(UUID.fromString(token.getSubject()), project, change);
    }
}
