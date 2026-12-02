package com.lorebook.api.accounts.web;

import com.lorebook.api.accounts.application.AdministerAccounts;
import com.lorebook.api.accounts.application.AdministerAccounts.AccountUnavailable;
import com.lorebook.api.accounts.application.AdministerAccounts.ProtectedAccount;
import com.lorebook.api.accounts.domain.AccountDetails;
import com.lorebook.api.accounts.domain.AccountSummary;
import com.lorebook.api.accounts.domain.DatabaseSummary;
import com.lorebook.api.accounts.domain.OnlineAccount.Status;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdministerAccounts admin;

    public AdminController(AdministerAccounts admin) {
        this.admin = admin;
    }

    @GetMapping("/users")
    public List<AccountSummary> list() {
        return admin.list();
    }

    @GetMapping("/users/{userId}")
    public AccountDetails detail(@PathVariable UUID userId) {
        return admin.detail(userId);
    }

    @PutMapping("/users/{userId}/status")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changeStatus(@AuthenticationPrincipal Jwt actor, @PathVariable UUID userId, @RequestBody StatusInput input) {
        if (input.status() == null) throw new InvalidStatus();
        admin.updateStatus(UUID.fromString(actor.getSubject()), userId, input.status());
    }

    @GetMapping("/diagnostics")
    public DatabaseSummary diagnostics() {
        return admin.diagnostics();
    }

    public record StatusInput(Status status) {
    }

    @ExceptionHandler(AccountUnavailable.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    ErrorBody unavailable() {
        return new ErrorBody("Usuário indisponível.");
    }

    @ExceptionHandler(ProtectedAccount.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    ErrorBody protectedAccount() {
        return new ErrorBody("Somente contas de usuário podem ser ativadas ou desativadas.");
    }

    @ExceptionHandler({InvalidStatus.class, HttpMessageNotReadableException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorBody invalidStatus() {
        return new ErrorBody("Status inválido.");
    }

    private static final class InvalidStatus extends RuntimeException {
    }

    record ErrorBody(String message) {
    }
}
