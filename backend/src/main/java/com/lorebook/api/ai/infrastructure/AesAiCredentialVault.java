package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.AiCredentialVault;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class AesAiCredentialVault implements AiCredentialVault {
    private static final int IV_SIZE = 12;
    private static final int TAG_BITS = 128;

    private final SecretKeySpec key;
    private final SecureRandom random = new SecureRandom();

    AesAiCredentialVault(@Value("${lorebook.ai.config-key}") String configKey) {
        this.key = configKey.isBlank() ? null : parse(configKey.strip());
    }

    @Override
    public boolean configured() {
        return key != null;
    }

    @Override
    public String encrypt(String endpoint, String secret) {
        byte[] iv = new byte[IV_SIZE];
        random.nextBytes(iv);
        byte[] encrypted = crypt(Cipher.ENCRYPT_MODE, endpoint, iv, secret.getBytes(StandardCharsets.UTF_8));
        return Base64.getEncoder().encodeToString(ByteBuffer.allocate(iv.length + encrypted.length).put(iv).put(encrypted).array());
    }

    @Override
    public String decrypt(String endpoint, String ciphertext) {
        if (ciphertext == null) throw new IllegalStateException("Credencial ausente.");
        byte[] stored;
        try {
            stored = Base64.getDecoder().decode(ciphertext);
        } catch (IllegalArgumentException failure) {
            throw new IllegalStateException("Credencial inválida.");
        }
        if (stored.length <= IV_SIZE + TAG_BITS / 8) throw new IllegalStateException("Credencial inválida.");
        ByteBuffer bytes = ByteBuffer.wrap(stored);
        byte[] iv = new byte[IV_SIZE];
        bytes.get(iv);
        byte[] encrypted = new byte[bytes.remaining()];
        bytes.get(encrypted);
        return new String(crypt(Cipher.DECRYPT_MODE, endpoint, iv, encrypted), StandardCharsets.UTF_8);
    }

    private byte[] crypt(int mode, String endpoint, byte[] iv, byte[] input) {
        if (key == null) throw new IllegalStateException("Chave de proteção ausente.");
        try {
            var cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(mode, key, new GCMParameterSpec(TAG_BITS, iv));
            cipher.updateAAD(endpoint.getBytes(StandardCharsets.UTF_8));
            return cipher.doFinal(input);
        } catch (GeneralSecurityException failure) {
            throw new IllegalStateException("Não foi possível proteger ou abrir a credencial.");
        }
    }

    private static SecretKeySpec parse(String configKey) {
        try {
            byte[] raw = Base64.getDecoder().decode(configKey);
            if (raw.length == 32) return new SecretKeySpec(raw, "AES");
        } catch (IllegalArgumentException ignored) {
            // Report the configuration name without printing its value.
        }
        throw new IllegalArgumentException("LOREBOOK_AI_CONFIG_KEY deve conter 32 bytes codificados em Base64.");
    }
}
