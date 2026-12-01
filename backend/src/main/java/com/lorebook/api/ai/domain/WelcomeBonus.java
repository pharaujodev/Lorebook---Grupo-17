package com.lorebook.api.ai.domain;

public final class WelcomeBonus {
    private static final int CREDITS = 20;

    private WelcomeBonus() {}

    public static int forAccountCreation(boolean created) {
        return created ? CREDITS : 0;
    }
}
