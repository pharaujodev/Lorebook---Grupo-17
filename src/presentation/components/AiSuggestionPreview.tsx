import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../../theme';
import { editorColors, outlineColors } from '../editorPalette';

type Props = {
  visible: boolean;
  title: string;
  suggestion: string;
  original: string;
  price: number;
  busy: boolean;
  error: string;
  onChange: (text: string) => void;
  onApply: () => void;
  onAgain: () => void;
  onDiscard: () => void;
};

/** Prévia da sugestão: nada entra no capítulo sem "Aplicar". O autor pode editar o texto antes. */
export function AiSuggestionPreview({ visible, title, suggestion, original, price, busy, error, onChange, onApply, onAgain, onDiscard }: Props) {
  const [showOriginal, setShowOriginal] = useState(false);
  useEffect(() => { if (visible) setShowOriginal(false); }, [visible]);
  const canCompare = original.trim().length > 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => { if (!busy) onDiscard(); }}>
      <SafeAreaView style={styles.scrim}>
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>{showOriginal ? 'Trecho original' : title}</Text>
            {canCompare ? (
              <Pressable accessibilityRole="button" onPress={() => setShowOriginal((value) => !value)}
                style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}>
                <Text style={styles.toggleText}>{showOriginal ? 'Ver sugestão' : 'Ver original'}</Text>
              </Pressable>
            ) : null}
          </View>
          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
            {busy ? (
              <View style={styles.busy} accessibilityLiveRegion="polite">
                <ActivityIndicator color={editorColors.accent} />
                <Text style={styles.muted}>Escrevendo outra versão…</Text>
              </View>
            ) : showOriginal ? (
              <Text selectable style={styles.text}>{original}</Text>
            ) : (
              <TextInput accessibilityLabel="Sugestão da IA, editável" value={suggestion} onChangeText={onChange}
                multiline textAlignVertical="top" selectionColor={editorColors.selection} style={[styles.text, styles.editable]} />
            )}
          </ScrollView>
          {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !suggestion.trim() }}
            disabled={busy || !suggestion.trim()} onPress={onApply}
            style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed, (busy || !suggestion.trim()) && styles.disabled]}>
            <Text style={styles.primaryText}>Aplicar</Text>
          </Pressable>
          <View style={styles.row}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Outra versão, ${price} ${price === 1 ? 'crédito' : 'créditos'}`}
              accessibilityState={{ disabled: busy }} disabled={busy} onPress={onAgain}
              style={({ pressed }) => [styles.secondary, pressed && styles.pressed, busy && styles.disabled]}>
              <Text style={styles.secondaryText}>Outra versão · {price}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onDiscard}
              style={({ pressed }) => [styles.secondary, pressed && styles.pressed, busy && styles.disabled]}>
              <Text style={styles.secondaryText}>Descartar</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: theme.colors.scrim, justifyContent: 'flex-end' },
  sheet: {
    width: '100%', maxWidth: 640, maxHeight: '88%', alignSelf: 'center', backgroundColor: editorColors.page,
    borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, borderColor: editorColors.border, padding: 18, gap: 10,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { color: editorColors.text, fontSize: 17, fontWeight: '700' },
  toggle: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 8 },
  toggleText: { color: editorColors.accent, fontSize: 13, fontWeight: '600' },
  body: { flexGrow: 0, minHeight: 160, borderRadius: 10, backgroundColor: editorColors.toolbar },
  text: { color: editorColors.text, fontFamily: theme.font.editorial, fontSize: 17, lineHeight: 28, padding: 14 },
  editable: { minHeight: 160 },
  busy: { minHeight: 160, alignItems: 'center', justifyContent: 'center', gap: 12 },
  muted: { color: editorColors.muted, fontSize: 14 },
  error: { color: editorColors.error, fontSize: 13, lineHeight: 19 },
  primary: { minHeight: 48, borderRadius: 9, backgroundColor: editorColors.accent, alignItems: 'center', justifyContent: 'center' },
  primaryPressed: { opacity: 0.85 },
  primaryText: { color: editorColors.ink, fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 10 },
  secondary: {
    flex: 1, minHeight: 48, borderRadius: 9, borderWidth: 1, borderColor: editorColors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  secondaryText: { color: editorColors.text, fontSize: 14, fontWeight: '600' },
  pressed: { backgroundColor: outlineColors.selected },
  disabled: { opacity: 0.45 },
});
