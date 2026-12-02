import { useRef, useState } from 'react';
import type { AuthUser } from '../../domain/auth/authTypes';
import { canEditProject } from '../../domain/permissions/permissions';
import type { Project } from '../../domain/types/content';
import type { ContentStore } from '../../domain/types/contentStore';
import { contentError } from '../../domain/validation/contentValidation';

// Estado do contexto de obra + feedback; App apenas coordena a navegação.
export function useProjectAccess(store: ContentStore, user: AuthUser) {
  const [project, setProject] = useState<Project | null>(null);
  const [opening, setOpening] = useState(false);
  const [accessError, setAccessError] = useState('');
  const request = useRef(0);
  const open = async (id: string) => {
    const current = ++request.current;
    setOpening(true); setAccessError('');
    try {
      const result = await store.getProject(id);
      if (current !== request.current) return null;
      setProject(result);
      return result;
    } catch (failure) {
      if (current === request.current) setAccessError(contentError(failure, 'Não foi possível abrir esta obra. Tente novamente.'));
      return null;
    } finally { if (current === request.current) setOpening(false); }
  };
  const requireProjectWrite = () => {
    const allowed = !!project && canEditProject(user, project.ownerUserId);
    if (!allowed) setAccessError('Esta obra não está disponível para edição neste contexto.');
    return allowed;
  };
  const clear = () => { request.current++; setProject(null); setAccessError(''); setOpening(false); };
  return { project, opening, accessError, open, requireProjectWrite, clear };
}
