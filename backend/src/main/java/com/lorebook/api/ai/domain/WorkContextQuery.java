package com.lorebook.api.ai.domain;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Monta a busca nos capítulos a partir da mensagem do autor. Com "Buscar na obra" ligado, toda
 * mensagem que tenha um assunto é pesquisada; não há regra decidindo quais perguntas buscam.
 *
 * <ul>
 *   <li>{@code requiredTerms}: o trecho precisa conter pelo menos um destes termos (filtro);</li>
 *   <li>{@code rankingTerms}: termos que só ordenam os trechos, sem eliminar nenhum;</li>
 *   <li>{@code wholeChapter}: a mensagem cita só um capítulo ("resuma o capítulo 3"): envia o começo dele.</li>
 * </ul>
 *
 * Os termos são palavras simples ligadas por {@code |} (OU), seguras para {@code to_tsquery}.
 */
public record WorkContextQuery(String requiredTerms, String rankingTerms, Integer chapterNumber, boolean wholeChapter) {
    private static final Pattern DEATH = Pattern.compile(
            "\\b(morr(eu|er|e|eram|em)|mort[oa]s?|mortes?|mat(ou|aram|a|ar)|assassin(o|a|ou|ato|ad[oa]s?)|"
                    + "falece(u|ram|r)|falecimento|cadaver|ultimo suspiro|perdeu a vida)\\b");
    private static final Pattern MEETING = Pattern.compile(
            "\\b(conhec(eu|er|eram)|encontr(ou|aram|a|ar)|primeiro encontro|se conheceram|se viram)\\b");
    /** Sinônimos: "morreu" na pergunta também encontra "morte", "último suspiro" etc. no texto. */
    private static final String DEATH_TERMS = "(morte | morreu | morto | matou | matar | assassinato | assassinado | "
            + "assassinou | faleceu | falecimento | cadaver | (ultimo <-> suspiro) | (perdeu <2> vida) | (coracao <-> parou))";
    private static final String MEETING_TERMS = "(conheceu | encontrou | encontro | viram | apresentou)";
    private static final Pattern CHAPTER_NUMBER = Pattern.compile("\\bcapitulo\\s+([1-9][0-9]{0,8})\\b");
    private static final int MAX_TERMS = 8;
    private static final int MAX_NAME_TERMS = 24;
    /** Palavras que não identificam um assunto: perguntas, artigos, quantificadores e verbos genéricos. */
    static final Set<String> IGNORED_WORDS = Set.of(
            "sobre", "em", "que", "qual", "quais", "quem", "quando", "onde", "como", "se", "era", "foi",
            "capitulo", "capitulos", "personagem", "personagens", "obra", "historia", "manuscrito", "texto", "livro",
            "cena", "parte", "momento", "acontece", "aconteceu", "ocorre", "ocorreu", "passagem", "trecho", "vez",
            "procure", "localize", "busque", "encontre", "aparece", "apareceu", "mostre", "menciona", "depois",
            "quero", "saber", "gostaria", "pode", "poderia", "por", "favor", "diga", "lembra", "descobrir",
            "e", "o", "a", "os", "as", "um", "uma", "uns", "umas", "de", "do", "da", "dos", "das", "no", "na",
            "nos", "nas", "ao", "aos", "com", "para", "isso", "isto", "esse", "essa", "ele", "ela", "eles", "elas",
            "me", "eu", "voce", "meu", "minha", "tal", "alguem", "primeiro", "primeira", "dentro", "fale", "relembre",
            "algum", "alguma", "alguns", "algumas", "ninguem", "nenhum", "nenhuma", "houve", "ha", "existe",
            "existiu", "existem", "teve", "tem", "tinha", "todo", "toda", "todos", "todas", "qualquer", "ja",
            "ainda", "mesmo", "realmente", "sabe", "sabemos", "falar", "conte", "contar", "explique", "mais",
            "resuma", "resumo", "resumir", "nome", "sim", "nao", "ou", "mas", "seu", "sua", "dele", "dela",
            "quanto", "quanta", "quantos", "quantas", "porque", "cade", "vezes", "posso", "devo", "acha");

    public static Optional<WorkContextQuery> from(String question) {
        return from(question, List.of());
    }

    /**
     * @param knownNames nomes de personagens e entradas da Bíblia; ordenam a busca quando a mensagem
     *                   trata de um evento sem dizer quem (por exemplo, "Alguém morreu?").
     */
    public static Optional<WorkContextQuery> from(String question, List<String> knownNames) {
        String normalized = SearchText.normalize(question);
        var number = CHAPTER_NUMBER.matcher(normalized);
        Integer chapter = number.find() ? Integer.parseInt(number.group(1)) : null;

        String words = CHAPTER_NUMBER.matcher(normalized).replaceAll(" ");
        String eventTerms = "";
        if (DEATH.matcher(words).find()) {
            eventTerms = DEATH_TERMS;
            words = DEATH.matcher(words).replaceAll(" ");
        } else if (MEETING.matcher(words).find()) {
            eventTerms = MEETING_TERMS;
            words = MEETING.matcher(words).replaceAll(" ");
        }
        String subject = anyOf(subjectTerms(words, MAX_TERMS));

        if (!eventTerms.isEmpty()) {
            // O evento filtra; o assunto (ou, sem assunto, os nomes da ficha) apenas ordena.
            String ranking = subject.isEmpty() ? anyOf(nameTerms(knownNames)) : subject;
            return Optional.of(new WorkContextQuery(eventTerms, ranking, chapter, false));
        }
        if (!subject.isEmpty()) return Optional.of(new WorkContextQuery(subject, subject, chapter, false));
        if (chapter != null) return Optional.of(new WorkContextQuery("", "", chapter, true));
        return Optional.empty();
    }

    private static Set<String> subjectTerms(String normalizedText, int limit) {
        var terms = new LinkedHashSet<String>();
        for (String word : SearchText.words(normalizedText)) {
            if (terms.size() >= limit) break;
            if (word.length() > 1 && word.length() <= 48 && !IGNORED_WORDS.contains(word)) terms.add(word);
        }
        return terms;
    }

    private static Set<String> nameTerms(List<String> names) {
        var terms = new LinkedHashSet<String>();
        for (String name : names) {
            for (String word : subjectTerms(SearchText.normalize(name), MAX_NAME_TERMS)) {
                if (terms.size() >= MAX_NAME_TERMS) return terms;
                if (word.length() > 2) terms.add(word);
            }
        }
        return terms;
    }

    private static String anyOf(Set<String> terms) {
        return String.join(" | ", terms);
    }
}
