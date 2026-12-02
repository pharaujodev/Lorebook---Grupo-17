import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { creditQuantity, formatCreditPrice, type CreditNeed, type CreditPackage } from '../../domain/credits/creditStore';
import { theme } from '../../theme';
import { AppButton } from './FormControls';

export function InsufficientCreditsDialog({ need, suggested, loading, onBuy, onShowPackages, onDismiss }: {
  need: CreditNeed; suggested?: CreditPackage; loading: boolean;
  onBuy: (pack: CreditPackage) => void; onShowPackages: () => void; onDismiss: () => void;
}) {
  return <View style={styles.body}>
    <Text style={styles.text}>{need.action} custa {creditQuantity(need.cost)} · seu saldo: {
      need.balance === null ? 'indisponível' : need.balance.toLocaleString('pt-BR')}</Text>
    {suggested ? <View style={styles.suggested}>
      <Text style={styles.label}>Pacote sugerido</Text>
      <Text style={styles.text}>{suggested.name} · {formatCreditPrice(suggested.priceCents)}</Text>
    </View> : loading ? <Text style={styles.label}>Buscando pacote sugerido…</Text> : null}
    {suggested ? <AppButton label="Comprar créditos" onPress={() => onBuy(suggested)} /> : null}
    <AppButton label="Ver todos os pacotes" secondary={!!suggested} onPress={onShowPackages} />
    <AppButton label="Agora não" secondary onPress={onDismiss} />
  </View>;
}

const styles = StyleSheet.create({
  body: { padding: theme.spacing.lg },
  text: { color: theme.colors.text, fontSize: 16, lineHeight: 23 },
  label: { color: theme.colors.primary, fontSize: 14, fontWeight: '700' },
  suggested: { marginTop: theme.spacing.lg, padding: theme.spacing.md, gap: 5,
    backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.md },
});
