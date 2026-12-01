package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.Credits.Grant;
import com.lorebook.api.ai.domain.Credits.Receipt;
import com.lorebook.api.ai.domain.Credits.Usage;
import com.lorebook.api.ai.domain.WorkChat.Completion;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CreditRepository {
    boolean lockAccount(UUID user);
    boolean accountActive(UUID user);
    void recoverExpired(UUID user);
    long balance(UUID user);
    List<Usage> usage(UUID user);

    Optional<Receipt> request(UUID id);
    boolean reserve(UUID id, UUID user, UUID project, String model, int credits);
    boolean charge(UUID id, Completion completion);
    void refund(UUID id, String reason);
    boolean hasPending(UUID user, UUID project);

    boolean grant(UUID actor, UUID user, Grant grant);
}
