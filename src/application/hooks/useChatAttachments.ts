import { useState } from 'react';
import { MAX_CHAT_CONTEXT, planningContext } from '../../domain/ai/workChat';
import type { PlanningEntry, PlanningStore } from '../../domain/planning/planning';

export function useChatAttachments(planning: PlanningStore, localId: string) {
  const [excerpt, setExcerpt] = useState('');
  const [attached, setAttached] = useState<PlanningEntry[]>([]);
  const [entries, setEntries] = useState<PlanningEntry[] | null>(null);
  const [entryError, setEntryError] = useState(false);
  const [entryLoading, setEntryLoading] = useState(false);
  const [picker, setPicker] = useState(false);

  async function showPicker() {
    setPicker((open) => !open);
    if (picker || entries || entryLoading) return;
    setEntryLoading(true);
    setEntryError(false);
    try { setEntries((await planning.list(localId)).filter((entry) => entry.kind !== 'note')); }
    catch { setEntryError(true); }
    finally { setEntryLoading(false); }
  }

  function toggleEntry(entry: PlanningEntry) {
    setAttached((active) => active.some(({ id }) => id === entry.id)
      ? active.filter(({ id }) => id !== entry.id) : [...active, entry]);
  }

  const context = [excerpt.trim() && 'Trecho do manuscrito\n' + excerpt.trim(), ...attached.map((entry) =>
    (entry.kind === 'character' ? 'Ficha de personagem\n' : 'Bíblia da obra\n') + planningContext(entry))]
    .filter(Boolean).join('\n\n');
  const contextCount = attached.length + (excerpt.trim() ? 1 : 0);
  const contextTooLong = context.length > MAX_CHAT_CONTEXT;
  function clearAttachments() {
    setExcerpt('');
    setAttached([]);
  }

  return { excerpt, setExcerpt, attached, entries, entryError, entryLoading, picker, showPicker, toggleEntry,
    context, contextCount, contextTooLong, clearAttachments };
}

export type ChatAttachments = ReturnType<typeof useChatAttachments>;
