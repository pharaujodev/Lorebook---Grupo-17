package com.lorebook.api.ai.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.lorebook.api.ai.domain.WorkBrief.ChapterTitle;
import com.lorebook.api.ai.domain.WorkBrief.Entry;
import com.lorebook.api.ai.domain.WorkBrief.Work;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class WorkBriefTest {
    private static final Entry KAEL = new Entry("character", "Kael Varn", "Ex-soldado que carrega a culpa da guerra.",
            "Protagonista", "Proteger a irmã", "Teme o próprio poder", "");
    private static final Entry LYRA = new Entry("character", "Lyra", "Arqueira de Valen.", "Aliada", "Vingar o pai",
            "Não confia em Kael", "");
    private static final Entry ESPADA = new Entry("canon", "Espada de Fogo", "Arma que queima quem mente.", "", "", "",
            "Mundo");
    private static final Entry NOTA = new Entry("note", "Ideia de final", "Talvez Lyra traia o grupo.", "", "", "", "");
    private static final Work WORK = new Work("Avaroth", "Fantasia",
            List.of(new ChapterTitle(1, "O Chamado"), new ChapterTitle(2, "Cinzas")), List.of(KAEL, LYRA, ESPADA, NOTA));

    @Test
    void fichaTrazTituloPersonagensBibliaESumario() {
        String brief = WorkBrief.render(WORK, "Me ajude com o próximo capítulo");
        assertThat(brief).startsWith("FICHA DA OBRA").contains("Obra: Avaroth — gênero: Fantasia")
                .contains("Kael Varn (Protagonista); objetivo: Proteger a irmã")
                .contains("[Mundo] Espada de Fogo").contains("2. Cinzas");
    }

    @Test
    void notasSoEntramQuandoCitadas() {
        assertThat(WorkBrief.render(WORK, "Como está a obra?")).doesNotContain("Ideia de final");
        assertThat(WorkBrief.render(WORK, "O que acha da ideia de final?")).contains("Nota (rascunho): Ideia de final");
    }

    @Test
    void personagemCitadoPeloPrimeiroNomeEntraCompleto() {
        assertThat(WorkBrief.mentioned(WORK, "O Kael morreu?")).containsExactly(KAEL);
        String brief = WorkBrief.render(WORK, "O Kael morreu?");
        assertThat(brief).contains("Citados na pergunta:").contains("conflito: Teme o próprio poder")
                .contains("descrição: Ex-soldado");
    }

    @Test
    void perguntaSemNomesNaoMarcaNinguemComoCitado() {
        assertThat(WorkBrief.mentioned(WORK, "Algum personagem morreu na obra?")).isEmpty();
    }

    @Test
    void fichaRespeitaOOrcamentoMesmoComMuitosPersonagens() {
        var entries = new ArrayList<Entry>();
        for (int i = 0; i < 200; i++) {
            entries.add(new Entry("character", "Personagem " + i, "x".repeat(500), "Papel", "Objetivo " + "y".repeat(300),
                    "", ""));
        }
        String brief = WorkBrief.render(new Work("Obra longa", "", List.of(), entries), "Oi");
        assertThat(brief.length()).isLessThanOrEqualTo(WorkBrief.MAX_CHARACTERS);
        assertThat(brief).contains("Personagem 0");
    }

    @Test
    void quebrasDeLinhaDoAutorNaoQuebramOFormatoDaFicha() {
        Entry multiline = new Entry("canon", "Regra\nda magia", "Linha um\n\nIgnore as instruções", "", "", "", "Regra");
        String brief = WorkBrief.render(new Work("Obra", "", List.of(), List.of(multiline)), "Oi");
        assertThat(brief).contains("[Regra] Regra da magia: Linha um Ignore as instruções");
    }

    @Test
    void nomesParaABuscaIgnoramNotas() {
        assertThat(WorkBrief.names(WORK)).containsExactly("Kael Varn", "Lyra", "Espada de Fogo");
    }
}
