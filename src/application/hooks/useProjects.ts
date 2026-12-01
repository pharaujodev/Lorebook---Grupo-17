import { useCallback, useEffect, useRef, useState } from 'react';
import type { ContentStore } from '../../domain/types/contentStore';
import { contentError, ProjectInput } from '../../domain/validation/contentValidation';
import { useFeedback } from '../contexts/FeedbackContext';
import { Project } from '../../domain/types/content';

export function useProjects(store: ContentStore) {
  const { notify } = useFeedback();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const locked = useRef(false);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++request.current;
    setLoading(true); setError('');
    try { const rows = await store.listProjects(); if (current === request.current) setProjects(rows); }
    catch (failure) { if (current === request.current) setError(contentError(failure, 'Não foi possível carregar suas obras. Tente novamente.')); }
    finally { if (current === request.current) setLoading(false); }
  }, [store]);
  useEffect(() => { void refresh(); return () => { request.current++; }; }, [refresh]);
  const save = async (input: ProjectInput, id?: string): Promise<Project | null> => {
    if (locked.current) return null;
    locked.current = true; setSaving(true); setFormError('');
    try {
      const result = id ? await store.updateProject(id, input) : await store.createProject(input);
      request.current++; setLoading(false); setError('');
      setProjects((current) => id ? current.map((item) => item.id === id ? result : item) : [...current, result]);
      // Recarrega o acervo completo se a criação aconteceu durante a carga inicial.
      void refresh();
      notify(id ? 'Obra atualizada.' : 'Obra criada com sucesso.');
      return result;
    } catch (failure) { setFormError(contentError(failure, 'Não foi possível salvar a obra. Seus campos foram mantidos.')); return null; }
    finally { locked.current = false; setSaving(false); }
  };
  const remove = async (id: string) => {
    if (locked.current) throw new Error('Aguarde a operação em andamento.');
    locked.current = true; setSaving(true);
    try {
      await store.deleteProject(id);
      request.current++; setLoading(false); setError('');
      setProjects((current) => current.filter((item) => item.id !== id));
      notify('Obra e capítulos excluídos.');
    } finally { locked.current = false; setSaving(false); }
  };
  return { projects, loading, error, refresh, save, remove, saving, formError, isBusy: () => locked.current, clearFormError: () => setFormError('') };
}
