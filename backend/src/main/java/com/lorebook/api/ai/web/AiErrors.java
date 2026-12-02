package com.lorebook.api.ai.web;

import com.lorebook.api.ai.domain.AiProblem.Code;
import com.lorebook.api.ai.domain.AiProblem;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(assignableTypes = {WorkChatController.class, EditorActionController.class,
        CreditWalletController.class, CreditStoreController.class, AdminAiController.class})
class AiErrors {
    @ExceptionHandler(AiProblem.class)
    ResponseEntity<ErrorBody> problem(AiProblem problem) {
        HttpStatus status = switch (problem.code()) {
            case INVALID -> HttpStatus.BAD_REQUEST;
            case MISSING -> HttpStatus.NOT_FOUND;
            case NO_CONTEXT -> HttpStatus.UNPROCESSABLE_CONTENT;
            case BALANCE -> HttpStatus.PAYMENT_REQUIRED;
            case IN_PROGRESS, ALREADY_FINISHED -> HttpStatus.CONFLICT;
            case LIMIT -> HttpStatus.TOO_MANY_REQUESTS;
            case PAUSED, UNAVAILABLE -> HttpStatus.SERVICE_UNAVAILABLE;
        };
        return ResponseEntity.status(status).body(new ErrorBody(problem.code(), problem.getMessage()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ErrorBody> invalid() {
        return ResponseEntity.badRequest().body(new ErrorBody(Code.INVALID, "Confira os dados enviados."));
    }

    record ErrorBody(Code code, String message) {}
}
