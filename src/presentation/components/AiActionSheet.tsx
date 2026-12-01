import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EDITOR_LIMITS, editorActions, type EditorActionId } from '../../domain/ai/editorActions';
import { theme } from '../../theme';
import { editorColors, outlineColors } from '../editorPalette';

type Props = {
  visible: boolean;
  generating: boolean;
  hasSelection: boolean;
  balance: number | null;
  error: string;
  onRun: (action: EditorActionId, instruction: string) => void;
  onClose: () => void;
};

const credits = (amount: number) => `${amount} ${amount === 1 ? 'crédito' : 'créditos'}`;

/** Folha inferior com as ações de IA. Tocar numa ação já é a confirmação; o custo aparece em cada linha. */
export function AiActionSheet({ visible, generating, hasSelection, balance, error, onRun, onClose }: Props) {
  const [instructionOpen, setInstructionOpen] = useState(false);
  const [instruction, setInstruction] = useState('');

  useEffect(() => {
    if (!visible) { setInstructionOpen(false); setInstruction(''); }
  }, [visible]);

  const close = () => { if (!generating) onClose(); };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <SafeAreaView style={styles.scrim}>
        <Pressable accessibilityLabel="Fechar ações de IA" style={styles.dismiss} onPress={close} />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />
          <Text accessibilityRole="header" style={styles.title}>IA no editor</Text>
          {generating ? (
            <View style={styles.generating} accessibilityLiveRegion="polite">
              <ActivityIndicator color={editorColors.accent} />
              <Text style={styles.generatingText}>Escrevendo a sugestão…</Text>
            </View>
          ) : (
            <>
              {!hasSelection ? (
                <Text style={styles.hint}>Selecione um trecho para reescrever, melhorar diálogo ou intensificar emoção.</Text>
              ) : null}
              {editorActions.map((action) => {
                const disabled = action.needsSelection && !hasSelection;
                return (
                  <Pressable key={action.id} accessibilityRole="button" accessibilityState={{ disabled }}
                    accessibilityLabel={`${action.label}, ${credits(action.price)}`} disabled={disabled}
                    onPress={() => onRun(action.id, instruction)}
                    style={({ pressed }) => [styles.action, pressed && styles.pressed, disabled && styles.disabled]}>
                    <View style={styles.actionText}>
                      <Text style={styles.actionLabel}>{action.label}</Text>
                      <Text style={styles.actionHint}>{action.hint}</Text>
                    </View>
                    <Text style={styles.price}>{credits(action.price)}</Text>
                  </Pressable>
                );
              })}
              {instructionOpen ? (
                <TextInput accessibilityLabel="Instrução para a IA" value={instruction} onChangeText={setInstruction}
                  maxLength={EDITOR_LIMITS.instruction} placeholder="mais sombrio, do ponto de vista da Lyra…"
                  placeholderTextColor={editorColors.muted} selectionColor={editorColors.selection} style={styles.instruction} />
              ) : (
                <Pressable accessibilityRole="button" onPress={() => setInstructionOpen(true)}
                  style={({ pressed }) => [styles.addInstruction, pressed && styles.pressed]}>
                  <Text style={styles.addInstructionText}>+ Adicionar instrução</Text>
                </Pressable>
              )}
            </>
          )}
          {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text> : null}
          <Text style={styles.balance}>{balance == null ? 'Consultando saldo…' : `Saldo: ${credits(balance)}`}</Text>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: theme.colors.scrim, justifyContent: 'flex-end' },
  dismiss: { flex: 1 },
  sheet: {
    width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: editorColors.page,
    borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, borderColor: editorColors.border,
    paddingHorizontal: 18, paddingBottom: 18, paddingTop: 10,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: editorColors.border, alignSelf: 'center', marginBottom: 12 },
  title: { color: editorColors.text, fontSize: 17, fontWeight: '700', marginBottom: 6 },
  hint: { color: editorColors.muted, fontSize: 13, lineHeight: 19, marginBottom: 6 },
  action: {
    minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 6,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: editorColors.border, borderRadius: 8,
  },
  actionText: { flex: 1 },
  actionLabel: { color: editorColors.text, fontSize: 15, fontWeight: '600' },
  actionHint: { color: editorColors.muted, fontSize: 12, marginTop: 2 },
  price: { color: editorColors.accent, fontSize: 12, fontWeight: '600' },
  pressed: { backgroundColor: outlineColors.selected },
  disabled: { opacity: 0.45 },
  addInstruction: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 6, borderRadius: 8 },
  addInstructionText: { color: editorColors.muted, fontSize: 14 },
  instruction: {
    minHeight: 48, marginTop: 10, paddingHorizontal: 12, borderRadius: 9, borderWidth: 1,
    borderColor: editorColors.border, color: editorColors.text, backgroundColor: editorColors.toolbar, fontSize: 14,
  },
  generating: { minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: 12 },
  generatingText: { color: editorColors.muted, fontSize: 14 },
  error: { color: editorColors.error, fontSize: 13, lineHeight: 19, marginTop: 10 },
  balance: { color: editorColors.muted, fontSize: 12, marginTop: 12 },
});
