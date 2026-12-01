package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.WorkChat.Turn;
import com.lorebook.api.ai.domain.WorkChat.Source;
import java.util.List;
import java.util.UUID;

public interface WorkChatRepository {
    void insertTurn(UUID id, UUID user, UUID project, String question, String reply, List<Source> sources);
    List<Turn> turns(UUID user, UUID project, int limit);
    void clearTurns(UUID user, UUID project);
}
