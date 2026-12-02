import type { SyncChange, SyncManuscript, SyncReceipt, SyncSnapshot } from '../../domain/sync/projectSync';
import { isPlanningEntry } from '../../domain/planning/planning';
import { chapterStatuses } from '../../domain/types/content';
import { ContentValidationError } from '../../domain/validation/contentValidation';
import type { OnlineApiConfig, OnlineSession } from './onlineApi';

export class SyncApiError extends ContentValidationError {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

function invalidResponse(): never {
  throw new SyncApiError(502, 'Resposta de sincronização inválida. Confira a versão do Spring Boot.');
}

function isRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isManuscript(value: unknown): value is SyncManuscript {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<SyncManuscript>;
  return typeof row.title === 'string' && typeof row.genre === 'string' && Array.isArray(row.chapters)
    && (row.planning === undefined || Array.isArray(row.planning) && row.planning.every(isPlanningEntry))
    && row.chapters.every((chapter) => chapter && typeof chapter.key === 'string' && chapter.key.length > 0
      && Number.isSafeInteger(chapter.number) && chapter.number > 0 && typeof chapter.title === 'string'
      && chapterStatuses.includes(chapter.status) && typeof chapter.content === 'string');
}

export function createSyncApi(config: OnlineApiConfig, session: OnlineSession) {
  async function request(remoteId: string, signal: AbortSignal, change?: SyncChange, revision?: number): Promise<unknown> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal.aborted) abort();
    signal.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(abort, 15000);
    try {
      const query = revision ? `?knownRevision=${revision}` : '';
      const response = await fetch(`${config.apiUrl}/api/sync/v2/projects/${encodeURIComponent(remoteId)}${query}`, {
        method: change ? 'PUT' : 'GET',
        headers: { Authorization: `Bearer ${session.accessToken}`, ...(change && { 'Content-Type': 'application/json' }) },
        body: change ? JSON.stringify(change) : undefined,
        signal: controller.signal,
      });
      if (response.status === 204) return null;
      const result = await response.json().catch(() => null);
      if (response.ok) return result ?? invalidResponse();
      const message = response.status === 401 || response.status === 403
        ? 'Entre novamente com a conta online vinculada para sincronizar.'
        : typeof result?.message === 'string' ? result.message : 'A API não concluiu a sincronização. Tente novamente.';
      throw new SyncApiError(response.status, message);
    } catch (error) {
      if (error instanceof SyncApiError) throw error;
      throw new SyncApiError(0, 'Sem conexão com a API. As alterações salvas ficam na fila.');
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
    }
  }

  return {
    async pull(remoteId: string, revision: number, signal: AbortSignal): Promise<SyncSnapshot | null> {
      const result = await request(remoteId, signal, undefined, revision);
      if (result === null) return null;
      if (typeof result !== 'object') return invalidResponse();
      const response = result as Partial<SyncSnapshot>;
      if (!isRevision(response.revision) || (response.manuscript !== null && !isManuscript(response.manuscript))) return invalidResponse();
      return { revision: response.revision, manuscript: response.manuscript };
    },
    async push(remoteId: string, change: SyncChange, signal: AbortSignal): Promise<SyncReceipt> {
      const result = await request(remoteId, signal, change);
      if (!result || typeof result !== 'object') return invalidResponse();
      const row = result as Partial<SyncReceipt>;
      const copyId = row.copyId ?? null;
      const copyRevision = row.copyRevision ?? null;
      if (row.projectId !== remoteId || !isRevision(row.revision) || typeof row.deleted !== 'boolean'
        || typeof row.conflict !== 'boolean' || (copyId ? !isRevision(copyRevision) || !row.conflict : copyRevision !== null)) {
        return invalidResponse();
      }
      return { projectId: remoteId, revision: row.revision, conflict: row.conflict, deleted: row.deleted, copyId, copyRevision };
    },
  };
}

export type SyncTransport = ReturnType<typeof createSyncApi>;
