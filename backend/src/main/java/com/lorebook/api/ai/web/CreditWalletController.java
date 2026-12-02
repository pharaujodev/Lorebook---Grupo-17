package com.lorebook.api.ai.web;

import com.lorebook.api.ai.application.CreditUsageReport;
import com.lorebook.api.ai.application.CreditWallets;
import com.lorebook.api.ai.domain.CreditUsageSummary;
import com.lorebook.api.ai.domain.Credits.AuthorWallet;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class CreditWalletController {
    private final CreditWallets wallets;
    private final CreditUsageReport usage;

    public CreditWalletController(CreditWallets wallets, CreditUsageReport usage) {
        this.wallets = wallets;
        this.usage = usage;
    }

    @GetMapping("/api/credits")
    AuthorWallet credits(@AuthenticationPrincipal Jwt user) {
        return wallets.forAuthor(UUID.fromString(user.getSubject()));
    }

    /** Consumo dos últimos 7 dias, para o gráfico do extrato. */
    @GetMapping("/api/credits/summary")
    CreditUsageSummary summary(@AuthenticationPrincipal Jwt user) {
        return usage.lastDays(UUID.fromString(user.getSubject()));
    }
}
