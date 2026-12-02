/** Consumo de créditos dos últimos 7 dias, calculado pela API (dias no horário de São Paulo). */
export type CreditUsageDay = { date: string; chat: number; editor: number };
export type CreditUsageSummary = {
  days: CreditUsageDay[];
  chatCredits: number;
  editorCredits: number;
  purchasedCredits: number;
};

const weekdays = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Dia da semana abreviado a partir de "AAAA-MM-DD", sem depender do fuso do aparelho. */
export function usageDayLabel(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  if (!year || !month || !day) return date;
  return weekdays[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? date;
}

export function usageDayTotal(day: CreditUsageDay): number {
  return day.chat + day.editor;
}

/** Maior consumo diário do período (mínimo 1), usado como topo das barras. */
export function usageScale(days: readonly CreditUsageDay[]): number {
  return Math.max(1, ...days.map(usageDayTotal));
}

/** Frase de resumo, também usada como descrição acessível do gráfico. */
export function usageSentence(summary: CreditUsageSummary): string {
  const used = summary.chatCredits + summary.editorCredits;
  const plural = (value: number) => `${value.toLocaleString('pt-BR')} ${value === 1 ? 'crédito' : 'créditos'}`;
  if (used === 0) return 'Nenhum crédito usado nos últimos 7 dias.';
  return `${plural(used)} ${used === 1 ? 'usado' : 'usados'} nos últimos 7 dias: ${summary.chatCredits.toLocaleString('pt-BR')} no chat e `
    + `${summary.editorCredits.toLocaleString('pt-BR')} no editor.`;
}
