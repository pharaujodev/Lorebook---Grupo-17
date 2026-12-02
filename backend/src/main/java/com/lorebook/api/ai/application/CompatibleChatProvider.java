package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.WorkChat.Completion;
import com.lorebook.api.ai.domain.WorkChat.Message;
import java.util.List;
import java.util.function.Consumer;

public interface CompatibleChatProvider {
    boolean localAvailable();
    boolean requiresKey(String endpoint);
    String validateEndpoint(String endpoint);
    List<String> models(String endpoint, String key);
    Completion answer(String endpoint, String key, String model, List<Message> messages);

    default Completion answer(String endpoint, String key, String model, List<Message> messages, Consumer<String> onText) {
        return answer(endpoint, key, model, messages);
    }
}
