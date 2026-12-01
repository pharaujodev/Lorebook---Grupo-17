package com.lorebook.api.ai.domain;

public final class AiProblem extends RuntimeException {
    public enum Code { INVALID, MISSING, NO_CONTEXT, BALANCE, PAUSED, LIMIT, IN_PROGRESS, ALREADY_FINISHED, UNAVAILABLE }

    private final Code code;

    public AiProblem(Code code, String message) {
        super(message);
        this.code = code;
    }

    public Code code() {
        return code;
    }
}
