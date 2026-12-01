import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useOrderStatus } from '../../application/hooks/useOrderStatus';
import {
  creditQuantity, formatCreditPrice, pricePerCredit, type CreditOrderStatus, type CreditPackage, type CreditStoreApi,
} from '../../domain/credits/creditStore';
import { theme } from '../../theme';
import { AppButton } from '../components/FormControls';

/** Checkout simulado: resumo, método, pagamento e o acompanhamento do pedido até a liberação dos créditos. */
export function CreditCheckoutScreen({ api, pack, paymentMode, onPaid, onReturn }: {
  api: CreditStoreApi; pack: CreditPackage; paymentMode: string; onPaid: () => void; onReturn: () => void;
}) {
  const [decline, setDecline] = useState(false);
  const { order, started, loading, error, pay, reset } = useOrderStatus(api, pack.code);
  const simulated = paymentMode === 'simulated';
  const reported = useRef<string | null>(null);
  const status = order?.status;
  const credits = order?.credits ?? pack.credits;
  const price = formatCreditPrice(order?.priceCents ?? pack.priceCents);

  useEffect(() => {
    if (order?.status === 'PAID' && reported.current !== order.id) {
      reported.current = order.id;
      onPaid();
    }
  }, [order, onPaid]);

  if (status === 'PAID' && order) {
    return (
      <ScrollView contentContainerStyle={[styles.body, styles.center]}>
        <View accessibilityLiveRegion="polite" style={styles.result}>
          <View style={[styles.resultIcon, styles.successIcon]}><Text style={styles.successMark}>✓</Text></View>
          <Text accessibilityRole="header" style={styles.resultTitle}>Compra aprovada</Text>
          <Text style={styles.gain}>+{creditQuantity(order.credits)}</Text>
          <Text style={styles.resultText}>Novo saldo: {creditQuantity(order.balance)}</Text>
        </View>
        <AppButton label="Voltar a escrever" onPress={onReturn} />
      </ScrollView>
    );
  }

  if (status === 'DECLINED' || status === 'EXPIRED') {
    return (
      <ScrollView contentContainerStyle={[styles.body, styles.center]}>
        <View accessibilityRole="alert" style={styles.result}>
          <View style={[styles.resultIcon, styles.failIcon]}><Text style={styles.failMark}>!</Text></View>
          <Text accessibilityRole="header" style={styles.resultTitle}>
            {status === 'DECLINED' ? 'Pagamento recusado' : 'Pedido expirado'}
          </Text>
          <Text style={styles.resultText}>
            {status === 'DECLINED' ? 'Nenhum crédito foi cobrado nem liberado.' : 'O prazo para pagar acabou. Nenhum crédito foi cobrado.'}
          </Text>
        </View>
        <AppButton label="Tentar novamente" onPress={() => { reset(); setDecline(false); }} />
        <AppButton label="Voltar" secondary onPress={onReturn} />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.summary}>
        <Text style={styles.summaryEyebrow}>Você está comprando</Text>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryCredits}>{credits.toLocaleString('pt-BR')}</Text>
          <Text style={styles.summaryUnit}>créditos</Text>
        </View>
        <View style={styles.summaryFooter}>
          <Text style={styles.summaryPrice}>{price}</Text>
          <Text style={styles.summaryPer}>{pricePerCredit(pack)}</Text>
        </View>
      </View>

      {simulated ? <Text style={styles.notice}>Pagamento simulado: nenhuma cobrança real</Text> : null}

      <Steps status={status} />

      {status === 'PENDING' ? (
        <View style={styles.qrCard} accessibilityLiveRegion="polite">
          <SimulationQr sample={order?.payment?.qrExample ?? 'EXEMPLO-LOREBOOK'} />
          <View style={styles.waiting}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={styles.waitingText}>Aguardando a confirmação do banco simulado…</Text>
          </View>
        </View>
      ) : (
        <>
          <Text style={styles.label}>Forma de pagamento</Text>
          <View style={styles.method} accessibilityRole="radio" accessibilityState={{ checked: true }}
            accessibilityLabel="Pix, simulado, selecionado">
            <View style={styles.radio}><View style={styles.radioDot} /></View>
            <View style={styles.methodTexts}>
              <Text style={styles.methodTitle}>Pix</Text>
              <Text style={styles.methodHint}>Aprovação em poucos segundos</Text>
            </View>
            {simulated ? <Text style={styles.methodTag}>simulado</Text> : null}
          </View>
          {simulated ? (
            <View style={styles.demo}>
              <View style={styles.demoTexts}>
                <Text style={styles.demoTitle}>Modo demonstração</Text>
                <Text style={styles.demoHint}>Simular pagamento recusado</Text>
              </View>
              <Switch accessibilityLabel="Simular pagamento recusado" value={decline} disabled={started}
                onValueChange={setDecline} trackColor={{ true: theme.colors.primary }} />
            </View>
          ) : null}
        </>
      )}

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {status === 'PENDING' ? (
        loading ? null : <AppButton label="Consultar pedido" secondary onPress={() => void pay(simulated ? decline : undefined)} />
      ) : (
        <AppButton label={`Pagar ${price}`} busy={loading} disabled={!simulated}
          onPress={() => void pay(simulated ? decline : undefined)} />
      )}
    </ScrollView>
  );
}

/** Pedido criado → aguardando pagamento → créditos liberados. */
function Steps({ status }: { status?: CreditOrderStatus }) {
  const reached = status === 'PENDING' ? 1 : 0;
  const steps = ['Pedido', 'Pagamento', 'Créditos'];
  return (
    <View style={styles.steps} accessibilityLabel={reached ? 'Etapa: aguardando pagamento' : 'Etapa: revisar pedido'}>
      {steps.map((label, index) => {
        const done = index < reached;
        const current = index === reached;
        return (
          <React.Fragment key={label}>
            {index > 0 ? <View style={[styles.stepLine, index <= reached && styles.stepLineDone]} /> : null}
            <View style={styles.step}>
              <View style={[styles.stepDot, done && styles.stepDone, current && styles.stepCurrent]}>
                <Text style={[styles.stepNumber, (done || current) && styles.stepNumberActive]}>{done ? '✓' : index + 1}</Text>
              </View>
              <Text style={[styles.stepLabel, current && styles.stepLabelCurrent]}>{label}</Text>
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
}

function SimulationQr({ sample }: { sample: string }) {
  const size = 15;
  const pixels = Array.from({ length: size * size }, (_, index) => {
    const row = Math.floor(index / size), col = index % size;
    const finder = (r: number, c: number) => r < 4 && c < 4;
    const corner = finder(row, col) || finder(row, size - 1 - col) || finder(size - 1 - row, col);
    const dark = corner || (sample.charCodeAt(index % sample.length) * (index + 3)) % 7 < 3;
    return <View key={index} style={[styles.pixel, dark && styles.darkPixel]} />;
  });
  return (
    <View style={styles.qrWrap}>
      <View accessibilityRole="image" accessibilityLabel="QR de exemplo, ilustrativo" style={styles.matrix}>{pixels}</View>
      <Text style={styles.qrCaption}>QR fictício · apenas ilustrativo</Text>
    </View>
  );
}

const PIXEL = 10;
const styles = StyleSheet.create({
  body: { padding: theme.spacing.lg, paddingBottom: theme.spacing.xxl, gap: theme.spacing.md, width: '100%', maxWidth: 560, alignSelf: 'center' },
  center: { flexGrow: 1, justifyContent: 'center' },
  summary: {
    backgroundColor: theme.colors.navigation, borderRadius: 18, padding: 20,
    borderLeftWidth: 3, borderLeftColor: theme.colors.copper,
  },
  summaryEyebrow: { color: theme.colors.copper, fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  summaryRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  summaryCredits: { color: theme.colors.onNavigation, fontFamily: theme.font.editorial, fontSize: 46, lineHeight: 54 },
  summaryUnit: { color: theme.colors.onNavigationMuted, fontSize: 16, fontWeight: '600' },
  summaryFooter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8, paddingTop: 10,
    borderTopWidth: 1, borderTopColor: theme.colors.navigationBorder,
  },
  summaryPrice: { color: theme.colors.onNavigation, fontSize: 20, fontWeight: '800' },
  summaryPer: { color: theme.colors.onNavigationMuted, fontSize: 12 },
  notice: {
    overflow: 'hidden', color: theme.colors.warning, backgroundColor: theme.colors.warningSoft, fontSize: 13,
    fontWeight: '700', textAlign: 'center', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10,
  },
  steps: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 4, paddingVertical: 4 },
  step: { alignItems: 'center', gap: 4, width: 74 },
  stepDot: {
    width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface,
  },
  stepDone: { backgroundColor: theme.colors.success, borderColor: theme.colors.success },
  stepCurrent: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  stepNumber: { fontSize: 13, fontWeight: '700', color: theme.colors.textMuted },
  stepNumberActive: { color: theme.colors.white },
  stepLabel: { fontSize: 12, color: theme.colors.textMuted },
  stepLabelCurrent: { color: theme.colors.text, fontWeight: '700' },
  stepLine: { flex: 1, height: 2, backgroundColor: theme.colors.border, marginTop: 13 },
  stepLineDone: { backgroundColor: theme.colors.success },
  label: { fontSize: 14, fontWeight: '700', color: theme.colors.text, marginTop: 4 },
  method: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, padding: 14, borderRadius: 14,
    borderWidth: 2, borderColor: theme.colors.primary, backgroundColor: theme.colors.surface,
  },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.primary },
  methodTexts: { flex: 1 },
  methodTitle: { fontSize: 16, fontWeight: '700', color: theme.colors.text },
  methodHint: { fontSize: 12, color: theme.colors.textMuted, marginTop: 2 },
  methodTag: {
    overflow: 'hidden', fontSize: 11, fontWeight: '700', color: theme.colors.warning, backgroundColor: theme.colors.warningSoft,
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999,
  },
  demo: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.colors.border,
  },
  demoTexts: { flex: 1 },
  demoTitle: { fontSize: 12, fontWeight: '700', color: theme.colors.textMuted },
  demoHint: { fontSize: 14, color: theme.colors.text, marginTop: 2 },
  qrCard: {
    alignItems: 'center', gap: 14, padding: 18, borderRadius: 16, backgroundColor: theme.colors.surface,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  qrWrap: { alignItems: 'center', gap: 8 },
  matrix: {
    width: PIXEL * 15 + 16, padding: 8, flexDirection: 'row', flexWrap: 'wrap',
    backgroundColor: theme.colors.white, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border,
  },
  pixel: { width: PIXEL, height: PIXEL },
  darkPixel: { backgroundColor: theme.colors.text },
  qrCaption: { fontSize: 12, color: theme.colors.textMuted },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  waitingText: { flexShrink: 1, fontSize: 14, color: theme.colors.text },
  error: { color: theme.colors.danger, lineHeight: 21 },
  result: { alignItems: 'center', gap: 8, paddingVertical: theme.spacing.lg },
  resultIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  successIcon: { backgroundColor: theme.colors.successSoft },
  failIcon: { backgroundColor: theme.colors.dangerSoft },
  successMark: { fontSize: 34, color: theme.colors.success, fontWeight: '800' },
  failMark: { fontSize: 34, color: theme.colors.danger, fontWeight: '800' },
  resultTitle: { fontFamily: theme.font.editorial, fontSize: 28, color: theme.colors.text, textAlign: 'center' },
  gain: { fontSize: 22, fontWeight: '800', color: theme.colors.success },
  resultText: { fontSize: 15, lineHeight: 22, color: theme.colors.textMuted, textAlign: 'center' },
});
