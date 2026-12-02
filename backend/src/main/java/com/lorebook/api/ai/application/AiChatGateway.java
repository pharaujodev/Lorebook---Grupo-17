package com.lorebook.api.ai.application;

import com.lorebook.api.ai.application.WorkChatProvider.Failure;
import com.lorebook.api.ai.application.WorkChatProvider.FailureReason;
import com.lorebook.api.ai.domain.AiIntegration.ModelOption;
import com.lorebook.api.ai.domain.AiIntegration.Target;
import com.lorebook.api.ai.domain.AiProblem;
import com.lorebook.api.ai.domain.WorkChat.Completion;
import com.lorebook.api.ai.domain.WorkChat.Message;
import java.util.List;
import java.util.function.Consumer;
import org.springframework.stereotype.Service;

@Service
class AiChatGateway {
    private final WorkChatProvider server;
    private final CompatibleChatProvider compatible;
    private final AiCredentialVault vault;

    AiChatGateway(WorkChatProvider server, CompatibleChatProvider compatible, AiCredentialVault vault) {
        this.server = server;
        this.compatible = compatible;
        this.vault = vault;
    }

    boolean configured(String endpoint, String encryptedKey) {
        if (endpoint == null) return server.configured();
        try {
            validateEndpoint(endpoint);
            return !requiresKey(endpoint) || vault.configured() && encryptedKey != null;
        } catch (AiProblem failure) {
            return false;
        }
    }

    boolean connectionEditingAvailable() {
        return vault.configured();
    }

    boolean localAvailable() {
        return compatible.localAvailable();
    }

    boolean requiresKey(String endpoint) {
        return compatible.requiresKey(endpoint);
    }

    String defaultModel() {
        return server.model();
    }

    List<ModelOption> serverModels() {
        return server.models();
    }

    String validateEndpoint(String endpoint) {
        return compatible.validateEndpoint(endpoint);
    }

    String storeKey(String endpoint, String key) {
        return vault.encrypt(endpoint, key);
    }

    List<String> discover(String endpoint, String key, String encryptedKey) {
        return compatible.models(endpoint, key != null || !requiresKey(endpoint) ? key : loadKey(endpoint, encryptedKey));
    }

    Completion answer(Target target, List<Message> messages, Consumer<String> onText) {
        if (target.endpoint() == null) return server.answer(target.model(), messages);
        String key = requiresKey(target.endpoint()) ? loadKey(target.endpoint(), target.encryptedKey()) : null;
        return compatible.answer(target.endpoint(), key, target.model(), messages, onText);
    }

    private String loadKey(String endpoint, String encryptedKey) {
        try {
            return vault.decrypt(endpoint, encryptedKey);
        } catch (IllegalStateException failure) {
            throw new Failure(FailureReason.PROVIDER_AUTH);
        }
    }
}
