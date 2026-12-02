package com.lorebook.api.ai.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.lorebook.api.ai.domain.WorkChat.Message;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Regras das ações de IA do editor: pedido, prompt e limpeza da sugestão. */
class EditorActionsTest {
    private static final String SELECTED = "O vento frio cortava o rosto dele e ele sentiu medo.";

    @Test
    void catalogoTemPrecoESabeQuaisAcoesExigemSelecao() {
        assertThat(EditorAction.from("rewrite")).isEqualTo(Optional.of(EditorAction.REWRITE));
        assertThat(EditorAction.from("apagar-tudo")).isEmpty();
        assertThat(EditorAction.CONTINUE.price()).isEqualTo(2);
        assertThat(EditorAction.REWRITE.needsSelection()).isTrue();
        assertThat(EditorAction.CONTINUE.needsSelection()).isFalse();
    }

    @Test
    void reescreverSemTrechoSelecionadoERecusado() {
        assertThatThrownBy(() -> request(EditorAction.REWRITE, "Texto antes.", "", ""))
                .isInstanceOf(AiProblem.class).hasMessageContaining("Selecione um trecho");
    }

    @Test
    void continuarFuncionaSoComOTextoAnteriorAoCursor() {
        EditorRequest continuar = request(EditorAction.CONTINUE, "Kael parou diante do portão.", "", "");
        assertThat(continuar.selection()).isEqualTo("");
        assertThatThrownBy(() -> request(EditorAction.CONTINUE, "  ", "", ""))
                .isInstanceOf(AiProblem.class);
    }

    @Test
    void limitesDeTamanhoSaoValidadosNoServidor() {
        assertThatThrownBy(() -> request(EditorAction.REWRITE, "", "x".repeat(EditorRequest.MAX_SELECTION + 1), ""))
                .isInstanceOf(AiProblem.class).hasMessageContaining("3.000");
        assertThatThrownBy(() -> new EditorRequest(UUID.randomUUID(), EditorAction.REWRITE, "", "", SELECTED, "",
                "y".repeat(EditorRequest.MAX_INSTRUCTION + 1))).isInstanceOf(AiProblem.class);
    }

    @Test
    void promptLevaFichaContextoTrechoEPedidoDoAutor() {
        EditorRequest pedido = new EditorRequest(UUID.randomUUID(), EditorAction.REWRITE, "Cinzas", "Kael parou.",
                SELECTED, "Lyra não disse nada.", "mais sombrio");
        List<Message> messages = EditorPrompt.messages(pedido, "FICHA DA OBRA\nObra: Avaroth");
        assertThat(messages.size()).isEqualTo(3);
        assertThat(messages.get(1).content()).startsWith("FICHA DA OBRA");
        String tarefa = messages.get(2).content();
        assertThat(tarefa).contains("Capítulo: Cinzas").contains("Texto anterior:\n---\nKael parou.")
                .contains("Trecho selecionado:\n---\n" + SELECTED).contains("Texto seguinte:\n---\nLyra não disse nada.")
                .contains("Reescreva o trecho selecionado").contains("Pedido do autor").contains("mais sombrio");
    }

    @Test
    void promptSemFichaNaoEnviaMensagemVazia() {
        List<Message> messages = EditorPrompt.messages(request(EditorAction.CONTINUE, "Kael parou.", "", ""), "");
        assertThat(messages.size()).isEqualTo(2);
        assertThat(messages.get(1).content()).contains("Continue a narrativa").doesNotContain("Trecho selecionado");
    }

    @Test
    void sugestaoTiraEmbalagensComunsDaResposta() {
        EditorRequest pedido = request(EditorAction.REWRITE, "", SELECTED, "");
        assertThat(EditorSuggestion.clean("```text\nO vento cortava como lâmina.\n```", pedido))
                .isEqualTo(Optional.of("O vento cortava como lâmina."));
        assertThat(EditorSuggestion.clean("Aqui está o trecho reescrito:\n\nO vento cortava como lâmina.", pedido))
                .isEqualTo(Optional.of("O vento cortava como lâmina."));
        assertThat(EditorSuggestion.clean("“O vento cortava como lâmina.”", pedido))
                .isEqualTo(Optional.of("O vento cortava como lâmina."));
    }

    @Test
    void sugestaoPreservaFalasEntreAspasDentroDoTexto() {
        EditorRequest pedido = request(EditorAction.IMPROVE_DIALOGUE, "", SELECTED, "");
        String dialogo = "\"Vamos\", disse Lyra. Kael hesitou. \"Agora\"";
        assertThat(EditorSuggestion.clean(dialogo, pedido)).isEqualTo(Optional.of(dialogo));
    }

    @Test
    void sugestaoVaziaOuGrandeDemaisERecusada() {
        EditorRequest pedido = request(EditorAction.REWRITE, "", SELECTED, "");
        assertThat(EditorSuggestion.clean("   ", pedido)).isEmpty();
        assertThat(EditorSuggestion.clean(null, pedido)).isEmpty();
        assertThat(EditorSuggestion.clean("z".repeat(EditorSuggestion.MIN_SELECTION_LIMIT + 1), pedido)).isEmpty();
        assertThat(EditorSuggestion.clean("z".repeat(EditorSuggestion.CONTINUE_LIMIT),
                request(EditorAction.CONTINUE, "Kael parou.", "", ""))).isPresent();
    }

    private static EditorRequest request(EditorAction action, String before, String selection, String after) {
        return new EditorRequest(UUID.randomUUID(), action, "", before, selection, after, "");
    }
}
