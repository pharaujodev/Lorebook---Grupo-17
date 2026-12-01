import React, { createContext, useCallback, useEffect, useState, type PropsWithChildren, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CreditFlowContext } from '../../application/contexts/CreditFlowContext';
import { useCreditBalance } from '../../application/hooks/useCreditBalance';
import { useCreditStore } from '../../application/hooks/useCreditStore';
import type { CreditWalletApi } from '../../domain/ai/workChat';
import { suggestedCreditPackage, type CreditNeed, type CreditPackage, type CreditStoreApi } from '../../domain/credits/creditStore';
import { theme } from '../../theme';
import { CreditCheckoutScreen } from '../screens/CreditCheckoutScreen';
import { CreditStoreScreen } from '../screens/CreditStoreScreen';
import { ChatCreditStatement } from './CreditHistory';
import { InsufficientCreditsDialog } from './InsufficientCreditsDialog';

type Route = { kind: 'warning'; need: CreditNeed } | { kind: 'store' | 'wallet' }
  | { kind: 'checkout'; pack: CreditPackage; fromStore: boolean };
const titles = { warning: 'Créditos insuficientes', store: 'Loja de créditos', wallet: 'Carteira de créditos', checkout: 'Concluir compra' };

export const EditorCreditSurface = createContext<{
  body: ReactNode; back: () => void; close: () => void;
} | null>(null);

export function CreditFlowHost({ api, children }: PropsWithChildren<{ api: CreditStoreApi & CreditWalletApi }>) {
  const [route, setRoute] = useState<Route | null>(null);
  const [revision, setRevision] = useState(0);
  const [inEditor, setInEditor] = useState(false);
  const store = useCreditStore(api, route !== null && route.kind !== 'wallet');
  // No celular, loja, checkout e extrato ocupam a tela inteira; o aviso continua como diálogo.
  const compact = useWindowDimensions().width < 640;
  const fullScreen = compact && route !== null && route.kind !== 'warning';
  const wallet = useCreditBalance(api);
  const routeKind = route?.kind;
  useEffect(() => { if (routeKind) void wallet.refresh(); }, [routeKind, wallet.refresh]);

  const close = useCallback(() => {
    setRoute(null);
    setInEditor(false);
  }, []);

  const onPaid = useCallback(() => {
    setRevision((value) => value + 1);
    void store.reload();
    void wallet.refresh();
  }, [store.reload, wallet.refresh]);

  function back() {
    if (route?.kind === 'checkout' && route.fromStore) {
      setRoute({ kind: 'store' });
      void store.reload();
    } else close();
  }

  const showInsufficientCredits = useCallback((need: CreditNeed) => {
    setInEditor(need.origin === 'editor');
    setRoute({ kind: 'warning', need });
  }, []);

  const need = route?.kind === 'warning'
    ? { ...route.need, balance: route.need.balance ?? store.wallet?.balance ?? null } : null;

  const body = route ? (
    <SafeAreaView style={[styles.scrim, fullScreen && styles.scrimFull]} edges={fullScreen ? ['top', 'bottom'] : []}>
      <View style={[styles.panel, fullScreen && styles.panelFull]} accessibilityViewIsModal>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>{titles[route.kind]}</Text>
          <Pressable accessibilityRole="button" onPress={back} style={styles.close}>
            <Text style={styles.label}>{route.kind === 'checkout' && route.fromStore ? 'Voltar' : 'Fechar'}</Text>
          </Pressable>
        </View>
        {need ? <InsufficientCreditsDialog need={need} loading={store.loading}
          suggested={!store.loading && !store.error && store.catalog?.paymentMode === 'simulated'
            ? suggestedCreditPackage(store.catalog.packages, need.cost, need.balance) : undefined}
          onBuy={(pack) => setRoute({ kind: 'checkout', pack, fromStore: false })}
          onShowPackages={() => setRoute({ kind: 'store' })} onDismiss={close} /> : null}
        {route.kind === 'store' ? <CreditStoreScreen catalog={store.catalog} balance={store.wallet?.balance}
          loading={store.loading} error={store.error} onReload={() => void store.reload()}
          onSelect={(pack) => setRoute({ kind: 'checkout', pack, fromStore: true })} /> : null}
        {route.kind === 'wallet' ? <View style={styles.wallet}>
          <ChatCreditStatement api={api} />
          <Pressable accessibilityRole="button" onPress={() => setRoute({ kind: 'store' })} style={styles.walletLink}>
            <Text style={styles.label}>Loja de créditos</Text>
          </Pressable>
        </View> : null}
        {route.kind === 'checkout' && store.catalog ? <CreditCheckoutScreen key={route.pack.code} api={api}
          pack={route.pack} paymentMode={store.catalog.paymentMode} onPaid={onPaid} onReturn={close} /> : null}
      </View>
    </SafeAreaView>
  ) : null;

  return <CreditFlowContext.Provider value={{
    purchaseRevision: revision, showInsufficientCredits,
    balance: wallet.balance ?? store.wallet?.balance ?? null, refreshBalance: wallet.refresh,
    openCreditStore: () => { setInEditor(false); setRoute({ kind: 'store' }); },
    openCreditWallet: () => { setInEditor(false); setRoute({ kind: 'wallet' }); },
  }}>
    <EditorCreditSurface.Provider value={inEditor && body ? { body, back, close } : null}>{children}</EditorCreditSurface.Provider>
    {!inEditor && body ? <Modal visible transparent animationType={fullScreen ? 'slide' : 'fade'} onRequestClose={back}>{body}</Modal> : null}
  </CreditFlowContext.Provider>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.md, backgroundColor: theme.colors.scrim },
  scrimFull: { padding: 0, backgroundColor: theme.colors.background },
  panel: { width: '100%', maxWidth: 560, maxHeight: '92%', overflow: 'hidden',
    backgroundColor: theme.colors.background, borderRadius: theme.radius.lg },
  panelFull: { flex: 1, maxWidth: '100%', maxHeight: '100%', borderRadius: 0 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderBottomWidth: 1, borderColor: theme.colors.border, paddingHorizontal: theme.spacing.lg, gap: 12 },
  title: { flexShrink: 1, color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 22, paddingVertical: 8 },
  close: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  label: { color: theme.colors.primary, fontWeight: '700' },
  wallet: { minHeight: 0, flexShrink: 1 },
  walletLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderColor: theme.colors.border },
});
