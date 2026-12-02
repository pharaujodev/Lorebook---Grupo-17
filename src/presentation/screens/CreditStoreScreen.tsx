import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  creditQuantity, creditUses, formatCreditPrice, packageSavings, pricePerCredit,
  type CreditCatalog, type CreditPackage,
} from '../../domain/credits/creditStore';
import { theme } from '../../theme';
import { AppButton } from '../components/FormControls';

const usage = [
  { label: 'Mensagem no chat da obra', cost: 1 },
  { label: 'Reescrever, diálogo ou emoção', cost: 1 },
  { label: 'Continuar daqui', cost: 2 },
];

/** Loja de créditos: saldo em destaque, pacotes comparáveis e quanto custa cada uso. */
export function CreditStoreScreen({ catalog, balance, loading, error, onSelect, onReload }: {
  catalog: CreditCatalog | null; balance?: number; loading: boolean; error: string;
  onSelect: (pack: CreditPackage) => void; onReload: () => void;
}) {
  const packages = [...(catalog?.packages ?? [])].filter((pack) => pack.active).sort((a, b) => a.credits - b.credits);
  const purchasable = catalog?.paymentMode === 'simulated';

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.hero} accessibilityLabel={balance === undefined ? 'Consultando saldo' : `Saldo atual: ${creditQuantity(balance)}`}>
        <Text style={styles.heroEyebrow}>Seu saldo</Text>
        <View style={styles.heroAmountRow}>
          <Text style={styles.heroAmount}>{balance === undefined ? '—' : balance.toLocaleString('pt-BR')}</Text>
          <Text style={styles.heroUnit}>{balance === 1 ? 'crédito' : 'créditos'}</Text>
        </View>
        <Text style={styles.heroCaption}>Créditos movem o chat da obra e a IA do editor.</Text>
      </View>

      <Text accessibilityRole="header" style={styles.section}>Escolha um pacote</Text>
      {error ? (
        <View style={styles.errorBox}>
          <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
          <AppButton label="Tentar novamente" onPress={onReload} secondary />
        </View>
      ) : loading && !catalog ? (
        <ActivityIndicator style={styles.loading} color={theme.colors.primary} accessibilityLabel="Carregando pacotes" />
      ) : packages.length === 0 ? (
        <Text style={styles.note}>Nenhum pacote disponível no momento.</Text>
      ) : packages.map((pack) => (
        <PackageCard key={pack.code} pack={pack} savings={packageSavings(pack, packages)} disabled={!purchasable}
          onPress={() => onSelect(pack)} />
      ))}
      {catalog && !purchasable ? <Text style={styles.note}>Compras indisponíveis no momento.</Text> : null}

      <View style={styles.usage}>
        <Text accessibilityRole="header" style={styles.usageTitle}>Quanto custa cada uso</Text>
        {usage.map((item) => (
          <View key={item.label} style={styles.usageRow}>
            <Text style={styles.usageLabel}>{item.label}</Text>
            <Text style={styles.usageCost}>{creditQuantity(item.cost)}</Text>
          </View>
        ))}
        <Text style={styles.usageNote}>Se a IA falhar, o crédito volta automaticamente.</Text>
      </View>

      {purchasable ? <Text style={styles.simulated}>Pagamento simulado para demonstração: nenhuma cobrança real.</Text> : null}
    </ScrollView>
  );
}

function PackageCard({ pack, savings, disabled, onPress }: {
  pack: CreditPackage; savings: number; disabled: boolean; onPress: () => void;
}) {
  const price = formatCreditPrice(pack.priceCents);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      accessibilityLabel={`${creditQuantity(pack.credits)} por ${price}${pack.featured ? ', mais escolhido' : ''}${savings ? `, economize ${savings}%` : ''}`}
      style={({ pressed }) => [styles.card, pack.featured && styles.featured, pressed && styles.cardPressed, disabled && styles.disabled]}>
      {pack.featured || savings ? (
        <View style={styles.badges}>
          {pack.featured ? <Text style={styles.featuredBadge}>Mais escolhido</Text> : null}
          {savings ? <Text style={styles.savingsBadge}>Economize {savings}%</Text> : null}
        </View>
      ) : null}
      <View style={styles.cardMain}>
        <View style={styles.cardCredits}>
          <Text style={styles.credits}>{pack.credits.toLocaleString('pt-BR')}</Text>
          <Text style={styles.creditsUnit}>créditos</Text>
        </View>
        <View style={styles.cardPrice}>
          <Text style={styles.price}>{price}</Text>
          <Text style={styles.perCredit}>{pricePerCredit(pack)}</Text>
        </View>
      </View>
      <Text style={styles.uses}>{creditUses(pack.credits)}</Text>
      <View style={[styles.cta, pack.featured && styles.ctaFeatured]}>
        <Text style={[styles.ctaText, pack.featured && styles.ctaTextFeatured]}>Comprar</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { padding: theme.spacing.lg, paddingBottom: theme.spacing.xxl, gap: theme.spacing.md, width: '100%', maxWidth: 560, alignSelf: 'center' },
  hero: {
    backgroundColor: theme.colors.navigation, borderRadius: 18, padding: 20, gap: 2,
    borderLeftWidth: 3, borderLeftColor: theme.colors.copper,
  },
  heroEyebrow: { color: theme.colors.copper, fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  heroAmountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  heroAmount: { color: theme.colors.onNavigation, fontFamily: theme.font.editorial, fontSize: 48, lineHeight: 56 },
  heroUnit: { color: theme.colors.onNavigationMuted, fontSize: 16, fontWeight: '600' },
  heroCaption: { color: theme.colors.onNavigationMuted, fontSize: 13, lineHeight: 19, marginTop: 2 },
  section: { fontFamily: theme.font.editorial, fontSize: 24, lineHeight: 30, color: theme.colors.text, marginTop: theme.spacing.sm },
  loading: { paddingVertical: theme.spacing.xl },
  card: {
    backgroundColor: theme.colors.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border,
    padding: 16, gap: 10,
  },
  featured: { borderWidth: 2, borderColor: theme.colors.copper, backgroundColor: '#FFF8EF' },
  cardPressed: { backgroundColor: theme.colors.surfaceMuted },
  disabled: { opacity: 0.5 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  featuredBadge: {
    overflow: 'hidden', fontSize: 12, fontWeight: '700', color: theme.colors.navigation,
    backgroundColor: theme.colors.copper, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999,
  },
  savingsBadge: {
    overflow: 'hidden', fontSize: 12, fontWeight: '700', color: theme.colors.success,
    backgroundColor: theme.colors.successSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999,
  },
  cardMain: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  cardCredits: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1 },
  credits: { fontFamily: theme.font.editorial, fontSize: 38, lineHeight: 44, color: theme.colors.primary },
  creditsUnit: { fontSize: 15, color: theme.colors.textMuted, fontWeight: '600' },
  cardPrice: { alignItems: 'flex-end' },
  price: { fontSize: 20, fontWeight: '800', color: theme.colors.text },
  perCredit: { fontSize: 12, color: theme.colors.textMuted, marginTop: 2 },
  uses: { fontSize: 13, lineHeight: 19, color: theme.colors.textMuted },
  cta: {
    minHeight: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: theme.colors.primary,
  },
  ctaFeatured: { backgroundColor: theme.colors.primary },
  ctaText: { fontSize: 15, fontWeight: '700', color: theme.colors.primary },
  ctaTextFeatured: { color: theme.colors.onPrimary },
  errorBox: { gap: theme.spacing.sm },
  error: { color: theme.colors.danger, lineHeight: 21 },
  note: { color: theme.colors.textMuted, lineHeight: 21 },
  usage: { marginTop: theme.spacing.sm, borderRadius: 14, backgroundColor: theme.colors.surfaceMuted, padding: 16, gap: 8 },
  usageTitle: { fontSize: 15, fontWeight: '700', color: theme.colors.text, marginBottom: 2 },
  usageRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  usageLabel: { flex: 1, fontSize: 14, color: theme.colors.text },
  usageCost: { fontSize: 14, fontWeight: '700', color: theme.colors.primary },
  usageNote: { fontSize: 12, color: theme.colors.textMuted, marginTop: 2 },
  simulated: { fontSize: 12, lineHeight: 18, color: theme.colors.textMuted, textAlign: 'center' },
});
