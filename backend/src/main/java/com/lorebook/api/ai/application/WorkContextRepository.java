package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.WorkChat.Source;
import com.lorebook.api.ai.domain.WorkContextQuery;
import java.util.List;
import java.util.UUID;

public interface WorkContextRepository {
    List<Passage> find(UUID user, UUID project, WorkContextQuery query);

    record Passage(Source source, String text) {}
}
