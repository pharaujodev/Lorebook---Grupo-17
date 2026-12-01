package com.lorebook.api.ai.web;

import com.lorebook.api.ai.application.CreditWallets;
import com.lorebook.api.ai.domain.Credits.AuthorWallet;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class CreditWalletController {
    private final CreditWallets wallets;

    public CreditWalletController(CreditWallets wallets) {
        this.wallets = wallets;
    }

    @GetMapping("/api/credits")
    AuthorWallet credits(@AuthenticationPrincipal Jwt user) {
        return wallets.forAuthor(UUID.fromString(user.getSubject()));
    }
}
