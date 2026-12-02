package com.lorebook.api.ai.web;

import com.lorebook.api.ai.application.CreditStore;
import com.lorebook.api.ai.domain.AiProblem;
import com.lorebook.api.ai.domain.AiProblem.Code;
import com.lorebook.api.ai.domain.CreditPurchase.Input;
import com.lorebook.api.ai.domain.CreditPurchase.Package;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class CreditStoreController {
    private final CreditStore store;

    CreditStoreController(CreditStore store) {
        this.store = store;
    }

    @GetMapping("/api/credits/packages")
    CreditStore.Catalog packages() {
        return store.catalog();
    }

    @PostMapping("/api/credits/orders")
    CreditStore.View create(@AuthenticationPrincipal Jwt user, @RequestBody CreateOrder input) {
        return store.submit(UUID.fromString(user.getSubject()), new Input(input.orderId(), input.packageCode(), input.simulateDecline()));
    }

    @GetMapping("/api/credits/orders/{id}")
    CreditStore.View view(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        return store.view(UUID.fromString(user.getSubject()), id);
    }

    @GetMapping("/api/admin/credits/packages")
    List<Package> allPackages() {
        return store.allPackages();
    }

    @PutMapping("/api/admin/credits/packages/{code}")
    Package updatePackage(@PathVariable String code, @RequestBody PackageUpdate input) {
        if (input.active() == null) throw new AiProblem(Code.INVALID, "Informe se o pacote está ativo.");
        return store.changePackage(code, input.active());
    }

    record CreateOrder(UUID orderId, String packageCode, Boolean simulateDecline) {}
    record PackageUpdate(Boolean active) {}
}
