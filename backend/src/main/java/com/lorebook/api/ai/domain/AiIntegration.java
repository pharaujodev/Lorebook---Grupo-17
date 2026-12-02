package com.lorebook.api.ai.domain;

import java.util.List;

public record AiIntegration(boolean enabled, boolean configured, String model, int requestLimit, long recentRequests,
                            String endpoint, boolean connectionEditingAvailable, boolean localAvailable, List<ModelOption> serverModels) {
    public record ModelOption(String id, String label) {}

    public record Settings(boolean enabled, String endpoint, String encryptedKey, String model, Integer requestLimit) {}

    public record Update(Boolean enabled, String endpoint, String key, String model, Integer requestLimit) {
        @Override
        public String toString() { return "AI settings update"; }
    }

    public record Target(String endpoint, String encryptedKey, String model, int requestLimit, boolean available) {}

    public static boolean validModel(String model) {
        return model != null && !model.isBlank() && model.length() <= 160
                && model.chars().noneMatch(Character::isISOControl);
    }
}
