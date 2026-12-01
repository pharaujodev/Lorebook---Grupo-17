package com.lorebook.api.accounts.web;

import com.lorebook.api.accounts.application.OnlineAccounts;
import com.lorebook.api.accounts.domain.OnlineAccount;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AccountController {

    private final OnlineAccounts accounts;

    public AccountController(OnlineAccounts accounts) {
        this.accounts = accounts;
    }

    @GetMapping("/api/me")
    public OnlineAccount me(@AuthenticationPrincipal Jwt user) {
        return accounts.get(UUID.fromString(user.getSubject()));
    }
}
