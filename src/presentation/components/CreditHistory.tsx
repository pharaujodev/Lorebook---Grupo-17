import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { editorActionLabel } from '../../domain/ai/editorActions';
import type { CreditEntry, CreditWallet, CreditWalletApi } from '../../domain/ai/workChat';
import type { CreditUsageSummary } from '../../domain/credits/creditUsage';
import { theme } from '../../theme';
import { CreditUsageChart } from './CreditUsageChart';

const labels = { GRANT: 'Créditos concedidos', RESERVED: 'Resposta em andamento', CHARGED: 'Resposta do chat', REFUNDED: 'Crédito devolvido' };
const failures: Record<string, string> = {
  PROVIDER_ACCESS: 'Acesso recusado pelo provedor', PROVIDER_BILLING: 'Restrição de cobrança no provedor',
  PROVIDER_MODEL: 'Modelo indisponível no provedor', PROVIDER_REQUEST: 'Solicitação recusada pelo provedor',
  PROVIDER_NETWORK: 'Falha de conexão com o provedor', PROVIDER_TLS: 'Falha TLS na conexão com o provedor',
  TIMEOUT: 'Tempo esgotado', PROVIDER_AUTH: 'Autenticação no provedor', PROVIDER_LIMIT: 'Limite do provedor',
  PROVIDER_BLOCKED: 'Geração bloqueada pelo provedor', INVALID_RESPONSE: 'Resposta inválida', INCOMPLETE_RESPONSE: 'Resposta incompleta', SAVE_ERROR: 'Falha ao salvar',
  PROJECT_UNAVAILABLE: 'Obra indisponível', ACCOUNT_UNAVAILABLE: 'Conta indisponível', INTERRUPTED: 'Solicitação interrompida', PROVIDER_ERROR: 'Falha no provedor',
};

function entryLabel(entry: CreditEntry): string {
  if (entry.kind === 'GRANT') {
    if (entry.source === 'WELCOME') return 'Boas-vindas';
    if (entry.source === 'PURCHASE') return 'Compra: ' + (entry.reason ?? 'Pacote de créditos');
    return 'Concessão da equipe';
  }
  const action = editorActionLabel(entry.action);
  return action && entry.kind === 'CHARGED' ? 'IA no editor: ' + action : labels[entry.kind];
}

export function CreditHistory({ wallet, admin = false, usage }: {
  wallet: CreditWallet; admin?: boolean; usage?: CreditUsageSummary | null;
}) {
  return <>
    <Text style={styles.balance} accessibilityRole="header">{wallet.balance.toLocaleString('pt-BR')} {wallet.balance === 1 ? 'crédito' : 'créditos'}</Text>
    {usage ? <CreditUsageChart summary={usage} /> : null}
    {wallet.entries.length === 0 ? <Text style={styles.detail}>Nenhuma movimentação registrada.</Text> : null}
    {wallet.entries.map((entry) => (
      <View key={entry.kind + entry.id} style={styles.entry}>
        <View style={styles.row}>
          <Text style={styles.label}>{entryLabel(entry)}</Text>
          <Text style={[styles.amount, entry.kind === 'CHARGED' && styles.debit]}>
            {entry.kind === 'GRANT' || entry.kind === 'REFUNDED' ? '+' : '−'}{entry.credits}
          </Text>
        </View>
        <Text style={styles.detail}>{new Date(entry.createdAt).toLocaleString('pt-BR')}</Text>
        {entry.reason && entry.source !== 'WELCOME' && entry.source !== 'PURCHASE' ? <Text style={styles.detail}>{entry.reason}</Text> : null}
        {admin && entry.grantedBy ? <Text selectable style={styles.detail}>Concedido por {entry.grantedBy}</Text> : null}
        {admin && (entry.inputTokens != null || entry.outputTokens != null) ? <Text style={styles.detail}>
          {[entry.inputTokens != null && entry.inputTokens + ' tokens de entrada',
            entry.outputTokens != null && entry.outputTokens + ' tokens de saída'].filter(Boolean).join(' · ')}
        </Text> : null}
        {admin && entry.failure ? <Text style={styles.detail}>{failures[entry.failure] ?? 'Falha na geração'}</Text> : null}
      </View>
    ))}
  </>;
}

export function ChatCreditStatement({ api }: { api: CreditWalletApi }) {
  const [wallet, setWallet] = useState<CreditWallet | null>(null);
  const [error, setError] = useState('');
  const [usage, setUsage] = useState<CreditUsageSummary | null>(null);
  useEffect(() => {
    const request = new AbortController();
    void api.wallet(request.signal).then((result) => {
      if (!request.signal.aborted) setWallet(result);
    }).catch((failure) => {
      if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : 'Não foi possível abrir o extrato.');
    });
    // O gráfico é complementar: se o resumo falhar, o extrato continua disponível.
    void api.usageSummary(request.signal).then((result) => {
      if (!request.signal.aborted) setUsage(result);
    }).catch(() => undefined);
    return () => request.abort();
  }, [api]);

  return <ScrollView contentContainerStyle={styles.statement}>
    {wallet ? <CreditHistory wallet={wallet} usage={usage} /> : error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> :
      <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Carregando extrato" />}
  </ScrollView>;
}

const styles = StyleSheet.create({
  statement: { padding: 16 },
  error: { color: theme.colors.danger, fontSize: 13, lineHeight: 19 },
  balance: { color: theme.colors.primary, fontFamily: theme.font.editorial, fontSize: 25, marginBottom: 6 },
  entry: { paddingVertical: 11, borderTopWidth: 1, borderColor: theme.colors.border },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  label: { flexShrink: 1, color: theme.colors.text, fontSize: 14, fontWeight: '700' },
  amount: { color: theme.colors.success, fontWeight: '700' },
  debit: { color: theme.colors.primary },
  detail: { marginTop: 3, color: theme.colors.textMuted, fontSize: 13, lineHeight: 20 },
});
