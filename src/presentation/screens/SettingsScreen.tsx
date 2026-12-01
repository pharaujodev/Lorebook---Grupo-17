import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FeedbackState } from '../components/FeedbackState';
import appConfig from '../../../app.json';
import { theme } from '../../theme';
import { AccountCard } from '../components/AccountCard';
import { AuthButton } from '../components/AuthForm';
import { useAuth } from '../../application/contexts/AuthContext';
import { canAccessAdminPanel } from '../../domain/permissions/permissions';

export function SettingsScreen({ onOpenAdmin, onOpenSync }: { onOpenAdmin: () => void; onOpenSync?: () => void }) {
  const { user } = useAuth();
  const [preview, setPreview] = useState<'loading' | 'empty' | 'error' | 'success'>('empty');
  const examples = {
    loading: { title: 'Abrindo sua história', message: 'Reunindo os capítulos e preparando seu espaço de escrita.' },
    empty: { title: 'Sua primeira página espera', message: 'Uma cena, uma voz, uma ideia. Todo manuscrito começa com um primeiro capítulo.' },
    error: { title: 'Uma pausa inesperada', message: 'Não conseguimos carregar os capítulos. Você pode tentar novamente.' },
    success: { title: 'Mais uma página guardada', message: 'O texto e o status do capítulo foram salvos no dispositivo.' }
  };
  return (
    <ScrollView contentContainerStyle={styles.root}>
      <AccountCard />
      {onOpenSync ? <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Sincronização</Text>
        <Text style={styles.text}>Escolha quais obras vincular à conta online.</Text>
        <AuthButton label="Gerenciar sincronização" onPress={onOpenSync} />
      </View> : null}
      {canAccessAdminPanel(user) ? <View style={styles.card}>
        <Text style={styles.title}>Administração</Text>
        <Text style={styles.text}>Consulte usuários e verifique o banco local.</Text>
        <AuthButton label="Painel administrativo" onPress={onOpenAdmin} />
      </View> : null}
      <View style={styles.card}><Text accessibilityRole="header" style={styles.title}>Aplicativo</Text><Text style={styles.text}>LoreBook · versão {appConfig.expo.version}</Text><Text style={styles.text}>Obras, capítulos e planejamento salvos neste dispositivo.</Text></View>
      <View style={styles.card}>
        <Text style={styles.title}>Prévia dos estados</Text>
        <Text style={styles.text}>Demonstração visual do protótipo. Os exemplos abaixo não alteram suas obras.</Text>
        <View style={styles.options}>
          {(['loading', 'empty', 'error', 'success'] as const).map((kind) => <Pressable key={kind} accessibilityRole="tab" accessibilityState={{ selected: preview === kind }} onPress={() => setPreview(kind)} style={[styles.option, preview === kind && styles.active]}>
            <Text style={[styles.optionText, preview === kind && styles.activeText]}>{ { loading: 'Carregando', empty: 'Vazio', error: 'Erro', success: 'Sucesso' }[kind]}</Text>
          </Pressable>)}
        </View>
      </View>
      {preview === 'loading' ? <AuthButton label="Concluir simulação de carregamento" secondary onPress={() => setPreview('success')} /> : null}
      <View style={styles.preview}>
        <FeedbackState kind={preview} {...examples[preview]}
          actionLabel={preview === 'error' ? 'Simular nova tentativa' : undefined}
          onAction={preview === 'error' ? () => setPreview('loading') : undefined} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { padding: theme.layout.page, paddingBottom: theme.spacing.xxl, maxWidth: theme.layout.maxWidth, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, padding: 16, marginBottom: 12 },
  title: { fontFamily: theme.font.editorial, fontSize: 22, color: theme.colors.text },
  text: { color: theme.colors.textMuted, marginTop: theme.spacing.sm, fontSize: theme.typography.label, lineHeight: 22 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 16 },
  option: { paddingHorizontal: 12, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: theme.colors.surfaceMuted },
  active: { backgroundColor: theme.colors.primary },
  optionText: { color: theme.colors.text, fontSize: 12 },
  activeText: { color: theme.colors.white },
  preview: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.lg }
});
