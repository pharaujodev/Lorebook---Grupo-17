package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.domain.AiProblem;
import com.lorebook.api.ai.domain.AiProblem.Code;
import java.net.URI;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class AiEndpointPolicy {
    private static final Set<String> PROVIDERS = Set.of("generativelanguage.googleapis.com", "api.deepseek.com",
            "api.groq.com", "openrouter.ai", "api.openai.com", "api.together.xyz", "api.fireworks.ai", "api.mistral.ai");
    static final String LOCAL_OLLAMA = "http://127.0.0.1:11434/v1";
    private final Set<String> hosts;
    private final boolean allowLocal;

    AiEndpointPolicy(@Value("${lorebook.ai.allowed-hosts}") String additionalHosts,
                     @Value("${lorebook.ai.allow-local-ollama}") boolean allowLocal) {
        var allowed = new HashSet<>(PROVIDERS);
        Arrays.stream(additionalHosts.split(",")).map(String::strip).filter(host -> !host.isEmpty())
                .map(host -> host.toLowerCase(Locale.ROOT)).forEach(allowed::add);
        hosts = Set.copyOf(allowed);
        this.allowLocal = allowLocal;
    }

    boolean localAvailable() {
        return allowLocal;
    }

    String normalize(String address) {
        if (address.length() > 500) throw invalid();
        URI uri;
        try {
            uri = URI.create(address.strip());
        } catch (IllegalArgumentException failure) {
            throw invalid();
        }
        String host = uri.getHost();
        String path = uri.getRawPath();
        if (host == null || uri.getUserInfo() != null || uri.getRawQuery() != null || uri.getRawFragment() != null
                || path == null || !path.matches("[a-zA-Z0-9._/-]*") || path.contains("//")
                || Arrays.stream(path.split("/")).anyMatch(part -> ".".equals(part) || "..".equals(part))) {
            throw invalid();
        }

        host = host.toLowerCase(Locale.ROOT);
        path = path.endsWith("/") ? path.substring(0, path.length() - 1) : path;
        if (path.endsWith("/chat/completions")) {
            path = path.substring(0, path.length() - "/chat/completions".length());
        } else if (path.endsWith("/models")) {
            path = path.substring(0, path.length() - "/models".length());
        }
        if ("http".equalsIgnoreCase(uri.getScheme()) && ("127.0.0.1".equals(host) || "localhost".equals(host))
                && uri.getPort() == 11434 && (path.isEmpty() || "/v1".equals(path))) {
            if (allowLocal) return LOCAL_OLLAMA;
            throw new AiProblem(Code.INVALID, "O Ollama local precisa ser habilitado no servidor.");
        }
        if (!"https".equalsIgnoreCase(uri.getScheme()) || (uri.getPort() != -1 && uri.getPort() != 443)) throw invalid();
        if (!hosts.contains(host)) {
            throw new AiProblem(Code.INVALID, "Este domínio precisa ser autorizado na configuração do servidor.");
        }
        return "https://" + host + path;
    }

    private static AiProblem invalid() {
        return new AiProblem(Code.INVALID, "Informe um endereço HTTPS válido para a API.");
    }
}
