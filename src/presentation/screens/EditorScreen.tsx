import React, { useEffect, useRef, useState } from 'react';
import {
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, type TextStyle, View,
} from 'react-native';
import { useEditorAction, type EditorAiApi } from '../../application/hooks/useEditorAction';
import { useTextExport } from '../../application/hooks/useTextExport';
import type { AuthUser } from '../../domain/auth/authTypes';
import { canEditChapter } from '../../domain/permissions/permissions';
import { chapterStatuses, type Chapter, type ChapterStatus } from '../../domain/types/content';
import { countWords } from '../../domain/validation/chapterDraft';
import { TITLE_MAX_LENGTH } from '../../domain/validation/contentValidation';
import { formatManuscript, readManuscript, type ManuscriptCommand, type ManuscriptSelection } from '../../domain/writing/manuscriptFormat';
import { theme } from '../../theme';
import { editorColors, outlineColors } from '../editorPalette';
import { AiUndoBar, EditorAiPanels } from '../components/EditorAiPanels';
import { CaretProbe, useCaretFollow } from '../components/CaretFollow';
import { useKeyboardVisible } from '../../application/hooks/useKeyboardVisible';

export const EDITOR_WIDE_MIN_WIDTH = 1000;
export const editorBackground = '#19161D';

type Props = {
  user: AuthUser;
  online?: boolean;
  readOnly?: boolean;
  wide: boolean;
  projectTitle: string;
  chapters: Chapter[];
  chapter: Chapter;
  title: string;
  content: string;
  status: ChapterStatus;
  saveState: 'saved' | 'dirty' | 'saving' | 'error';
  errorMessage: string;
  syncStatus?: string;
  receivingUpdate?: boolean;
  onEditingFocus?: (focused: boolean) => void;
  outlineOpen: boolean;
  onToggleOutline: () => void;
  onOpenChapter: (id: string) => void;
  onCreateChapter: () => void;
  onBack: () => void;
  onChat?: () => void;
  /** Ações de IA no editor; ausente quando a obra não está sincronizada ou não há conta online. */
  ai?: { api: EditorAiApi; projectId: string };
  onChangeTitle: (title: string) => void;
  onChangeStatus: (status: ChapterStatus) => void;
  onChangeContent: (text: string) => void;
  onSave: () => void;
  onDelete: () => void;
};

const quietWebField: TextStyle = Platform.OS === 'web'
  ? { outlineStyle: 'solid', outlineWidth: 0, outlineColor: 'transparent', borderWidth: 0, boxShadow: 'none' }
  : {};

function statusLabel(status: ChapterStatus) {
  return status === 'Revisão' ? 'Em revisão' : status;
}

function chapterNumber(number: number) {
  return String(number).padStart(2, '0');
}

function ChapterOutline({ chapters, currentId, wide, editable, busy, onOpen, onCreate }: {
  chapters: Chapter[];
  currentId: string;
  wide: boolean;
  editable: boolean;
  busy: boolean;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  return (
    <View style={[styles.outline, wide ? styles.outlineWide : styles.outlineCompact]}>
      <View style={styles.outlineHeading}>
        <Text accessibilityRole="header" style={styles.outlineTitle}>Capítulos</Text>
        <Text style={styles.outlineCount}>{chapters.length}</Text>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chapterList}>
        {chapters.map((item) => {
          const selected = item.id === currentId;
          return (
            <Pressable key={item.id} accessibilityRole="button"
              accessibilityLabel={`Capítulo ${item.number}, ${item.title}`}
              accessibilityState={{ selected, disabled: busy }} disabled={busy}
              onPress={() => onOpen(item.id)}
              style={({ pressed }) => [styles.chapterItem, selected && styles.chapterSelected, pressed && styles.outlinePressed]}>
              <Text style={[styles.chapterIndex, selected && styles.chapterIndexActive]}>{chapterNumber(item.number)}</Text>
              <View style={styles.chapterDescription}>
                <Text numberOfLines={2} style={styles.chapterTitle}>{item.title}</Text>
                <Text style={styles.chapterStatus}>{statusLabel(item.status)}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      {editable ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Novo capítulo" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onCreate}
          style={({ pressed }) => [styles.addChapter, pressed && styles.outlinePressed]}>
          <Text style={styles.addChapterText}>+  Novo capítulo</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function EditorControl({ label, text, pressedState, disabled = false, command, onPress }: {
  label: string;
  text: string;
  pressedState?: boolean;
  disabled?: boolean;
  command?: ManuscriptCommand;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled, selected: pressedState }}
      disabled={disabled} onPress={onPress}
      onPointerDown={command && Platform.OS === 'web' ? (event) => event.preventDefault() : undefined}
      style={({ pressed }) => [styles.control, pressedState && styles.controlActive, pressed && styles.controlActive, disabled && styles.controlDisabled]}>
      <Text style={[styles.controlText, command && styles.formatGlyph, command === 'bold' && styles.bold,
        command === 'italic' && styles.italic]}>{text}</Text>
    </Pressable>
  );
}

export function EditorScreen({
  user, online = false, readOnly = false, wide, projectTitle, chapters, chapter, title, content, status,
  outlineOpen, onToggleOutline, onOpenChapter, onCreateChapter, onBack, onChat, ai, onChangeTitle, onChangeStatus,
  onChangeContent, onSave, onDelete, saveState, errorMessage, syncStatus, receivingUpdate = false, onEditingFocus,
}: Props) {
  const [focusedLayout, setFocusedLayout] = useState(false);
  const [previewChapter, setPreviewChapter] = useState<string | null>(null);
  const [documentFocused, setDocumentFocused] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [restoredSelection, setRestoredSelection] = useState<ManuscriptSelection>();
  const selection = useRef<ManuscriptSelection>({ start: 0, end: 0 });
  const input = useRef<TextInput>(null);
  const assistant = useEditorAction(ai?.api, ai?.projectId);
  const keyboardVisible = useKeyboardVisible();
  const caret = useCaretFollow(wide ? 34 : 31);
  const exporter = useTextExport();
  const editingPreview = previewChapter === chapter.id;
  const titleLines = title.includes('\n') || title.length > (wide ? 44 : 23) ? 2 : 1;
  const updateFocus = (focused: boolean) => {
    setDocumentFocused(focused);
    onEditingFocus?.(focused);
  };
  const editable = !readOnly && canEditChapter(user);
  const busy = saveState === 'saving' || receivingUpdate;
  const focusMode = wide && focusedLayout;
  // No celular, com o teclado aberto, fica na tela só o que ajuda a escrever.
  const writingOnPhone = !wide && keyboardVisible && documentFocused;
  const showOutline = outlineOpen && !focusMode;
  const showWriting = wide || !showOutline;
  const saveDisabled = saveState === 'saved' || busy;
  const words = countWords(content);
  const stateLabels = { saved: online ? 'Salvo online' : 'Salvo neste dispositivo',
    dirty: 'Alterações pendentes', saving: 'Salvando...', error: errorMessage || 'Não foi possível salvar.' };
  const statusColor = editable ? { saved: editorColors.success, dirty: editorColors.accent,
    saving: editorColors.muted, error: editorColors.error }[saveState] : editorColors.muted;

  useEffect(() => {
    selection.current = { start: 0, end: 0 };
    setRestoredSelection(undefined);
    setDocumentFocused(false);
    setStatusMenuOpen(false);
    assistant.close();
  }, [chapter.id, assistant.close]);

  useEffect(() => {
    if (!keyboardVisible || !documentFocused) return;
    const wait = setTimeout(() => caret.reveal(content, selection.current.end), 120);
    return () => clearTimeout(wait);
    // Só ao abrir o teclado; durante a digitação quem chama é onChangeText e onSelectionChange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyboardVisible, documentFocused]);

  useEffect(() => {
    if (!restoredSelection) return;
    const frame = requestAnimationFrame(() => setRestoredSelection(undefined));
    return () => cancelAnimationFrame(frame);
  }, [restoredSelection]);

  const applyFormat = (command: ManuscriptCommand) => {
    if (!editable || busy || editingPreview) return;
    const result = formatManuscript(content, selection.current, command);
    input.current?.focus();
    selection.current = result.selection;
    setRestoredSelection(result.selection);
    if (result.content !== content) onChangeContent(result.content);
  };

  /** Edição vinda da IA (aplicar ou desfazer): entra como alteração pendente, com o texto novo selecionado. */
  const applyAiEdit = (edit: { content: string; selection: ManuscriptSelection }) => {
    input.current?.focus();
    selection.current = edit.selection;
    setRestoredSelection(edit.selection);
    onChangeContent(edit.content);
  };

  return (
    <View style={[styles.root, wide && styles.rootWide]}>
      <View style={[styles.shell, wide && styles.shellWide]}>
        {!writingOnPhone ? <View style={styles.topBar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={onBack} disabled={busy}
            style={({ pressed }) => [styles.back, pressed && styles.controlActive]}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>
          <View style={styles.projectContext}>
            {!focusMode && wide ? <Text style={styles.brand}>LoreBook</Text> : null}
            {!focusMode ? <Text accessibilityRole="header" numberOfLines={1} style={styles.projectTitle}>{projectTitle}</Text> : null}
          </View>
          {!focusMode && onChat ? <EditorControl label="Abrir Chat da Obra"
            text="Chat" disabled={busy} onPress={onChat} /> : null}
          {!focusMode ? <EditorControl label="Exportar capítulo como texto" text="Exportar"
            disabled={busy || exporter.exporting}
            onPress={() => void exporter.shareChapter(projectTitle, { number: chapter.number, title, content })} /> : null}
          {!focusMode ? (
            <EditorControl label={showOutline ? 'Fechar sumário' : 'Abrir sumário'}
              text={showOutline ? 'Fechar' : 'Sumário'} pressedState={showOutline} onPress={onToggleOutline} />
          ) : null}
          {wide ? (
            <EditorControl label={focusMode ? 'Sair do foco' : 'Modo foco'}
              text={focusMode ? 'Sair do foco' : 'Modo foco'} pressedState={focusMode}
              onPress={() => setFocusedLayout((enabled) => !enabled)} />
          ) : null}
        </View> : null}

        {showWriting ? (
          <View style={styles.toolbar}>
            {editable && !editingPreview ? (
              <View style={styles.formatTools}>
                <EditorControl label="Negrito" text="B" command="bold" disabled={busy} onPress={() => applyFormat('bold')} />
                <EditorControl label="Itálico" text="I" command="italic" disabled={busy} onPress={() => applyFormat('italic')} />
                <EditorControl label="Novo parágrafo" text="¶" command="paragraph" disabled={busy} onPress={() => applyFormat('paragraph')} />
                {assistant.available ? (
                  <EditorControl label="Ações de IA" text="✦ IA" disabled={busy} onPress={() => assistant.open(selection.current)} />
                ) : null}
              </View>
            ) : null}
            <View style={styles.documentTools}>
              <EditorControl label={`Status do capítulo: ${statusLabel(status)}`} text={`${statusLabel(status)} ▾`}
                pressedState={statusMenuOpen} disabled={!editable || busy}
                onPress={() => setStatusMenuOpen((open) => !open)} />
              <EditorControl label={editingPreview ? 'Voltar a editar' : 'Prévia de leitura'}
                text={editingPreview ? 'Editar' : 'Prévia'} pressedState={editingPreview}
                onPress={() => setPreviewChapter(editingPreview ? null : chapter.id)} />
            </View>
          </View>
        ) : null}
        {showWriting && statusMenuOpen && !writingOnPhone ? (
          <View accessibilityLabel="Status do capítulo" accessibilityRole="radiogroup" style={styles.statusOptions}>
            {chapterStatuses.map((option) => (
              <Pressable key={option} accessibilityRole="radio" accessibilityLabel={statusLabel(option)}
                accessibilityState={{ checked: option === status, disabled: !editable || busy }}
                disabled={!editable || busy} onPress={() => { onChangeStatus(option); setStatusMenuOpen(false); }}
                style={({ pressed }) => [styles.control, (option === status || pressed) && styles.controlActive]}>
                <Text style={styles.controlText}>{statusLabel(option)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.workspace}>
          {showOutline ? (
            <ChapterOutline chapters={chapters} currentId={chapter.id} wide={wide} editable={editable} busy={busy}
              onOpen={onOpenChapter} onCreate={onCreateChapter} />
          ) : null}
          <ScrollView key={chapter.id} ref={caret.scrollRef} style={[styles.desk, !showWriting && styles.deskHidden]}
            contentContainerStyle={[styles.deskContent, wide && styles.deskContentWide]}
            keyboardShouldPersistTaps="handled" onLayout={caret.onViewportLayout}
            onScroll={caret.onScroll} scrollEventThrottle={32}>
            <View style={styles.paper} onLayout={caret.onPaperLayout}>
              <Text style={styles.folioText}>Capítulo {chapterNumber(chapter.number)}</Text>
              {editingPreview ? (
                <Text accessibilityRole="header" style={[styles.title, wide && styles.titleWide]}>{title}</Text>
              ) : (
                <TextInput accessibilityLabel="Título do capítulo" value={title} onChangeText={onChangeTitle}
                  editable={editable && !busy} maxLength={TITLE_MAX_LENGTH} multiline numberOfLines={titleLines} textAlignVertical="center"
                  onFocus={() => updateFocus(true)} onBlur={() => updateFocus(false)}
                  placeholder="Título do capítulo" placeholderTextColor={editorColors.muted} selectionColor={editorColors.selection}
                  underlineColorAndroid="transparent" style={[styles.title, wide && styles.titleWide, quietWebField]} />
              )}
              <View style={styles.ornament}>
                <View style={[styles.ornamentLine, documentFocused && styles.ornamentFocused]} />
                <View style={styles.ornamentPoint} />
                <View style={[styles.ornamentLine, documentFocused && styles.ornamentFocused]} />
              </View>
              {editingPreview ? (
                <Text selectable accessibilityLabel={content ? undefined : 'Capítulo vazio'}
                  style={[styles.manuscript, wide && styles.manuscriptWide]}>
                  {content ? readManuscript(content).map((span, index) => (
                    <Text key={index} style={[span.bold && styles.bold, span.italic && styles.italic]}>{span.text}</Text>
                  )) : 'Este capítulo está vazio.'}
                </Text>
              ) : (
                <TextInput ref={input} accessibilityLabel="Conteúdo do capítulo" value={content}
                  onChangeText={(text) => { onChangeContent(text); caret.reveal(text, selection.current.end + text.length - content.length); }}
                  editable={editable && !busy} multiline textAlignVertical="top" selection={restoredSelection}
                  onLayout={caret.onInputLayout}
                  onSelectionChange={(event) => {
                    if (restoredSelection) return;
                    selection.current = event.nativeEvent.selection;
                    if (documentFocused) caret.reveal(content, event.nativeEvent.selection.end);
                  }}
                  onFocus={() => updateFocus(true)} onBlur={() => updateFocus(false)}
                  placeholder="Comece a escrever seu capítulo…" placeholderTextColor={editorColors.muted}
                  selectionColor={editorColors.selection} underlineColorAndroid="transparent"
                  style={[styles.manuscript, wide && styles.manuscriptWide, quietWebField]} />
              )}
              <CaretProbe probe={caret.probe} onLayout={caret.onProbeLayout}
                style={[styles.manuscript, wide && styles.manuscriptWide]} />
              {editable && !editingPreview ? (
                <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onDelete}
                  style={({ pressed }) => [styles.deleteChapter, pressed && styles.controlActive]}>
                  <Text style={styles.deleteText}>Excluir capítulo</Text>
                </Pressable>
              ) : null}
            </View>
          </ScrollView>
        </View>

        <AiUndoBar visible={assistant.canUndo} onUndo={() => { const edit = assistant.revert(content); if (edit) applyAiEdit(edit); }} />
        <View style={styles.footer}>
          <View style={styles.footerInfo}>
            <View style={styles.saveStatus}>
              <View style={[styles.saveDot, { backgroundColor: statusColor }]} />
              <Text accessibilityLiveRegion="polite" accessibilityRole={saveState === 'error' ? 'alert' : undefined}
                style={[styles.saveState, { color: statusColor }]}>{editable ? receivingUpdate ? 'Recebendo atualização…' : stateLabels[saveState] : 'Edição indisponível'}</Text>
            </View>
            {syncStatus ? <Text accessibilityLiveRegion="polite" style={styles.wordCount}>{syncStatus}</Text> : null}
            <Text style={styles.wordCount}>{words.toLocaleString('pt-BR')} {words === 1 ? 'palavra' : 'palavras'}</Text>
          </View>
          {editable ? (
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: saveDisabled, busy }}
              disabled={saveDisabled} onPress={onSave}
              style={({ pressed }) => [styles.save, saveDisabled && styles.saveDisabled, pressed && styles.savePressed]}>
              <Text style={[styles.saveText, saveDisabled && styles.saveTextDisabled]}>{saveState === 'saving' ? 'Salvando...' : 'Salvar capítulo'}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <EditorAiPanels assistant={assistant} content={content} chapterTitle={title} onApply={applyAiEdit} />
    </View>
  );
}

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'Consolas, "Liberation Mono", monospace' });

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: editorBackground, minHeight: 0 },
  rootWide: { paddingHorizontal: 28, paddingVertical: 20 },
  shell: { flex: 1, backgroundColor: editorColors.page, minHeight: 0 },
  shellWide: { borderRadius: 17, borderWidth: 1, borderColor: editorColors.border, overflow: 'hidden' },
  topBar: {
    minHeight: 57, paddingHorizontal: 8, paddingVertical: 4, gap: 5, flexDirection: 'row',
    alignItems: 'center', borderBottomWidth: 1, borderColor: editorColors.border, backgroundColor: editorColors.toolbar,
  },
  back: { minHeight: 48, width: 45, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  backText: { color: editorColors.accent, fontSize: 33, lineHeight: 38 },
  projectContext: { flex: 1, minWidth: 0, paddingRight: 6 },
  brand: { color: editorColors.accent, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  projectTitle: { color: editorColors.text, fontFamily: theme.font.editorial, fontSize: 18, lineHeight: 24 },
  toolbar: {
    minHeight: 51, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 8, borderBottomWidth: 1, borderColor: editorColors.border, backgroundColor: editorColors.toolbar,
  },
  formatTools: { flexDirection: 'row' },
  documentTools: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
  control: { minHeight: 48, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 9, borderRadius: 8 },
  controlText: { color: editorColors.text, fontWeight: '600', fontSize: 13 },
  controlActive: { backgroundColor: outlineColors.selected },
  controlDisabled: { opacity: 0.55 },
  formatGlyph: { fontFamily: theme.font.editorial, color: editorColors.accent, fontSize: 22 },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  statusOptions: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', paddingHorizontal: 8,
    borderBottomWidth: 1, borderColor: editorColors.border, backgroundColor: editorColors.toolbar,
  },

  workspace: { flex: 1, flexDirection: 'row', minHeight: 0 },
  outline: { backgroundColor: outlineColors.background, padding: 14, paddingTop: 22, minHeight: 0 },
  outlineWide: { width: 254, borderRightWidth: 1, borderColor: outlineColors.border },
  outlineCompact: { flex: 1 },
  outlineHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10, paddingBottom: 17 },
  outlineTitle: { color: outlineColors.text, fontFamily: theme.font.editorial, fontSize: 27 },
  outlineCount: { color: outlineColors.accent, fontSize: 14, fontWeight: '700' },
  chapterList: { gap: 5, paddingBottom: 12 },
  chapterItem: { minHeight: 61, padding: 10, gap: 11, flexDirection: 'row', alignItems: 'center', borderRadius: 10, borderWidth: 1, borderColor: 'transparent' },
  chapterSelected: { backgroundColor: outlineColors.selected, borderColor: outlineColors.border, borderLeftColor: outlineColors.accent, borderLeftWidth: 3, paddingLeft: 8 },
  outlinePressed: { backgroundColor: outlineColors.selected },
  chapterIndex: { width: 24, color: outlineColors.secondary, textAlign: 'center', fontSize: 13, fontVariant: ['tabular-nums'] },
  chapterIndexActive: { color: outlineColors.accent, fontWeight: '700' },
  chapterDescription: { flex: 1, minWidth: 0, gap: 4 },
  chapterTitle: { color: outlineColors.text, fontSize: 15, fontWeight: '600', lineHeight: 21 },
  chapterStatus: { color: outlineColors.secondary, fontSize: 12 },
  addChapter: { marginTop: 12, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: outlineColors.border, borderRadius: 10 },
  addChapterText: { color: outlineColors.text, fontSize: 14, fontWeight: '700' },

  desk: { flex: 1, minWidth: 0 },
  deskHidden: { display: 'none' },
  deskContent: { flexGrow: 1, paddingHorizontal: 18, paddingVertical: 21, alignItems: 'center' },
  deskContentWide: { paddingHorizontal: 48, paddingTop: 35, paddingBottom: 14 },
  paper: { flexGrow: 1, minWidth: 0, width: '100%', maxWidth: 980 },
  folioText: {
    color: editorColors.accent, textAlign: 'center', fontSize: 11, letterSpacing: 1.6,
    fontWeight: '700', textTransform: 'uppercase', marginBottom: 5,
  },
  title: {
    color: editorColors.text, fontFamily: theme.font.editorial, fontSize: 29, lineHeight: 36,
    padding: 0, textAlign: 'center',
  },
  titleWide: { fontSize: 41, lineHeight: 50 },
  ornament: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 11, marginBottom: 21 },
  ornamentLine: { height: 1, width: 31, backgroundColor: editorColors.border },
  ornamentFocused: { backgroundColor: editorColors.accent },
  ornamentPoint: { width: 5, height: 5, backgroundColor: editorColors.accent, transform: [{ rotate: '45deg' }] },
  manuscript: {
    flex: 1, minHeight: 245, padding: 0, color: editorColors.text,
    fontFamily: theme.font.editorial, fontSize: 19, lineHeight: 31,
  },
  manuscriptWide: { minHeight: 270, fontFamily: mono, fontSize: 19, lineHeight: 34 },
  deleteChapter: { alignSelf: 'flex-end', minHeight: 48, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 8, marginTop: 12 },
  deleteText: { color: editorColors.muted, fontSize: 12 },

  footer: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11, paddingVertical: 5,
    borderTopWidth: 1, borderColor: editorColors.border, backgroundColor: editorColors.toolbar,
  },
  footerInfo: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', columnGap: 13, rowGap: 2, alignItems: 'center' },
  saveStatus: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  saveDot: { width: 6, height: 6, borderRadius: 3 },
  saveState: { flexShrink: 1, fontSize: 12, lineHeight: 17, fontWeight: '700' },
  wordCount: { fontSize: 12, lineHeight: 16, color: editorColors.muted },
  save: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 13, borderRadius: 9, backgroundColor: editorColors.accent },
  saveDisabled: { backgroundColor: outlineColors.selected },
  savePressed: { opacity: 0.8 },
  saveText: { color: editorColors.ink, fontSize: 13, fontWeight: '700' },
  saveTextDisabled: { color: editorColors.muted },
});
