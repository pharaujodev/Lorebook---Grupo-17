package com.lorebook.api.accounts.application;

import com.lorebook.api.accounts.domain.AccountDetails;
import com.lorebook.api.accounts.domain.AccountSummary;
import com.lorebook.api.accounts.domain.DatabaseSummary;
import com.lorebook.api.accounts.domain.OnlineAccount.Status;
import com.lorebook.api.projects.application.ProjectRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class AdministerAccounts {

    private final OnlineAccountRepository accounts;
    private final ProjectRepository projects;

    public AdministerAccounts(OnlineAccountRepository accounts, ProjectRepository projects) {
        this.accounts = accounts;
        this.projects = projects;
    }

    public List<AccountSummary> list() {
        return accounts.listSummaries();
    }

    public AccountDetails detail(UUID id) {
        var user = accounts.findSummary(id).orElseThrow(AccountUnavailable::new);
        return new AccountDetails(user, projects.findByOwnerId(id));
    }

    public void updateStatus(UUID actorId, UUID targetId, Status status) {
        if (actorId.equals(targetId)) throw new ProtectedAccount();
        if (accounts.updateUserStatus(targetId, status)) return;
        if (accounts.find(targetId).isEmpty()) throw new AccountUnavailable();
        throw new ProtectedAccount();
    }

    public DatabaseSummary diagnostics() {
        return accounts.diagnostics();
    }

    public static final class AccountUnavailable extends RuntimeException {
    }

    public static final class ProtectedAccount extends RuntimeException {
    }
}
