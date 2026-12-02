package com.lorebook.api.ai.infrastructure;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import com.lorebook.api.ai.domain.WorkChat.Message;
import java.util.List;
import org.junit.jupiter.api.Test;

class OpenAiCompatibleChatProviderTest {
    private final List<Message> messages = List.of(new Message("user", "Olá"));

    @Test
    void usesProviderSpecificReasoningSettingsOnlyForSupportedGroqModels() {
        var gpt = OpenAiCompatibleChatProvider.generationPayload("api.groq.com", "openai/gpt-oss-20b", messages, false);
        var qwen = OpenAiCompatibleChatProvider.generationPayload("api.groq.com", "qwen/qwen3.8-27b", messages, false);
        var other = OpenAiCompatibleChatProvider.generationPayload("api.groq.com", "openai/gpt-oss-120b", messages, false);
        assertEquals("low", gpt.get("reasoning_effort"));
        assertEquals("none", qwen.get("reasoning_effort"));
        assertFalse(other.containsKey("reasoning_effort"));
        assertEquals(1500, gpt.get("max_completion_tokens"));
        assertEquals(messages, gpt.get("messages"));
    }

    @Test
    void keepsTheCompatibleRequestForOtherHostsAndLocalModels() {
        var hosted = OpenAiCompatibleChatProvider.generationPayload("openrouter.ai", "openai/gpt-oss-20b", messages, false);
        var local = OpenAiCompatibleChatProvider.generationPayload("127.0.0.1", "llama3.2:1b", messages, true);
        assertFalse(hosted.containsKey("reasoning_effort"));
        assertFalse(local.containsKey("reasoning_effort"));
        assertEquals(1500, hosted.get("max_tokens"));
        assertEquals(500, local.get("max_tokens"));
    }
}
