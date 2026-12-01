package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.WorkBrief;
import com.lorebook.api.ai.domain.WorkChat.Source;
import com.lorebook.api.ai.domain.WorkContextQuery;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WorkContextRepository {
    /** Limite de caracteres enviados quando a pergunta pede o resumo de um capítulo inteiro. */
    int CHAPTER_EXCERPT = 6000;

    List<Passage> find(UUID user, UUID project, WorkContextQuery query);

    /** Começo do capítulo indicado, até {@link #CHAPTER_EXCERPT} caracteres. */
    Optional<Passage> chapter(UUID user, UUID project, int number);

    /** Título, gênero, sumário e planejamento da obra, para montar a ficha. */
    Optional<WorkBrief.Work> work(UUID user, UUID project);

    record Passage(Source source, String text) {}
}
