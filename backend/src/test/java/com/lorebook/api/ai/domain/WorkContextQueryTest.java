package com.lorebook.api.ai.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** Documenta como a mensagem do autor vira uma busca nos capítulos. */
class WorkContextQueryTest {
    private static final List<String> NAMES = List.of("Kael Varn", "Lyra", "Espada de Fogo");

    @Test
    void qualquerPerguntaComAssuntoBuscaNosCapitulos() {
        WorkContextQuery query = search("Quantas maçãs Joazin comeu?");
        assertThat(query.requiredTerms()).isEqualTo("macas | joazin | comeu");
        assertThat(query.wholeChapter()).isFalse();
        assertThat(search("Qual é o nome da espada do Kael?").requiredTerms()).isEqualTo("espada | kael");
    }

    @Test
    void perguntaGenericaSobreMorteNaoExigePalavrasSoltasComoAlgum() {
        WorkContextQuery query = search("Algum personagem morreu na obra?");
        assertThat(query.requiredTerms()).contains("morreu").doesNotContain("algum");
        assertThat(query.rankingTerms()).contains("kael").contains("lyra");
    }

    @Test
    void perguntaDeMorteSemNomeBuscaPeloEventoEOrdenaPelosNomesDaFicha() {
        for (String question : List.of("Alguém morreu?", "Quem morreu?", "Houve alguma morte na história?")) {
            WorkContextQuery query = search(question);
            assertThat(query.requiredTerms()).contains("morte");
            assertThat(query.rankingTerms()).contains("kael");
        }
    }

    @Test
    void nomeCitadoOrdenaMasNaoFiltraOsTrechosDeMorte() {
        WorkContextQuery query = search("O Kael morreu?");
        assertThat(query.requiredTerms()).contains("morreu").doesNotContain("kael");
        assertThat(query.rankingTerms()).isEqualTo("kael");
    }

    @Test
    void encontroEntrePersonagensFiltraPeloEvento() {
        WorkContextQuery query = search("Quando a Lyra conheceu o Kael?");
        assertThat(query.requiredTerms()).contains("conheceu");
        assertThat(query.rankingTerms()).isEqualTo("lyra | kael");
    }

    @Test
    void mensagemQueSoCitaUmCapituloEnviaOCapituloInteiro() {
        for (String question : List.of("Resuma o capítulo 3", "O que aconteceu no capítulo 3?")) {
            WorkContextQuery query = search(question);
            assertThat(query.wholeChapter()).isTrue();
            assertThat(query.chapterNumber()).isEqualTo(3);
        }
        WorkContextQuery comAssunto = search("O Kael aparece no capítulo 3?");
        assertThat(comAssunto.wholeChapter()).isFalse();
        assertThat(comAssunto.chapterNumber()).isEqualTo(3);
        assertThat(comAssunto.requiredTerms()).isEqualTo("kael");
    }

    @Test
    void mensagemSemAssuntoNaoBusca() {
        assertThat(WorkContextQuery.from("O que é isso?", NAMES)).isEmpty();
        assertThat(WorkContextQuery.from("Quem é ele?", NAMES)).isEmpty();
    }

    @Test
    void termosSaoPalavrasSimplesSegurasParaABusca() {
        WorkContextQuery query = search("Quem é a Lyra'); DROP TABLE x; --?");
        assertThat(query.requiredTerms()).matches("[a-z0-9 |]+");
    }

    private static WorkContextQuery search(String question) {
        Optional<WorkContextQuery> query = WorkContextQuery.from(question, NAMES);
        assertThat(query).as(question).isPresent();
        return query.get();
    }
}
