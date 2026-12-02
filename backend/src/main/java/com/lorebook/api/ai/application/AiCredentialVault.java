package com.lorebook.api.ai.application;

public interface AiCredentialVault {
    boolean configured();
    String encrypt(String endpoint, String key);
    String decrypt(String endpoint, String encryptedKey);
}
