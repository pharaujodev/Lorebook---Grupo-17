package com.lorebook.api.ai.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Consumo de créditos dos últimos dias, para o gráfico do extrato. Os dias seguem o horário de
 * São Paulo e os dias sem uso aparecem com zero, para o gráfico ter sempre a mesma largura.
 */
public record CreditUsageSummary(List<Day> days, int chatCredits, int editorCredits, int purchasedCredits) {
    public static final int DAYS = 7;
    public static final ZoneId ZONE = ZoneId.of("America/Sao_Paulo");

    /** Créditos cobrados num dia, separados entre chat da obra e ações do editor. */
    public record Day(LocalDate date, int chat, int editor) {}

    /** Linha agregada vinda do banco; dias sem uso não aparecem. */
    public record DailyUsage(LocalDate date, int chat, int editor) {}

    public static LocalDate today(Instant now) {
        return now.atZone(ZONE).toLocalDate();
    }

    /** Início do período: meia-noite de seis dias antes de hoje, no horário de São Paulo. */
    public static Instant periodStart(Instant now) {
        return today(now).minusDays(DAYS - 1).atStartOfDay(ZONE).toInstant();
    }

    public static CreditUsageSummary of(Instant now, List<DailyUsage> rows, int purchasedCredits) {
        Map<LocalDate, DailyUsage> byDate = new HashMap<>();
        for (DailyUsage row : rows) byDate.put(row.date(), row);
        LocalDate first = today(now).minusDays(DAYS - 1);
        List<Day> days = new ArrayList<>(DAYS);
        int chat = 0;
        int editor = 0;
        for (int offset = 0; offset < DAYS; offset++) {
            LocalDate date = first.plusDays(offset);
            DailyUsage usage = byDate.get(date);
            int dayChat = usage == null ? 0 : usage.chat();
            int dayEditor = usage == null ? 0 : usage.editor();
            days.add(new Day(date, dayChat, dayEditor));
            chat += dayChat;
            editor += dayEditor;
        }
        return new CreditUsageSummary(List.copyOf(days), chat, editor, purchasedCredits);
    }
}
