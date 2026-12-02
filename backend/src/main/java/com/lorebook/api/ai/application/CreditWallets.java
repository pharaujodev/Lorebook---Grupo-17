package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.Credits.AuthorEntry;
import com.lorebook.api.ai.domain.Credits.AuthorWallet;
import com.lorebook.api.ai.domain.Credits.Grant;
import com.lorebook.api.ai.domain.Credits.Wallet;
import com.lorebook.api.ai.domain.AiProblem.Code;
import com.lorebook.api.ai.domain.AiProblem;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CreditWallets {
    private final CreditRepository credits;

    public CreditWallets(CreditRepository credits) {
        this.credits = credits;
    }

    @Transactional
    public AuthorWallet forAuthor(UUID user) {
        lockAccountAndRecover(user);
        var entries = credits.usage(user).stream()
                .map(entry -> new AuthorEntry(entry.id(), entry.kind(), entry.credits(), entry.createdAt(), entry.reason(),
                        entry.action(), entry.source()))
                .toList();
        return new AuthorWallet(credits.balance(user), entries);
    }

    @Transactional
    public Wallet forAdmin(UUID user) {
        lockAccountAndRecover(user);
        return wallet(user);
    }

    @Transactional
    public Wallet grant(UUID actor, UUID user, Grant grant) {
        lockAccountAndRecover(user);
        if (!credits.grant(actor, user, grant)) throw new AiProblem(Code.INVALID, "Essa concessão já foi registrada com outros dados.");
        return wallet(user);
    }

    void lockAccountAndRecover(UUID user) {
        if (!credits.lockAccount(user)) throw new AiProblem(Code.MISSING, "Conta indisponível.");
        credits.recoverExpired(user);
    }

    private Wallet wallet(UUID user) {
        return new Wallet(credits.balance(user), credits.usage(user));
    }
}
