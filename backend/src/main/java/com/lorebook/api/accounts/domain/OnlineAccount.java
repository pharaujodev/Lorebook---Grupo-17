package com.lorebook.api.accounts.domain;

import java.util.UUID;

public record OnlineAccount(UUID id, String name, String email, Role role, Status status) {

    public enum Role { ADMIN, USER }

    public enum Status { ACTIVE, DISABLED }
}
