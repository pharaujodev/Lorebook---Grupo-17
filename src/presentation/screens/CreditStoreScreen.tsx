import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { creditQuantity, formatCreditPrice, type CreditCatalog, type CreditPackage } from '../../domain/credits/creditStore';
import { theme } from '../../theme';
import { AppButton } from '../components/FormControls';

export function CreditStoreScreen({ catalog, balance, loading, error, onSelect, onReload }: {
  catalog: CreditCatalog | null; balance?: number; loading: boolean; error: string;
  onSelect: (pack: CreditPackage) => void; onReload: () => void;
}) {
  return <ScrollView contentContainerStyle={styles.body}>
    <Text accessibilityLabel="Saldo atual" style={styles.balance}>{balance === undefined ? 'Consultando saldo…' : creditQuantity(balance)}</Text>
    {error ? <View>
      <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
      <AppButton label="Tentar novamente" onPress={onReload} secondary />
    </View> : loading ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Carregando pacotes" /> :
      catalog?.packages.map((pack) => <View key={pack.code} style={[styles.card, pack.featured && styles.featured]}>
        <View style={styles.line}>
          <Text style={styles.name}>{pack.name}</Text>
          {pack.featured ? <Text style={styles.badge}>Mais escolhido</Text> : null}
        </View>
        <Text style={styles.price}>{formatCreditPrice(pack.priceCents)}</Text>
        <AppButton label={'Escolher ' + pack.name} disabled={catalog.paymentMode !== 'simulated'}
          secondary={!pack.featured} onPress={() => onSelect(pack)} />
      </View>)}
    {!loading && !error && catalog?.packages.length === 0 ? <Text style={styles.note}>Nenhum pacote disponível.</Text> : null}
    {catalog && catalog.paymentMode !== 'simulated' ? <Text style={styles.note}>Compras indisponíveis no momento.</Text> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  body: { padding: theme.spacing.lg, gap: theme.spacing.md },
  balance: { color: theme.colors.primary, fontFamily: theme.font.editorial, fontSize: 24 },
  card: { padding: theme.spacing.md, borderWidth: 1, borderColor: theme.colors.border,
    borderRadius: theme.radius.md, backgroundColor: theme.colors.surface },
  featured: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  name: { color: theme.colors.text, fontSize: 17, fontWeight: '700' },
  price: { color: theme.colors.text, fontSize: 17, marginTop: 6 },
  badge: { color: theme.colors.primary, fontSize: 13, fontWeight: '700' },
  error: { color: theme.colors.danger, lineHeight: 21 },
  note: { color: theme.colors.textMuted, lineHeight: 21 },
});
