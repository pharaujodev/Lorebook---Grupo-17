package com.lorebook.api.accounts.application;

import com.lorebook.api.accounts.domain.OnlineAccount;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class OnlineAccounts {

    private final OnlineAccountRepository accounts;

    public OnlineAccounts(OnlineAccountRepository accounts) {
        this.accounts = accounts;
    }

    public OnlineAccount resolve(UUID id, String email) {
        return accounts.find(id).orElseGet(() -> {
            accounts.createIfAbsent(id, email == null ? "" : email);
            return get(id);
        });
    }

    public OnlineAccount get(UUID id) {
        return accounts.find(id).orElseThrow();
    }
}
