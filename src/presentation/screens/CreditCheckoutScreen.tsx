import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useOrderStatus } from '../../application/hooks/useOrderStatus';
import { creditQuantity, formatCreditPrice, type CreditPackage, type CreditStoreApi } from '../../domain/credits/creditStore';
import { theme } from '../../theme';
import { AppButton } from '../components/FormControls';

export function CreditCheckoutScreen({ api, pack, paymentMode, onPaid, onReturn }: {
  api: CreditStoreApi; pack: CreditPackage; paymentMode: string; onPaid: () => void; onReturn: () => void;
}) {
  const [decline, setDecline] = useState(false);
  const { order, started, loading, error, pay, reset } = useOrderStatus(api, pack.code);
  const simulated = paymentMode === 'simulated';
  const reported = useRef<string | null>(null);
  const status = order?.status;
  const paid = status === 'PAID';
  const unsuccessful = status === 'DECLINED' || status === 'EXPIRED';

  useEffect(() => {
    if (order?.status === 'PAID' && reported.current !== order.id) {
      reported.current = order.id;
      onPaid();
    }
  }, [order, onPaid]);

  return <View style={styles.root}>
    {simulated ? <Text accessibilityRole="alert" style={styles.notice}>Pagamento simulado: nenhuma cobrança real</Text> : null}
    <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.summary}>
        <Text style={styles.title}>{order?.packageName ?? pack.name}</Text>
        <Text style={styles.bodyText}>{formatCreditPrice(order?.priceCents ?? pack.priceCents)}</Text>
        {simulated ? <Text style={styles.detail}>Pix simulado</Text> : null}
      </View>
      {simulated && !paid && !unsuccessful ? <>
        <SimulationQr sample={order?.payment?.qrExample ?? 'EXEMPLO-LOREBOOK'} />
        <View style={styles.switchRow}>
          <Text style={styles.bodyText}>Simular pagamento recusado</Text>
          <Switch style={styles.toggle} accessibilityLabel="Simular pagamento recusado" value={decline}
            disabled={started} onValueChange={setDecline} trackColor={{ true: theme.colors.primary }} />
        </View>
      </> : null}
      {status === 'PENDING' ? <Text accessibilityLiveRegion="polite" style={styles.detail}>Aguardando confirmação do pagamento…</Text> : null}
      {paid && order ? <View accessibilityLiveRegion="polite" style={styles.summary}>
        <Text style={styles.approved}>Aprovado</Text>
        <Text style={styles.bodyText}>Novo saldo · {creditQuantity(order.balance)}</Text>
      </View> : null}
      {unsuccessful ? <Text accessibilityRole="alert" style={styles.error}>
        {status === 'DECLINED' ? 'Pagamento recusado.' : 'Pedido expirado. Tente novamente.'}
      </Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {paid ? <AppButton label="Concluir e voltar" onPress={onReturn} /> : unsuccessful
        ? <AppButton label="Tentar novamente" onPress={() => { reset(); setDecline(false); }} />
        : <AppButton label={started && !loading ? 'Consultar pedido' : 'Pagar'} busy={loading} disabled={!simulated}
          onPress={() => void pay(simulated ? decline : undefined)} />}
    </ScrollView>
  </View>;
}

function SimulationQr({ sample }: { sample: string }) {
  const pixels = Array.from({ length: 121 }, (_, index) => {
    const row = Math.floor(index / 11), col = index % 11;
    const corner = (row < 3 && col < 3) || (row < 3 && col > 7) || (row > 7 && col < 3);
    return <View key={index} style={[styles.pixel,
      (corner || (sample.charCodeAt(index % sample.length) * (index + 1)) % 7 < 3) && styles.darkPixel]} />;
  });
  return <View style={styles.example}>
    <View accessibilityRole="image" accessibilityLabel="Exemplo de QR, ilustrativo" style={styles.matrix}>{pixels}</View>
    <Text style={styles.detail}>QR fictício · exemplo</Text>
  </View>;
}

const styles = StyleSheet.create({
  toggle: { minWidth: 44, minHeight: 44 },
  root: { minHeight: 0, flexShrink: 1 },
  notice: { color: theme.colors.primary, fontWeight: '700', fontSize: 15, lineHeight: 21,
    backgroundColor: theme.colors.primarySoft, padding: theme.spacing.md },
  body: { padding: theme.spacing.lg, gap: theme.spacing.md },
  summary: { backgroundColor: theme.colors.surfaceMuted, padding: theme.spacing.md, borderRadius: theme.radius.md, gap: 5 },
  title: { color: theme.colors.text, fontSize: 18, fontWeight: '700' },
  bodyText: { flexShrink: 1, color: theme.colors.text, fontSize: 15, lineHeight: 22 },
  detail: { color: theme.colors.textMuted, fontSize: 14, lineHeight: 20 },
  approved: { color: theme.colors.success, fontWeight: '700', fontSize: 18 },
  error: { color: theme.colors.danger, lineHeight: 21 },
  switchRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  example: { alignItems: 'center', gap: 6 },
  matrix: { width: 99, height: 99, flexDirection: 'row', flexWrap: 'wrap', backgroundColor: theme.colors.white },
  pixel: { width: 9, height: 9 },
  darkPixel: { backgroundColor: theme.colors.text },
});
