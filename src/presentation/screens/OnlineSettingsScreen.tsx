import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useCreditFlow } from '../../application/contexts/CreditFlowContext';
import { AppButton } from '../components/FormControls';
import { roleLabels, type AuthUser } from '../../domain/auth/authTypes';
import { theme } from '../../theme';

type Props = { user: AuthUser; onSignOut: () => void; onOpenAdmin?: () => void; onMigrate?: () => void; onSync?: () => void;
  syncMessage?: string; notice?: string };

export function OnlineSettingsScreen({ user, onSignOut, onOpenAdmin, onMigrate, onSync, syncMessage, notice }: Props) {
  const credits = useCreditFlow();
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>Sua conta LoreBook</Text>
      <Text style={styles.email}>{user.email}</Text>
      <Text style={styles.role}>{roleLabels[user.role]}</Text>
      {credits ? <AppButton label="Carteira de créditos" onPress={credits.openCreditWallet} secondary /> : null}
      {onOpenAdmin ? <AppButton label="Painel administrativo" onPress={onOpenAdmin} /> : null}
      {syncMessage ? <Text accessibilityLiveRegion="polite" style={styles.email}>{syncMessage}</Text> : null}
      {notice ? <Text accessibilityRole="alert" style={styles.email}>{notice}</Text> : null}
      {onSync ? <AppButton label="Sincronizar agora" onPress={onSync} secondary /> : null}
      {onMigrate ? <AppButton label="Importar obras antigas" onPress={onMigrate} secondary /> : null}
      <AppButton label="Sair da conta" onPress={onSignOut} secondary />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: theme.layout.maxWidth, alignSelf: 'center', padding: theme.layout.page },
  title: { fontFamily: theme.font.editorial, fontSize: 24, color: theme.colors.text },
  email: { color: theme.colors.textMuted, fontSize: theme.typography.body, marginVertical: theme.spacing.md },
  role: { color: theme.colors.primary, fontSize: theme.typography.label, fontWeight: '700' },
});
