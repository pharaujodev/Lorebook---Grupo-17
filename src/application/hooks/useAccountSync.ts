import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { AuthUser } from '../../domain/auth/authTypes';
import { isSyncPending, type SyncLink } from '../../domain/sync/projectSync';
import { contentError } from '../../domain/validation/contentValidation';
import { createSyncRepository } from '../../data/repositories/syncRepository';
import { listOnlineProjects, OnlineNetworkError, OnlineRequestError, type OnlineApiConfig, type OnlineSession } from '../../infrastructure/api/onlineApi';
import { createSyncApi, SyncApiError } from '../../infrastructure/api/syncApi';
import { synchronizeLibrary, type ApplyDownloadedProject } from '../sync/synchronizeLibrary';

type Phase = 'idle' | 'syncing' | 'offline' | 'error';

export function useAccountSync(db: SQLiteDatabase, user: AuthUser, config: OnlineApiConfig,
  getSession: (token?: string) => Promise<OnlineSession>) {
  const repository = useMemo(() => createSyncRepository(db, user), [db, user.id]); // Identidade estável durante a renovação.
  const [links, setLinks] = useState<SyncLink[]>([]);
  const [phase, setPhase] = useState<Phase>('syncing');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState('');
  const [changes, setChanges] = useState(0);
  const [waitingProject, setWaitingProject] = useState<string>();
  const lifecycle = useRef<AbortController | null>(null);
  const running = useRef(false);
  const retrySoon = useRef(false);
  const downloadHandler = useRef<ApplyDownloadedProject | null>(null);

  const refreshLinks = useCallback(async () => { setLinks(await repository.links()); }, [repository]);
  const setDownloadHandler = useCallback((handler: ApplyDownloadedProject | null) => {
    downloadHandler.current = handler;
  }, []);
  const beforeOpen = useCallback(() => repository.waitForWrites(), [repository]);

  const syncNow = useCallback(async () => {
    const signal = lifecycle.current?.signal;
    if (!signal || signal.aborted || running.current) return;
    running.current = true;
    setPhase('syncing');
    setError('');
    const deadline = new AbortController();
    const abort = () => deadline.abort();
    signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, 25000);
    try {
      const sync = async (session: OnlineSession) => {
        if (session.userId !== user.id || signal.aborted) return;
        const transport = createSyncApi(config, session);
        await synchronizeLibrary(repository, user.id, transport,
          () => false, deadline.signal, (result) => {
            if (signal.aborted) return;
            if (result.changed) setChanges((count) => count + 1);
            if (result.conflict) {
              setWaitingProject(undefined);
              setConflict('O LoreBook preservou as versões em conflito. Confira as obras na biblioteca.');
            }
          }, async (id, deleted, apply) => {
            const changed = await (downloadHandler.current?.(id, deleted, apply) ?? apply());
            if (!signal.aborted) setWaitingProject((current) => changed ? (current === id ? undefined : current) : id);
            return changed;
          });

        const catalog = await listOnlineProjects(config, session, deadline.signal);
        const known = new Set((await repository.links()).map((link) => link.remoteId));
        for (const project of catalog) {
          if (deadline.signal.aborted) return;
          if (known.has(project.id)) continue;
          const snapshot = await transport.pull(project.id, 0, deadline.signal);
          if (snapshot?.manuscript && !deadline.signal.aborted
              && await repository.import(user.id, project.id, snapshot, true)) {
            setChanges((count) => count + 1);
          }
        }
      };

      const session = await getSession();
      try { await sync(session); }
      catch (failure) {
        if (!(failure instanceof SyncApiError || failure instanceof OnlineRequestError) || failure.status !== 401) throw failure;
        const renewed = await getSession(session.accessToken);
        await sync(renewed);
      }
      if (!signal.aborted) {
        setPhase(deadline.signal.aborted ? 'offline' : 'idle');
        if (deadline.signal.aborted) setError('A sincronização demorou. O LoreBook tentará novamente.');
      }
    } catch (failure) {
      if (signal.aborted) return;
      if ((failure instanceof SyncApiError || failure instanceof OnlineRequestError) && failure.status === 403) {
        // Confirma o estado da conta antes de fechar uma sessão por um 403 de infraestrutura.
        try {
          const session = await getSession();
          await getSession(session.accessToken);
        } catch { /* Uma revogação confirmada é tratada pela sessão. */ }
        setPhase('error');
      } else {
        const offline = deadline.signal.aborted || failure instanceof TypeError || failure instanceof OnlineNetworkError
          || failure instanceof SyncApiError && failure.status === 0;
        setPhase(offline ? 'offline' : 'error');
      }
      setError(contentError(failure, 'A API está indisponível. As alterações salvas ficam neste dispositivo.'));
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      try { if (!signal.aborted) await refreshLinks(); }
      catch { if (!signal.aborted) setError('Não foi possível ler a fila de sincronização.'); }
      running.current = false;
      if (retrySoon.current && !signal.aborted) {
        retrySoon.current = false;
        void syncNow();
      }
    }
  }, [config, getSession, refreshLinks, repository, user.id]);

  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller;
    void refreshLinks().catch(() => {});
    void syncNow();
    const refresh = () => { void syncNow(); };
    const interval = setInterval(() => { if (AppState.currentState !== 'background') refresh(); }, 8000);
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    const onVisibility = () => { if (document.visibilityState === 'visible') refresh(); };
    if (Platform.OS === 'web') {
      window.addEventListener('online', refresh);
      document.addEventListener('visibilitychange', onVisibility);
    }
    return () => {
      controller.abort();
      clearInterval(interval);
      listener.remove();
      if (Platform.OS === 'web') {
        window.removeEventListener('online', refresh);
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [refreshLinks, syncNow]);

  function afterLocalChange() {
    void refreshLinks().catch(() => {});
    if (running.current) retrySoon.current = true;
    else void syncNow();
  }

  function status(id: string) {
    const link = links.find((candidate) => candidate.localId === id);
    if (waitingProject === id && link && !isSyncPending(link) && phase !== 'offline' && phase !== 'error') {
      return 'Atualização aguardando o fim da edição';
    }
    if (phase === 'offline') return link && !isSyncPending(link) ? 'Sem conexão · versão do dispositivo' : 'Sem conexão · alterações na fila';
    if (phase === 'error') return link && !isSyncPending(link)
      ? 'Sincronização indisponível · versão do dispositivo' : 'Sincronização pendente · verifique a conta';
    if (link && !isSyncPending(link)) return 'Sincronizada';
    return 'Sincronização pendente';
  }

  const remoteProjectId = (localId: string) => links.find((link) => link.localId === localId && link.revision > 0)?.remoteId;

  return { remoteProjectId, changes, phase, error, conflict, status, setDownloadHandler, beforeOpen, syncNow, afterLocalChange };
}

export type AccountSync = ReturnType<typeof useAccountSync>;
