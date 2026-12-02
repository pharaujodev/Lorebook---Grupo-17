package com.lorebook.api.ai.domain;

/** Sugestão pronta para a prévia, com o saldo já descontado e o preço cobrado. */
public record EditorActionResult(String suggestion, long balance, int price) {}
