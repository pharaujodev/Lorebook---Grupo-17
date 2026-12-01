import React, { useContext, useEffect, useRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { EditorActionState } from '../../application/hooks/useEditorAction';
import { editorAction } from '../../domain/ai/editorActions';
import type { ManuscriptSelection } from '../../domain/writing/manuscriptFormat';
import { editorColors, outlineColors } from '../editorPalette';
import { EditorCreditSurface } from './CreditFlowHost';
import { AiActionSheet } from './AiActionSheet';
import { AiSuggestionPreview } from './AiSuggestionPreview';

type Edit = { content: string; selection: ManuscriptSelection };

/** Liga o estado das ações de IA à folha de ações e à prévia. O editor só recebe a edição final. */
export function EditorAiPanels({ assistant, content, chapterTitle, onApply }: {
  assistant: EditorActionState;
  content: string;
  chapterTitle: string;
  onApply: (edit: Edit) => void;
}) {
  const creditSurface = useContext(EditorCreditSurface);
  const closeOnExit = useRef<(() => void) | undefined>(undefined);
  closeOnExit.current = creditSurface?.close;
  useEffect(() => () => closeOnExit.current?.(), []);

  const { phase, action, suggestion } = assistant;
  const previewing = phase === 'preview' || (phase === 'generating' && !!suggestion);
  const definition = action ? editorAction(action) : null;
  return (
    <Modal visible={phase !== 'closed' || !!creditSurface} transparent animationType="slide"
      onRequestClose={creditSurface?.back ?? (() => { if (phase !== 'generating') assistant.close(); })}>
      <AiActionSheet visible={(phase === 'choosing' || phase === 'generating') && !previewing} covered={!!creditSurface}
        generating={phase === 'generating'} hasSelection={assistant.selection.start !== assistant.selection.end}
        balance={assistant.balance} error={assistant.error}
        onRun={(id, instruction) => assistant.run(id, instruction, content, chapterTitle)} onClose={assistant.close} />
      <AiSuggestionPreview visible={previewing} covered={!!creditSurface} title={definition?.label ?? 'Sugestão'} suggestion={suggestion}
        original={assistant.original} price={definition?.price ?? 1} busy={phase === 'generating'} error={assistant.error}
        onChange={assistant.editSuggestion} onDiscard={assistant.close} onAgain={assistant.again}
        onApply={() => { const edit = assistant.accept(content); if (edit) onApply(edit); }} />
      {creditSurface?.body}
    </Modal>
  );
}

/** Aviso discreto depois de aplicar, com "Desfazer" por alguns segundos. */
export function AiUndoBar({ visible, onUndo }: { visible: boolean; onUndo: () => void }) {
  if (!visible) return null;
  return (
    <View style={styles.bar} accessibilityLiveRegion="polite">
      <Text style={styles.text}>Sugestão aplicada. Salve o capítulo para manter.</Text>
      <Pressable accessibilityRole="button" onPress={onUndo} style={({ pressed }) => [styles.undo, pressed && styles.pressed]}>
        <Text style={styles.undoText}>Desfazer</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 4,
    backgroundColor: editorColors.toolbar, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: editorColors.border,
  },
  text: { flex: 1, color: editorColors.muted, fontSize: 13 },
  undo: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 8 },
  undoText: { color: editorColors.accent, fontSize: 14, fontWeight: '700' },
  pressed: { backgroundColor: outlineColors.selected },
});
