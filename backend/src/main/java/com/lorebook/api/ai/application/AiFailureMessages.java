package com.lorebook.api.ai.application;

import com.lorebook.api.ai.application.WorkChatProvider.FailureReason;
import com.lorebook.api.ai.domain.AiProblem;
import com.lorebook.api.ai.domain.AiProblem.Code;

/** Traduz falhas do provedor de IA em mensagens seguras para o autor; usado pelo chat e pelas ações do editor. */
final class AiFailureMessages {
    private AiFailureMessages() {}

    static AiProblem problem(FailureReason reason) {
        String message = switch (reason) {
            case PROVIDER_AUTH -> "O provedor de IA recusou a chave de API. Avise o administrador.";
            case PROVIDER_ACCESS -> "O provedor de IA restringiu o acesso a esta chamada. Avise o administrador.";
            case PROVIDER_BILLING -> "O projeto de IA está com uma restrição de cobrança. Avise o administrador.";
            case PROVIDER_MODEL -> "O modelo configurado está indisponível. Avise o administrador.";
            case PROVIDER_REQUEST -> "O provedor de IA recusou os dados da solicitação.";
            case PROVIDER_LIMIT -> "A API de IA atingiu o limite de uso.";
            case PROVIDER_BLOCKED -> "O provedor de IA bloqueou esta geração. Revise a mensagem ou o contexto anexado.";
            case PROVIDER_NETWORK, PROVIDER_TLS -> "O Spring Boot não conseguiu se conectar ao provedor de IA.";
            case TIMEOUT -> "A API de IA demorou para responder. Tente novamente.";
            case INCOMPLETE_RESPONSE -> "A API de IA interrompeu a resposta. Tente pedir uma resposta mais curta.";
            case INVALID_RESPONSE -> "A API de IA retornou uma resposta sem texto utilizável.";
            case INTERRUPTED, PROVIDER_ERROR -> "A IA não conseguiu responder.";
        };
        return new AiProblem(reason == FailureReason.PROVIDER_LIMIT ? Code.LIMIT : Code.UNAVAILABLE,
                message + " Seu crédito foi devolvido.");
    }
}
