import React, { useCallback, useEffect, useRef, useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { CreditGrant, CreditWallet, AiAdminApi } from '../../domain/ai/workChat';
import { OnlineApiProblem } from '../../infrastructure/api/onlineApi';
import { theme } from '../../theme';
import { CreditHistory } from './CreditHistory';
import { AppButton, AppField } from './FormControls';

function errorMessage(failure: unknown, fallback: string) {
  return failure instanceof Error ? failure.message : fallback;
}

export function AccountCreditsCard({ api, userId }: { api: AiAdminApi; userId: string }) {
  const [wallet, setWallet] = useState<CreditWallet | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<CreditGrant | null>(null);
  const lock = useRef(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setError('');
    try {
      const result = await api.userCredits(userId, signal);
      if (!signal?.aborted) setWallet(result);
    } catch (failure) {
      if (!signal?.aborted) setError(errorMessage(failure, 'Não foi possível abrir a carteira da conta.'));
    }
  }, [api, userId]);

  useEffect(() => {
    const request = new AbortController();
    void load(request.signal);
    return () => request.abort();
  }, [load]);

  async function grant() {
    if (lock.current) return;
    const credits = Number(amount);
    if (!pending && (!Number.isInteger(credits) || credits < 1 || credits > 1000 || !reason.trim())) {
      setError('Informe de 1 a 1.000 créditos e uma justificativa.');
      return;
    }
    const input = pending ?? { id: randomUUID(), credits, reason: reason.trim() };
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setWallet(await api.grant(userId, input));
      setAmount('');
      setReason('');
      setPending(null);
      setNotice('Créditos concedidos.');
    } catch (failure) {
      if (!(failure instanceof OnlineApiProblem)) setPending(input);
      else setPending(null);
      setError(errorMessage(failure, 'Não foi possível conceder os créditos. Repita a mesma solicitação.'));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>Créditos de IA</Text>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
    {wallet ? <>
      <View style={styles.fields}>
        <AppField label="Quantidade de créditos" value={amount} maxLength={4} keyboardType="number-pad"
          onChangeText={(value) => setAmount(value.replace(/\D/g, ''))} editable={!busy && !pending} />
        <AppField label="Justificativa" value={reason} maxLength={240} editable={!busy && !pending}
          placeholder="Ex. Teste do Chat da Obra" onChangeText={setReason} />
        <AppButton label={pending ? 'Repetir a concessão' : 'Conceder créditos'} busy={busy} onPress={() => void grant()} />
      </View>
      <CreditHistory wallet={wallet} admin />
    </> : error ? <AppButton label="Tentar novamente" secondary onPress={() => void load()} /> :
      <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Carregando carteira" />}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border,
    borderRadius: theme.radius.md, padding: 16, marginVertical: 10 },
  title: { color: theme.colors.text, fontSize: 24, fontFamily: theme.font.editorial, marginBottom: 5 },
  text: { color: theme.colors.textMuted, fontSize: 14, lineHeight: 22, marginTop: 3 },
  error: { color: theme.colors.danger, fontSize: 14, lineHeight: 21 },
  notice: { color: theme.colors.success, fontSize: 14, lineHeight: 21 },
  fields: { paddingBottom: 16, marginBottom: 14, borderBottomWidth: 1, borderColor: theme.colors.border },
});
