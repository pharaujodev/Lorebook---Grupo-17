package com.lorebook.api.ai.application;

import com.lorebook.api.ai.application.WorkChatProvider.Failure;
import com.lorebook.api.ai.application.WorkChatProvider.FailureReason;
import com.lorebook.api.ai.domain.AiIntegration.Target;
import com.lorebook.api.ai.domain.AiProblem;
import com.lorebook.api.ai.domain.AiProblem.Code;
import com.lorebook.api.ai.domain.Credits.Receipt;
import com.lorebook.api.ai.domain.EditorActionResult;
import com.lorebook.api.ai.domain.EditorPrompt;
import com.lorebook.api.ai.domain.EditorRequest;
import com.lorebook.api.ai.domain.EditorSuggestion;
import com.lorebook.api.ai.domain.WorkBrief;
import com.lorebook.api.ai.domain.WorkChat.Completion;
import com.lorebook.api.ai.domain.WorkChat.Message;
import com.lorebook.api.projects.application.ProjectRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Executa uma ação de IA do editor (reescrever, continuar...). Fluxo: reservar o crédito, chamar a IA,
 * validar a sugestão e cobrar; qualquer falha devolve o crédito. A sugestão volta para a prévia do app
 * e não é gravada no servidor.
 */
@Service
public class EditorActionService {
    private final ProjectRepository projects;
    private final CreditRepository credits;
    private final CreditWallets wallets;
    private final AiIntegrationService integration;
    private final AiChatGateway gateway;
    private final WorkContextRepository workContext;
    private final TransactionTemplate transactions;

    public EditorActionService(ProjectRepository projects, CreditRepository credits, CreditWallets wallets,
                               AiIntegrationService integration, AiChatGateway gateway,
                               WorkContextRepository workContext, TransactionTemplate transactions) {
        this.projects = projects;
        this.credits = credits;
        this.wallets = wallets;
        this.integration = integration;
        this.gateway = gateway;
        this.workContext = workContext;
        this.transactions = transactions;
    }

    public EditorActionResult run(UUID user, UUID project, EditorRequest request) {
        Reservation reservation = transactions.execute(tx -> reserve(user, project, request));
        String suggestion;
        Completion completion;
        try {
            completion = gateway.answer(reservation.target(), reservation.messages(), null);
            suggestion = EditorSuggestion.clean(completion == null ? null : completion.reply(), request)
                    .orElseThrow(() -> new Failure(FailureReason.INVALID_RESPONSE));
        } catch (RuntimeException failure) {
            FailureReason reason = failure instanceof Failure known ? known.reason() : FailureReason.PROVIDER_ERROR;
            refund(user, request.requestId(), reason.name());
            throw AiFailureMessages.problem(reason);
        }
        Long balance = transactions.execute(tx -> charge(user, project, request, completion));
        if (balance == null) {
            throw new AiProblem(Code.ALREADY_FINISHED, "A solicitação foi encerrada. Confira seu saldo e tente novamente.");
        }
        return new EditorActionResult(suggestion, balance, request.action().price());
    }

    private Reservation reserve(UUID user, UUID project, EditorRequest request) {
        Target target = integration.lockTarget();
        wallets.lockAccountAndRecover(user);
        if (!credits.accountActive(user)) throw new AiProblem(Code.MISSING, "Conta indisponível.");
        if (!projects.lock(project, user)) {
            throw new AiProblem(Code.MISSING, "Obra indisponível no servidor. Confira se ela já foi sincronizada.");
        }
        var previous = credits.request(request.requestId());
        if (previous.isPresent()) throw repeated(previous.get(), user, project);
        if (!target.available()) throw new AiProblem(Code.PAUSED, "A IA está pausada.");
        if (credits.hasPending(user, project)) {
            throw new AiProblem(Code.IN_PROGRESS, "Já há uma resposta de IA sendo gerada para esta obra. Aguarde.");
        }
        if (integration.atCapacity(target)) {
            throw new AiProblem(Code.LIMIT, "A IA atingiu o limite de uso das últimas 24 horas.");
        }
        int price = request.action().price();
        if (credits.balance(user) < price) {
            throw new AiProblem(Code.BALANCE, "Saldo insuficiente para esta ação. Solicite créditos à equipe do LoreBook.");
        }
        List<Message> messages = EditorPrompt.messages(request, brief(user, project, request));
        if (!credits.reserve(request.requestId(), user, project, target.model(), price, request.action().id())) {
            throw new AiProblem(Code.INVALID, "Identificador de solicitação inválido.");
        }
        return new Reservation(target, messages);
    }

    /** A ficha da obra prioriza o que aparece no trecho e no pedido do autor. */
    private String brief(UUID user, UUID project, EditorRequest request) {
        try {
            return workContext.work(user, project)
                    .map(work -> WorkBrief.render(work, request.selection() + "\n" + request.instruction()))
                    .orElse("");
        } catch (DataAccessException failure) {
            throw new AiProblem(Code.UNAVAILABLE, "Não foi possível ler a ficha da obra. Tente novamente.");
        }
    }

    private Long charge(UUID user, UUID project, EditorRequest request, Completion completion) {
        wallets.lockAccountAndRecover(user);
        if (!credits.accountActive(user)) {
            credits.refund(request.requestId(), "ACCOUNT_UNAVAILABLE");
            return null;
        }
        if (!projects.lock(project, user)) {
            credits.refund(request.requestId(), "PROJECT_UNAVAILABLE");
            return null;
        }
        if (!credits.charge(request.requestId(), completion)) return null;
        return credits.balance(user);
    }

    private void refund(UUID user, UUID requestId, String reason) {
        transactions.executeWithoutResult(tx -> {
            wallets.lockAccountAndRecover(user);
            credits.refund(requestId, reason);
        });
    }

    /** O mesmo identificador não gera duas cobranças; a sugestão não é guardada, então é preciso pedir outra. */
    private static AiProblem repeated(Receipt receipt, UUID user, UUID project) {
        if (!receipt.userId().equals(user) || !receipt.projectId().equals(project)) {
            return new AiProblem(Code.INVALID, "Identificador de solicitação inválido.");
        }
        return switch (receipt.status()) {
            case RESERVED -> new AiProblem(Code.IN_PROGRESS, "Esta sugestão ainda está sendo gerada. Aguarde.");
            case CHARGED, REFUNDED -> new AiProblem(Code.ALREADY_FINISHED,
                    "Esta solicitação já foi encerrada. Peça uma nova sugestão.");
        };
    }

    private record Reservation(Target target, List<Message> messages) {}
}
