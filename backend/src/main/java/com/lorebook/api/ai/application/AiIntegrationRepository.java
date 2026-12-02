package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.AiIntegration.Settings;
import java.util.UUID;

public interface AiIntegrationRepository {
    Settings read(boolean lock);
    void save(UUID actor, Settings settings);
    long recentRequestCount();
}
