package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.AiIntegration.ModelOption;
import com.lorebook.api.ai.domain.WorkChat.Completion;
import com.lorebook.api.ai.domain.WorkChat.Message;
import java.util.List;

public interface WorkChatProvider {
    boolean configured();
    String model();
    List<ModelOption> models();
    Completion answer(String model, List<Message> messages);

    enum FailureReason {
        PROVIDER_AUTH, PROVIDER_ACCESS, PROVIDER_BILLING, PROVIDER_MODEL, PROVIDER_REQUEST, PROVIDER_LIMIT,
        PROVIDER_BLOCKED, PROVIDER_NETWORK, PROVIDER_TLS, PROVIDER_ERROR, INVALID_RESPONSE, INCOMPLETE_RESPONSE, TIMEOUT, INTERRUPTED
    }

    final class Failure extends RuntimeException {
        private final FailureReason reason;

        public Failure(FailureReason reason) {
            super(reason.name());
            this.reason = reason;
        }

        public FailureReason reason() {
            return reason;
        }
    }
}
