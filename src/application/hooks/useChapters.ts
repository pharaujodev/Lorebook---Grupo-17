import { useCallback, useRef, useState } from 'react';
import { randomUUID } from 'expo-crypto';
import type { ContentStore } from '../../domain/types/contentStore';
import { useFeedback } from '../contexts/FeedbackContext';
import { ChapterDraft, draftFromChapter, hasUnsavedChanges } from '../../domain/validation/chapterDraft';
import { contentError } from '../../domain/validation/contentValidation';
import { PermissionError } from '../../domain/permissions/permissions';
import { Chapter } from '../../domain/types/content';

// Estado do manuscrito: consultas, rascunho, bloqueio de duplo envio e mutações.
export function useChapters(store: ContentStore, projectId: string | undefined, requireWrite: () => boolean) {
  const { notify } = useFeedback();
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [drafts, setDrafts] = useState<Record<string, ChapterDraft>>({});
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [createError, setCreateError] = useState('');
  const locked = useRef(false);
  const receivingRef = useRef(false);
  const draftRef = useRef(drafts);
  const [receiving, setReceiving] = useState(false);

  function updateDrafts(next: Record<string, ChapterDraft>) {
    draftRef.current = next;
    setDrafts(next);
  }

  function clearDraft(id: string) {
    const next = { ...draftRef.current };
    delete next[id];
    updateDrafts(next);
  }
  const request = useRef(0);
  const saveAttempt = useRef<{ chapterId: string; draft: ChapterDraft; operationId: string } | null>(null);
  const selected = chapters.find((item) => item.id === selectedId);
  const draft = selected ? drafts[selected.id] ?? draftFromChapter(selected) : undefined;
  const dirty = !!selected && hasUnsavedChanges(selected, draft);
  const load = useCallback(async (id: string) => {
    const current = ++request.current;
    setLoading(true); setError(''); setChapters([]); setSelectedId('');
    try {
      const result = await store.listChapters(id);
      if (current === request.current) {
        setChapters(result);
        return result;
      }
    } catch (failure) { if (current === request.current) setError(contentError(failure, 'Não foi possível carregar os capítulos. Tente novamente.')); }
    finally { if (current === request.current) setLoading(false); }
  }, [store]);
  async function receive(id: string, deleted: boolean, apply: () => Promise<boolean>) {
    if (id !== projectId || locked.current || receivingRef.current || loading
      || (selected && hasUnsavedChanges(selected, draftRef.current[selected.id]))) return false;
    const ticket = request.current;
    receivingRef.current = true;
    setReceiving(true);
    try {
      const changed = await apply();
      if (!changed || deleted || ticket !== request.current) return changed;
      try {
        const updated = await store.listChapters(id);
        if (ticket === request.current) {
          updateDrafts({});
          setChapters(updated);
          setSaveError('');
          setError('');
        }
      } catch {
        if (ticket === request.current) setError('Não foi possível atualizar os capítulos. Tente abrir a obra novamente.');
      }
      return changed;
    } finally {
      receivingRef.current = false;
      setReceiving(false);
    }
  }

  const select = (id: string) => {
    if (locked.current || receivingRef.current) return;
    setSelectedId(id); setSaveError('');
  };
  const change = (value: Partial<ChapterDraft>) => {
    if (receivingRef.current || !requireWrite() || !selected || !draft || locked.current) return;
    const current = draftRef.current;
    updateDrafts({ ...current, [selected.id]: { ...(current[selected.id] ?? draftFromChapter(selected)), ...value } });
    setSaveError('');
  };
  const create = async (title: string) => {
    if (!projectId || !requireWrite() || locked.current || receivingRef.current) return false;
    locked.current = true; setBusy(true); setCreateError('');
    try {
      const chapter = await store.createChapter(projectId, title);
      setChapters((current) => [...current, chapter]); setSelectedId(chapter.id); setSaveError('');
      notify('Capítulo criado. Pronto para escrever.'); return true;
    } catch (failure) { setCreateError(contentError(failure, 'Não foi possível criar o capítulo. Tente novamente.')); return false; }
    finally { locked.current = false; setBusy(false); }
  };
  const save = async () => {
    if (!projectId || !selected || !draft || !requireWrite() || locked.current || receivingRef.current) return false;
    locked.current = true; setBusy(true); setSaveError('');
    try {
      let version;
      if (selected.revision !== undefined) {
        const previous = saveAttempt.current;
        const operationId = previous?.chapterId === selected.id && previous.draft === draft
          ? previous.operationId : randomUUID();
        saveAttempt.current = { chapterId: selected.id, draft, operationId };
        version = { expectedRevision: selected.revision, operationId };
      }
      const result = await store.saveChapter(projectId, selected.id, draft, version);
      const saved = typeof result === 'number'
        ? { ...selected, ...draft, title: (draft.title ?? selected.title).trim(), words: result } : result.chapter;
      const copied = saved.id !== selected.id;
      setChapters((current) => {
        if (!copied) return current.map((item) => item.id === selected.id ? saved : item);
        const original = typeof result === 'number' ? null : result.original;
        const updated = current.filter((item) => item.id !== selected.id && item.id !== saved.id);
        if (original) updated.push(original);
        return [...updated, saved].sort((left, right) => left.number - right.number);
      });
      if (copied) setSelectedId(saved.id);
      saveAttempt.current = null;
      clearDraft(selected.id);
      notify(copied ? 'Sua edição foi salva em um capítulo de conflito.' : 'Capítulo salvo.');
      return true;
    } catch (failure) { setSaveError(contentError(failure, 'Não foi possível salvar. Seu texto continua aqui.')); return false; }
    finally { locked.current = false; setBusy(false); }
  };
  const discard = () => {
    if (!selected || locked.current || receivingRef.current) return;
    clearDraft(selected.id);
    setSaveError('');
  };
  const remove = async () => {
    if (!projectId || !selected || !requireWrite()) throw new PermissionError('Este capítulo não está disponível para edição.');
    if (locked.current || receivingRef.current) throw new Error('Aguarde a operação em andamento.');
    locked.current = true; setBusy(true);
    try {
      await store.deleteChapter(projectId, selected.id);
      setChapters((current) => current.filter((item) => item.id !== selected.id));
      clearDraft(selected.id);
      setSelectedId(''); setSaveError(''); notify('Capítulo excluído.');
    } finally { locked.current = false; setBusy(false); }
  };
  const reset = () => { request.current++; setChapters([]); setSelectedId(''); updateDrafts({}); setSaveError(''); setError(''); setLoading(false); };
  return { chapters, loading, error, load, selected, draft, dirty, select, change, create, save, remove, discard, reset, busy, receiving, receive, saveError, createError,
    isBusy: () => locked.current || receivingRef.current, clearCreateError: () => setCreateError('') };
}
