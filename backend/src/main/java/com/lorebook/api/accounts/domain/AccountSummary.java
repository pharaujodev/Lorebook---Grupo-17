package com.lorebook.api.accounts.domain;

import com.lorebook.api.accounts.domain.OnlineAccount.Role;
import com.lorebook.api.accounts.domain.OnlineAccount.Status;
import java.util.UUID;

public record AccountSummary(UUID id, String name, String email, Role role, Status status, int projectCount) {
}
