package com.lorebook.api.sync.application;

import com.lorebook.api.sync.domain.ProjectSync.Head;
import com.lorebook.api.sync.domain.ProjectSync.Manuscript;
import com.lorebook.api.sync.domain.ProjectSync.Receipt;
import java.util.Optional;
import java.util.UUID;

public interface SyncRepository {
    void lockAccount(UUID owner);
    Optional<Head> head(UUID owner, UUID project, boolean lock);
    Optional<Receipt> receipt(UUID owner, UUID operation);
    void record(UUID owner, UUID operation, Receipt receipt);
    Manuscript manuscript(UUID project);
    boolean createProject(UUID owner, UUID project, Manuscript manuscript);
    long updateProject(UUID owner, UUID project, Manuscript manuscript);
    void replaceChapters(UUID project, Manuscript manuscript);
    void deleteProject(UUID owner, UUID project);
}
