package com.lorebook.api.accounts.application;

import com.lorebook.api.accounts.domain.AccountSummary;
import com.lorebook.api.accounts.domain.DatabaseSummary;
import com.lorebook.api.accounts.domain.OnlineAccount;
import com.lorebook.api.accounts.domain.OnlineAccount.Status;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OnlineAccountRepository {

    Optional<OnlineAccount> find(UUID id);

    void createIfAbsent(UUID id, String email);

    List<AccountSummary> listSummaries();

    Optional<AccountSummary> findSummary(UUID id);

    boolean updateUserStatus(UUID id, Status status);

    DatabaseSummary diagnostics();
}
