import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  usageDayLabel, usageDayTotal, usageScale, usageSentence, type CreditUsageSummary,
} from '../../domain/credits/creditUsage';
import { theme } from '../../theme';

const BAR_AREA = 96;

/** Gráfico de barras do consumo dos últimos 7 dias, empilhando chat e editor. */
export function CreditUsageChart({ summary }: { summary: CreditUsageSummary }) {
  const scale = usageScale(summary.days);
  const lastIndex = summary.days.length - 1;
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Últimos 7 dias</Text>
      <Text style={styles.sentence}>{usageSentence(summary)}</Text>

      <View accessible accessibilityRole="image" accessibilityLabel={chartDescription(summary)} style={styles.chart}>
        {summary.days.map((day, index) => {
          const total = usageDayTotal(day);
          const today = index === lastIndex;
          return (
            <View key={day.date} style={styles.column}>
              <Text style={styles.value}>{total > 0 ? total : ''}</Text>
              <View style={styles.barArea}>
                <View style={[styles.bar, { height: (day.editor / scale) * BAR_AREA }, styles.editor]} />
                <View style={[styles.bar, { height: (day.chat / scale) * BAR_AREA }, styles.chat,
                  day.editor === 0 && styles.barTop]} />
              </View>
              <Text style={[styles.day, today && styles.today]}>{today ? 'hoje' : usageDayLabel(day.date)}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}><View style={[styles.swatch, styles.chat]} /><Text style={styles.legendText}>Chat da obra</Text></View>
        <View style={styles.legendItem}><View style={[styles.swatch, styles.editor]} /><Text style={styles.legendText}>IA no editor</Text></View>
      </View>
      {summary.purchasedCredits > 0 ? (
        <Text style={styles.purchased}>
          Comprados no período: {summary.purchasedCredits.toLocaleString('pt-BR')} {summary.purchasedCredits === 1 ? 'crédito' : 'créditos'}
        </Text>
      ) : null}
    </View>
  );
}

/** Descrição dia a dia para leitores de tela, já que as barras não são lidas. */
function chartDescription(summary: CreditUsageSummary): string {
  const days = summary.days.map((day, index) => {
    const label = index === summary.days.length - 1 ? 'hoje' : usageDayLabel(day.date);
    return `${label}: ${usageDayTotal(day)}`;
  });
  return `Créditos usados por dia. ${days.join(', ')}.`;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface,
    padding: 14, gap: 8, marginBottom: 14,
  },
  title: { fontSize: 15, fontWeight: '700', color: theme.colors.text },
  sentence: { fontSize: 13, lineHeight: 19, color: theme.colors.textMuted },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 4 },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  value: { minHeight: 16, fontSize: 11, fontWeight: '700', color: theme.colors.text },
  barArea: {
    width: '100%', maxWidth: 30, height: BAR_AREA, justifyContent: 'flex-end', borderRadius: 6,
    backgroundColor: theme.colors.surfaceMuted, overflow: 'hidden',
  },
  bar: { width: '100%' },
  barTop: { borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  chat: { backgroundColor: theme.colors.primary },
  editor: { backgroundColor: theme.colors.copper },
  day: { fontSize: 11, color: theme.colors.textMuted },
  today: { color: theme.colors.text, fontWeight: '700' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontSize: 12, color: theme.colors.textMuted },
  purchased: { fontSize: 12, color: theme.colors.success, fontWeight: '700' },
});
