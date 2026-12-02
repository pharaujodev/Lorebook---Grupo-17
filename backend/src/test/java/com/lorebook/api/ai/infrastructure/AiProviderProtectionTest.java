package com.lorebook.api.ai.infrastructure;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.lorebook.api.ai.domain.AiProblem;
import java.util.List;
import org.junit.jupiter.api.Test;

class AiProviderProtectionTest {
    @Test
    void acceptsKnownHostsAndConfiguredPublicProviders() {
        var policy = new AiEndpointPolicy("ai.example.com", false);
        assertEquals("https://api.groq.com/openai/v1", policy.normalize("https://API.GROQ.COM:443/openai/v1/chat/completions"));
        assertEquals("https://ai.example.com/v1", policy.normalize("https://ai.example.com/v1/"));
        for (String address : List.of("https://api.groq.com.example.com/v1", "https://127.0.0.1/v1",
                "https://api.groq.com:8080/v1", "https://api.groq.com/v1?key=test", "https://api.groq.com/v1/../models",
                "https://api.groq.com@ai.example.com/v1", "https://169.254.169.254/metadata")) {
            assertThrows(AiProblem.class, () -> policy.normalize(address));
        }
    }

    @Test
    void allowsOnlyTheExplicitLocalOllamaEndpoint() {
        var policy = new AiEndpointPolicy("", true);
        assertEquals(AiEndpointPolicy.LOCAL_OLLAMA, policy.normalize("http://localhost:11434/v1/models"));
        assertThrows(AiProblem.class, () -> policy.normalize("http://localhost:11434/api/delete"));
        assertThrows(AiProblem.class, () -> policy.normalize("http://127.0.0.1:8080/v1"));
        assertThrows(AiProblem.class, () -> new AiEndpointPolicy("", false).normalize(AiEndpointPolicy.LOCAL_OLLAMA));
    }

    @Test
    void encryptsAndBindsEachCredentialToItsProviderAddress() {
        var vault = new AesAiCredentialVault("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
        String endpoint = "https://api.groq.com/openai/v1";
        String encrypted = vault.encrypt(endpoint, "fixture-key");
        assertNotEquals(encrypted, vault.encrypt(endpoint, "fixture-key"));
        assertEquals("fixture-key", vault.decrypt(endpoint, encrypted));
        assertThrows(IllegalStateException.class, () -> vault.decrypt("https://api.deepseek.com", encrypted));
        assertThrows(IllegalStateException.class, () -> new AesAiCredentialVault("").decrypt(endpoint, encrypted));
    }
}
