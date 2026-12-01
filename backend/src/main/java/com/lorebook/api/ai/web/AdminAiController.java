package com.lorebook.api.ai.web;

import com.lorebook.api.ai.application.AiIntegrationService;
import com.lorebook.api.ai.application.CreditWallets;
import com.lorebook.api.ai.domain.AiIntegration;
import com.lorebook.api.ai.domain.AiIntegration.Update;
import com.lorebook.api.ai.domain.Credits.Grant;
import com.lorebook.api.ai.domain.Credits.Wallet;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
public class AdminAiController {
    private static final String USER_CREDITS = "/users/{userId}/credits";
    private final AiIntegrationService integration;
    private final CreditWallets wallets;

    public AdminAiController(AiIntegrationService integration, CreditWallets wallets) {
        this.integration = integration;
        this.wallets = wallets;
    }

    @GetMapping("/ai")
    AiIntegration integration() {
        return integration.status();
    }

    @PutMapping("/ai")
    AiIntegration update(@AuthenticationPrincipal Jwt admin, @RequestBody Update input) {
        return integration.update(UUID.fromString(admin.getSubject()), input);
    }

    @PostMapping("/ai/models")
    List<String> models(@RequestBody ModelsInput input) {
        return integration.discoverModels(input.endpoint(), input.key());
    }

    @GetMapping(USER_CREDITS)
    Wallet userCredits(@PathVariable UUID userId) {
        return wallets.forAdmin(userId);
    }

    @PostMapping(USER_CREDITS)
    Wallet grant(@AuthenticationPrincipal Jwt admin, @PathVariable UUID userId, @RequestBody GrantInput input) {
        return wallets.grant(UUID.fromString(admin.getSubject()), userId, new Grant(input.id(), input.credits(), input.reason()));
    }

    record GrantInput(UUID id, int credits, String reason) {}
    record ModelsInput(String endpoint, String key) {
        @Override
        public String toString() { return "AI models request"; }
    }
}
