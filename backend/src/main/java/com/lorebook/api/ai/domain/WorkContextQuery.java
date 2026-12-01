package com.lorebook.api.ai.domain;

import java.text.Normalizer;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

public record WorkContextQuery(String terms, Integer chapterNumber) {
    private static final Pattern EXPLICIT_LOOKUP = Pattern.compile(
            "\\b(qual capitulo|quais capitulos|em (que|qual) (capitulo|cena|parte)|em que momento|"
                    + "onde (aparece|acontece|ocorre)|"
                    + "localize|procure|busque|encontre)\\b");
    private static final Pattern CREATIVE = Pattern.compile(
            "^(me ajude a |me |pode |voce pode |quero |gostaria de )?(escrev[ae]r?|cri(ar|e)|imagin(e|ar)|"
                    + "invent[ae]r?|sugir(a|ir)|reescrev[ae]r?)\\b");
    private static final Pattern QUESTION = Pattern.compile(
            "^(quando|onde|quem|qual|quais|como|o que|me (diga|lembre)|quero saber|gostaria de saber|morte de)\\b");
    private static final Pattern WORK_REFERENCE = Pattern.compile("\\b(na obra|no manuscrito|nos capitulos|no capitulo)\\b");
    private static final Pattern DEATH = Pattern.compile(
            "\\b(morr(eu|er|e|eram)|mort[oa]s?|morte|mat(ou|aram|a|ar)|assassin(o|a|ou|ato|ad[oa]s?)|"
                    + "falece(u|ram|r)|falecimento|cadaver|ultimo suspiro|perdeu a vida)\\b");
    private static final Pattern MEETING = Pattern.compile(
            "\\b(conhec(eu|er|eram)|encontr(ou|aram|a|ar)|primeiro encontro|se conheceram|se viram)\\b");
    private static final String DEATH_TERMS = "(morte | morreu | morto | matou | matar | assassinato | assassinado | "
            + "assassinou | faleceu | falecimento | cadaver | (ultimo <-> suspiro) | (perdeu <2> vida) | (coracao <-> parou))";
    private static final String MEETING_TERMS = "(conheceu | encontrou | encontro | viram | apresentou)";
    private static final Pattern CHAPTER_NUMBER = Pattern.compile("\\bcapitulo\\s+([1-9][0-9]{0,8})\\b");
    private static final Pattern WORD = Pattern.compile("[\\p{L}\\p{N}]+");
    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Set<String> QUESTION_WORDS = Set.of(
            "sobre", "em", "que", "qual", "quais", "quem", "quando", "onde", "como", "se", "era", "foi",
            "capitulo", "capitulos", "personagem", "personagens", "obra", "historia", "manuscrito", "texto",
            "cena", "parte", "momento", "acontece", "aconteceu", "ocorre", "ocorreu", "passagem", "trecho", "vez",
            "procure", "localize", "busque", "encontre", "aparece", "apareceu", "mostre", "menciona", "depois",
            "quero", "saber", "gostaria", "pode", "poderia", "por", "favor", "diga", "lembra", "descobrir",
            "e", "o", "a", "os", "as", "um", "uma", "uns", "umas", "de", "do", "da", "dos", "das", "no", "na",
            "nos", "nas", "ao", "aos", "com", "para", "isso", "isto", "esse", "essa", "ele", "ela", "eles", "elas",
            "me", "eu", "voce", "meu", "minha", "tal", "alguem", "primeiro", "primeira", "dentro", "fale", "relembre");

    public static Optional<WorkContextQuery> from(String question) {
        String normalized = MARKS.matcher(Normalizer.normalize(question.toLowerCase(Locale.ROOT), Normalizer.Form.NFD))
                .replaceAll("").strip();
        if (CREATIVE.matcher(normalized).find()) return Optional.empty();

        boolean death = DEATH.matcher(normalized).find();
        boolean meeting = MEETING.matcher(normalized).find();
        boolean questionIntent = normalized.endsWith("?") || QUESTION.matcher(normalized).find();
        if (!EXPLICIT_LOOKUP.matcher(normalized).find()
                && !(questionIntent && (death || meeting || WORK_REFERENCE.matcher(normalized).find()))) {
            return Optional.empty();
        }

        var number = CHAPTER_NUMBER.matcher(normalized);
        Integer chapter = number.find() ? Integer.parseInt(number.group(1)) : null;
        String words = CHAPTER_NUMBER.matcher(normalized).replaceAll(" ");
        String eventTerms = "";
        if (death) {
            eventTerms = DEATH_TERMS;
            words = DEATH.matcher(words).replaceAll(" ");
        } else if (meeting) {
            eventTerms = MEETING_TERMS;
            words = MEETING.matcher(words).replaceAll(" ");
        }

        var keyTerms = new LinkedHashSet<String>();
        var matcher = WORD.matcher(words);
        while (matcher.find() && keyTerms.size() < 8) {
            String term = matcher.group();
            if (term.length() > 1 && term.length() <= 48 && !QUESTION_WORDS.contains(term)) keyTerms.add(term);
        }

        // Um evento sem nome ou capítulo não autoriza o envio de passagens aleatórias.
        if (keyTerms.isEmpty() && chapter == null) return Optional.of(new WorkContextQuery("", null));
        if (!eventTerms.isEmpty()) keyTerms.add(eventTerms);
        return Optional.of(new WorkContextQuery(String.join(" & ", keyTerms), chapter));
    }
}
