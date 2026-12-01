import React, { type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ChatAttachments } from '../../application/hooks/useChatAttachments';
import { MAX_CHAT_CONTEXT, planningContext } from '../../domain/ai/workChat';
import { theme } from '../../theme';
import { AppButton, AppField } from './FormControls';

export function ChatAttachmentFields({ attachments, wide, locked, children }: {
  attachments: ChatAttachments; wide: boolean; locked: boolean; children?: ReactNode;
}) {
  const { excerpt, setExcerpt, attached, entries, entryError, entryLoading, picker, showPicker, toggleEntry,
    context, contextTooLong } = attachments;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.contextContents}>
      {wide ? <Text accessibilityRole="header" style={styles.sectionTitle}>Contexto da mensagem</Text> : null}
      <Text style={styles.small}>Escolha os trechos e registros que a Lore pode usar nesta mensagem.</Text>
      <AppField label="Trecho do manuscrito" placeholder="Cole um trecho aqui" multiline maxLength={MAX_CHAT_CONTEXT}
        value={excerpt} onChangeText={setExcerpt} editable={!locked} style={styles.excerpt} />
      <AppButton label={picker ? 'Recolher fichas e Bíblia' : 'Selecionar fichas ou Bíblia'} secondary
        disabled={locked} onPress={() => void showPicker()} />
      {picker ? <View style={styles.picks}>
        {entryLoading ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Carregando fichas e Bíblia" /> : null}
        {entryError ? <Text accessibilityRole="alert" style={styles.error}>Não foi possível abrir o planejamento. Reabra a lista para tentar novamente.</Text> : null}
        {entries?.length === 0 ? <Text style={styles.small}>Crie fichas ou entradas da Bíblia no planejamento da obra.</Text> : null}
        {entries?.map((entry) => {
          const selected = attached.some(({ id }) => id === entry.id);
          return <Pressable key={entry.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected, disabled: locked }}
            disabled={locked} onPress={() => toggleEntry(entry)} style={({ pressed }) => [styles.pick, (selected || pressed) && styles.pickActive]}>
            <Text style={styles.pickCheck}>{selected ? '✓' : '+'}</Text>
            <View style={styles.pickCopy}><Text style={styles.controlText}>{entry.title}</Text>
              <Text style={styles.small}>{entry.kind === 'character' ? 'Ficha' : 'Bíblia · ' + entry.category}</Text></View>
          </Pressable>;
        })}
      </View> : null}
      {attached.length > 0 ? <View style={styles.preview}>
        <Text style={styles.controlText}>Conteúdo selecionado</Text>
        {attached.map((entry) => <View key={entry.id} style={styles.previewEntry}>
          <Text selectable style={styles.small}>{planningContext(entry)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={'Remover ' + entry.title} disabled={locked}
            onPress={() => toggleEntry(entry)} style={styles.link}><Text style={styles.controlText}>Remover</Text></Pressable>
        </View>)}
      </View> : null}
      <Text accessibilityLiveRegion="polite" style={contextTooLong ? styles.error : styles.small}>
        {context.length.toLocaleString('pt-BR')} de {MAX_CHAT_CONTEXT.toLocaleString('pt-BR')} caracteres de contexto
      </Text>
      {contextTooLong ? <Text style={styles.error}>Reduza o trecho ou remova um item para enviar.</Text> : null}
      {children}
    </ScrollView>
  );

}

const styles = StyleSheet.create({
  sectionTitle: { color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 23, lineHeight: 29 },
  small: { color: theme.colors.textMuted, fontSize: 13, lineHeight: 19 },
  error: { color: theme.colors.danger, fontSize: 13, lineHeight: 19 },
  controlText: { color: theme.colors.primary, fontSize: 13, fontWeight: '700', lineHeight: 19 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  contextContents: { padding: 16, gap: 8 },
  excerpt: { minHeight: 86, textAlignVertical: 'top' },
  picks: { gap: 3 },
  pick: { minHeight: 48, padding: 8, gap: 8, flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, borderRadius: 8 },
  pickActive: { backgroundColor: theme.colors.primarySoft },
  pickCheck: { width: 19, textAlign: 'center', fontWeight: '700', color: theme.colors.primary },
  pickCopy: { flex: 1, minWidth: 0 },
  preview: { paddingTop: 8, gap: 7 },
  previewEntry: { backgroundColor: theme.colors.surface, borderRadius: 8, padding: 8, gap: 4 },
});
