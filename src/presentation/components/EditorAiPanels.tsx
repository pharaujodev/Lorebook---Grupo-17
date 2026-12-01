import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { EditorActionState } from '../../application/hooks/useEditorAction';
import { editorAction } from '../../domain/ai/editorActions';
import type { ManuscriptSelection } from '../../domain/writing/manuscriptFormat';
import { editorColors, outlineColors } from '../editorPalette';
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
  const { phase, action, suggestion } = assistant;
  const previewing = phase === 'preview' || (phase === 'generating' && !!suggestion);
  const definition = action ? editorAction(action) : null;
  return (
    <>
      <AiActionSheet visible={(phase === 'choosing' || phase === 'generating') && !previewing}
        generating={phase === 'generating'} hasSelection={assistant.selection.start !== assistant.selection.end}
        balance={assistant.balance} error={assistant.error}
        onRun={(id, instruction) => assistant.run(id, instruction, content, chapterTitle)} onClose={assistant.close} />
      <AiSuggestionPreview visible={previewing} title={definition?.label ?? 'Sugestão'} suggestion={suggestion}
        original={assistant.original} price={definition?.price ?? 1} busy={phase === 'generating'} error={assistant.error}
        onChange={assistant.editSuggestion} onDiscard={assistant.close} onAgain={assistant.again}
        onApply={() => { const edit = assistant.accept(content); if (edit) onApply(edit); }} />
    </>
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
