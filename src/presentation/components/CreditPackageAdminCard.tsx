import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { formatCreditPrice, type CreditPackage, type CreditPackageAdminApi } from '../../domain/credits/creditStore';
import { theme } from '../../theme';
import { AppButton } from './FormControls';

export function CreditPackageAdminCard({ api }: { api: CreditPackageAdminApi }) {
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    setError('');
    void api.allPackages(request.signal).then((result) => {
      if (!request.signal.aborted) setPackages(result);
    }).catch((failure) => {
      if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : 'Não foi possível listar os pacotes.');
    });
    return () => request.abort();
  }, [api, attempt]);

  async function change(pack: CreditPackage, active: boolean) {
    if (busy) return;
    setBusy(pack.code);
    setError('');
    try {
      const updated = await api.setPackageActive(pack.code, active);
      setPackages((current) => current.map((item) => item.code === updated.code ? updated : item));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível alterar o pacote.');
    } finally {
      setBusy(null);
    }
  }

  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>Pacotes de créditos</Text>
    {packages.map((pack) => <View key={pack.code} style={styles.row}>
      <Text style={styles.text}>{pack.name} · {formatCreditPrice(pack.priceCents)}</Text>
      <Switch style={styles.toggle} accessibilityLabel={'Pacote ativo: ' + pack.name} value={pack.active} disabled={busy !== null}
        onValueChange={(active) => void change(pack, active)} trackColor={{ true: theme.colors.primary }} />
    </View>)}
    {error ? <>
      <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
      <AppButton label="Atualizar pacotes" secondary onPress={() => setAttempt((value) => value + 1)} />
    </> : null}
  </View>;
}

const styles = StyleSheet.create({
  toggle: { minWidth: 44, minHeight: 44 },
  card: { marginTop: theme.spacing.lg, padding: theme.spacing.lg, borderRadius: theme.radius.md,
    borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  title: { color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 22 },
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  text: { flexShrink: 1, color: theme.colors.text, fontSize: 15 },
  error: { color: theme.colors.danger },
});
