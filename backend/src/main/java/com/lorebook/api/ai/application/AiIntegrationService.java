package com.lorebook.api.ai.application;

import com.lorebook.api.ai.application.WorkChatProvider.Failure;
import com.lorebook.api.ai.domain.AiIntegration;
import com.lorebook.api.ai.domain.AiIntegration.Settings;
import com.lorebook.api.ai.domain.AiIntegration.Target;
import com.lorebook.api.ai.domain.AiIntegration.Update;
import com.lorebook.api.ai.domain.AiProblem;
import com.lorebook.api.ai.domain.AiProblem.Code;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AiIntegrationService {
    private final AiIntegrationRepository settings;
    private final AiChatGateway gateway;
    private final int defaultRequestLimit;

    AiIntegrationService(AiIntegrationRepository settings, AiChatGateway gateway,
                         @Value("${lorebook.ai.request-limit}") int defaultRequestLimit) {
        this.settings = settings;
        this.gateway = gateway;
        if (defaultRequestLimit < 1) throw new IllegalArgumentException("LOREBOOK_AI_REQUEST_LIMIT precisa ser positivo.");
        this.defaultRequestLimit = defaultRequestLimit;
    }

    public AiIntegration status() {
        return status(settings.read(false));
    }

    @Transactional
    public AiIntegration update(UUID actor, Update input) {
        if (input.enabled() == null && input.endpoint() == null && input.key() == null
                && input.model() == null && input.requestLimit() == null) {
            throw new AiProblem(Code.INVALID, "Informe as configurações que deseja alterar.");
        }

        Settings previous = settings.read(true);
        String endpoint = resolveEndpoint(input.endpoint(), previous.endpoint());
        String key = readKey(input.key());
        boolean sameEndpoint = Objects.equals(endpoint, previous.endpoint());
        String encrypted = credentials(endpoint, key, sameEndpoint ? previous.encryptedKey() : null);
        String model = input.model() == null ? (sameEndpoint ? previous.model() : null) : input.model().strip();
        validateModel(endpoint, model);

        Integer limit = input.requestLimit() == null ? previous.requestLimit() : input.requestLimit();
        if (limit != null && limit < 1) throw new AiProblem(Code.INVALID, "Informe um limite positivo para as últimas 24 horas.");
        boolean enabled = input.enabled() == null ? previous.enabled() : input.enabled();
        if (Boolean.TRUE.equals(input.enabled()) && !gateway.configured(endpoint, encrypted)) {
            throw new AiProblem(Code.PAUSED, "Configure uma conexão de IA antes de ativar o chat.");
        }

        Settings next = new Settings(enabled, endpoint, encrypted, model, limit);
        settings.save(actor, next);
        return status(next);
    }

    public List<String> discoverModels(String address, String inputKey) {
        if (address == null || address.isBlank()) throw new AiProblem(Code.INVALID, "Informe o endereço da API.");
        String endpoint = gateway.validateEndpoint(address);
        String key = readKey(inputKey);
        String encrypted = null;
        if (gateway.requiresKey(endpoint) && key == null) {
            Settings current = settings.read(false);
            if (!endpoint.equals(current.endpoint()) || current.encryptedKey() == null) {
                throw new AiProblem(Code.INVALID, "Informe a chave da API para consultar os modelos.");
            }
            encrypted = current.encryptedKey();
        }
        try {
            return gateway.discover(endpoint, gateway.requiresKey(endpoint) ? key : null, encrypted);
        } catch (Failure failure) {
            throw switch (failure.reason()) {
                case PROVIDER_AUTH, PROVIDER_ACCESS -> new AiProblem(Code.INVALID, "O serviço recusou o acesso. Confira a chave e o endereço.");
                case PROVIDER_MODEL, INVALID_RESPONSE -> new AiProblem(Code.INVALID, "O serviço não retornou uma lista de modelos. Informe o ID manualmente.");
                case PROVIDER_LIMIT -> new AiProblem(Code.LIMIT, "O serviço de IA atingiu o limite de uso.");
                default -> new AiProblem(Code.UNAVAILABLE, "Não foi possível consultar os modelos. Confira o endereço e a conexão.");
            };
        }
    }

    boolean available() {
        return target(settings.read(false)).available();
    }

    Target lockTarget() {
        return target(settings.read(true));
    }

    boolean atCapacity(Target target) {
        return settings.recentRequestCount() >= target.requestLimit();
    }

    private AiIntegration status(Settings current) {
        Target target = target(current);
        return new AiIntegration(current.enabled(), gateway.configured(current.endpoint(), current.encryptedKey()),
                target.model(), target.requestLimit(), settings.recentRequestCount(), current.endpoint(),
                gateway.connectionEditingAvailable(), gateway.localAvailable(), gateway.serverModels());
    }

    private Target target(Settings current) {
        String model = current.model();
        if (current.endpoint() == null && (model == null
                || gateway.serverModels().stream().noneMatch(option -> option.id().equals(current.model())))) {
            model = gateway.defaultModel();
        }
        return new Target(current.endpoint(), current.encryptedKey(), model,
                current.requestLimit() == null ? defaultRequestLimit : current.requestLimit(),
                current.enabled() && gateway.configured(current.endpoint(), current.encryptedKey()));
    }

    private String resolveEndpoint(String supplied, String previous) {
        if (supplied == null) return previous;
        return supplied.isBlank() ? null : gateway.validateEndpoint(supplied);
    }

    private static String readKey(String key) {
        if (key == null || key.isBlank()) return null;
        String value = key.strip();
        if (!value.matches("[!-~]{1,2048}")) throw new AiProblem(Code.INVALID, "A chave da API contém caracteres inválidos.");
        return value;
    }

    private String credentials(String endpoint, String key, String previous) {
        if (endpoint == null || !gateway.requiresKey(endpoint)) {
            if (key != null) throw new AiProblem(Code.INVALID, "Use uma chave somente em conexões externas.");
            return null;
        }
        if (key == null && previous != null) return previous;
        if (key == null) throw new AiProblem(Code.INVALID, "Informe a chave da API para este endereço.");
        if (!gateway.connectionEditingAvailable()) {
            throw new AiProblem(Code.PAUSED, "Configure a proteção de credenciais no servidor antes de salvar uma conexão externa.");
        }
        return gateway.storeKey(endpoint, key);
    }

    private void validateModel(String endpoint, String model) {
        if (endpoint == null) {
            if (model == null || gateway.serverModels().stream().anyMatch(option -> option.id().equals(model))) return;
            throw new AiProblem(Code.INVALID, "Escolha um modelo disponível na configuração do servidor.");
        }

        if (!AiIntegration.validModel(model)) throw new AiProblem(Code.INVALID, "Informe o ID do modelo de texto.");
    }
}
