import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCreditFlow } from '../../application/contexts/CreditFlowContext';
import { creditQuantity } from '../../domain/credits/creditStore';
import { theme } from '../../theme';

export const LOW_BALANCE = 3;

/** Vitrine de créditos na tela inicial: saldo, aviso de saldo baixo e atalhos para a loja e o extrato. */
export function CreditBalanceCard() {
  const credits = useCreditFlow();
  const refresh = credits?.refreshBalance;
  useEffect(() => { refresh?.(); }, [refresh]);
  if (!credits) return null;

  const { balance } = credits;
  const low = balance !== null && balance <= LOW_BALANCE;
  return (
    <View style={styles.card} accessibilityLabel={balance === null ? 'Créditos de IA' : `Créditos de IA: ${creditQuantity(balance)}`}>
      <View style={styles.top}>
        <View style={styles.texts}>
          <Text style={styles.eyebrow}>Créditos de IA</Text>
          <View style={styles.amountRow}>
            <Text style={styles.amount}>{balance === null ? '—' : balance.toLocaleString('pt-BR')}</Text>
            <Text style={styles.unit}>{balance === 1 ? 'crédito' : 'créditos'}</Text>
          </View>
          <Text style={styles.caption}>
            {low ? 'Seu saldo está acabando. Recarregue para continuar usando a IA.' : 'Para o chat da obra e a IA do editor.'}
          </Text>
        </View>
        {low ? <Text style={styles.lowBadge}>Saldo baixo</Text> : null}
      </View>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel="Comprar créditos" onPress={credits.openCreditStore}
          style={({ pressed }) => [styles.buy, pressed && styles.buyPressed]}>
          <Text style={styles.buyText}>Comprar créditos</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Ver extrato de créditos" onPress={credits.openCreditWallet}
          style={({ pressed }) => [styles.history, pressed && styles.historyPressed]}>
          <Text style={styles.historyText}>Extrato</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16, padding: 16, marginBottom: 22, gap: 14,
    backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border,
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  texts: { flex: 1, minWidth: 0 },
  eyebrow: { fontSize: 12, fontWeight: '700', color: theme.colors.accent, letterSpacing: 0.4 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 },
  amount: { fontFamily: theme.font.editorial, fontSize: 40, lineHeight: 46, color: theme.colors.primary },
  unit: { fontSize: 15, color: theme.colors.textMuted, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 19, color: theme.colors.textMuted, marginTop: 2 },
  lowBadge: {
    overflow: 'hidden', fontSize: 12, fontWeight: '700', color: theme.colors.warning,
    backgroundColor: theme.colors.warningSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
  },
  actions: { flexDirection: 'row', gap: 10 },
  buy: {
    flex: 1, minHeight: theme.layout.buttonHeight, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  buyPressed: { opacity: 0.88 },
  buyText: { color: theme.colors.onPrimary, fontSize: 15, fontWeight: '700' },
  history: {
    minHeight: theme.layout.buttonHeight, minWidth: 96, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 14,
  },
  historyPressed: { backgroundColor: theme.colors.surfaceMuted },
  historyText: { color: theme.colors.primary, fontSize: 15, fontWeight: '700' },
});
