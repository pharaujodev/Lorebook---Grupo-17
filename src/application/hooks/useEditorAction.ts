import { useCallback, useEffect, useRef, useState } from 'react';
import { randomUUID } from 'expo-crypto';
import {
  applyEditorSuggestion, EditorActionError, prepareEditorAction,
  type EditorActionApi, type EditorActionDraft, type EditorActionId, type EditorTarget,
} from '../../domain/ai/editorActions';
import type { CreditWalletApi } from '../../domain/ai/workChat';
import type { ManuscriptSelection } from '../../domain/writing/manuscriptFormat';

export type EditorAiApi = EditorActionApi & CreditWalletApi;
export type EditorActionPhase = 'closed' | 'choosing' | 'generating' | 'preview';
type Edit = { content: string; selection: ManuscriptSelection };
type Pending = { action: EditorActionId; draft: EditorActionDraft; target: EditorTarget };

export const UNDO_WINDOW_MS = 8000;

/**
 * Estado das ações de IA do editor: escolher a ação, aguardar a IA, revisar a prévia e aplicar.
 * Não guarda o capítulo: recebe o texto atual e devolve a edição para o editor aplicar.
 */
export function useEditorAction(api: EditorAiApi | undefined, projectId: string | undefined) {
  const [phase, setPhase] = useState<EditorActionPhase>('closed');
  const [selection, setSelection] = useState<ManuscriptSelection>({ start: 0, end: 0 });
  const [balance, setBalance] = useState<number | null>(null);
  const [suggestion, setSuggestion] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const [undo, setUndo] = useState<{ previous: Edit; applied: string } | null>(null);
  const sequence = useRef(0);
  const available = !!api && !!projectId;

  useEffect(() => () => { sequence.current++; }, []);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  const request = useCallback(async (next: Pending) => {
    if (!api || !projectId) return;
    const current = ++sequence.current;
    setPending(next);
    setPhase('generating');
    setError('');
    try {
      const result = await api.runEditorAction(projectId, { ...next.draft, requestId: randomUUID() });
      if (current !== sequence.current) return;
      setSuggestion(result.suggestion);
      setBalance(result.balance);
      setPhase('preview');
    } catch (failure) {
      if (current !== sequence.current) return;
      setError(failure instanceof Error ? failure.message : 'A IA não conseguiu responder.');
      setPhase(suggestion ? 'preview' : 'choosing');
    }
  }, [api, projectId, suggestion]);

  /** Abre a folha guardando a seleção do momento, que é o trecho que a ação vai usar. */
  const open = useCallback((current: ManuscriptSelection) => {
    if (!api) return;
    const opened = ++sequence.current;
    setSelection(current);
    setSuggestion('');
    setPending(null);
    setError('');
    setPhase('choosing');
    api.wallet().then((wallet) => { if (opened === sequence.current) setBalance(wallet.balance); }).catch(() => undefined);
  }, [api]);

  const run = useCallback((action: EditorActionId, instruction: string, content: string, chapterTitle: string) => {
    try {
      const { draft, target } = prepareEditorAction(content, selection, action, instruction, chapterTitle);
      void request({ action, draft, target });
    } catch (failure) {
      setError(failure instanceof EditorActionError ? failure.message : 'Não foi possível preparar o pedido.');
    }
  }, [request, selection]);

  /** "Outra versão": mesmo trecho e mesma ação, nova cobrança. */
  const again = useCallback(() => {
    if (pending) void request(pending);
  }, [pending, request]);

  /** Aplica a sugestão (possivelmente editada); devolve a edição ou null se o trecho mudou. */
  const accept = useCallback((content: string): Edit | null => {
    if (!pending) return null;
    try {
      const edit = applyEditorSuggestion(content, pending.target, suggestion, pending.action);
      setUndo({ previous: { content, selection: { start: pending.target.start, end: pending.target.end } }, applied: edit.content });
      setPhase('closed');
      setPending(null);
      return edit;
    } catch (failure) {
      setError(failure instanceof EditorActionError ? failure.message : 'Não foi possível aplicar a sugestão.');
      return null;
    }
  }, [pending, suggestion]);

  /** Desfaz só se o capítulo ainda está exatamente como ficou após aplicar. */
  const revert = useCallback((content: string): Edit | null => {
    const last = undo;
    setUndo(null);
    return last && last.applied === content ? last.previous : null;
  }, [undo]);

  const close = useCallback(() => {
    sequence.current++;
    setPhase('closed');
    setPending(null);
    setError('');
  }, []);

  return {
    available, phase, balance, suggestion, error, selection, canUndo: !!undo,
    action: pending?.action ?? null, original: pending?.target.original ?? '',
    open, run, again, accept, revert, close, editSuggestion: setSuggestion,
  };
}

export type EditorActionState = ReturnType<typeof useEditorAction>;
