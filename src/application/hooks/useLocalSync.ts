import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';
import { AuthError, type AuthUser, type LoginInput } from '../../domain/auth/authTypes';
import { validateLogin } from '../../domain/validation/authValidation';
import { isSyncPending, type SyncLink } from '../../domain/sync/projectSync';
import type { Project } from '../../domain/types/content';
import { contentError } from '../../domain/validation/contentValidation';
import { createSyncRepository } from '../../data/repositories/syncRepository';
import { createOnlineContentStore, getOnlineAccount, getOnlineApiConfig, signInOnline, signOutOnline,
  type OnlineSession } from '../../infrastructure/api/onlineApi';
import { createSyncApi, SyncApiError, type SyncTransport } from '../../infrastructure/api/syncApi';
import { inTransaction } from '../../infrastructure/database/transactions';
import { synchronizeLibrary } from '../sync/synchronizeLibrary';

type Connection = { session: OnlineSession; api: SyncTransport; lifetime: AbortController };
type Phase = 'idle' | 'syncing' | 'offline' | 'error';
const config = getOnlineApiConfig();

export function useLocalSync(db: SQLiteDatabase, user: AuthUser) {
  const repository = useMemo(() => createSyncRepository(db, user), [db, user]);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [links, setLinks] = useState<SyncLink[]>([]);
  const [catalog, setCatalog] = useState<Project[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [changes, setChanges] = useState(0);
  const [conflict, setConflict] = useState('');
  const request = useRef<AbortController | null>(null);
  const running = useRef(false);
  const mutating = useRef(false);
  const activeProject = useRef<string | undefined>(undefined);

  const refreshLinks = useCallback(async () => {
    setLinks(await repository.links());
  }, [repository]);

  useEffect(() => { void refreshLinks().catch(() => {}); }, [refreshLinks]);
  useEffect(() => () => request.current?.abort(), []);

  const setActiveProject = useCallback((id?: string) => { activeProject.current = id; }, []);
  const beforeOpen = useCallback(async (id: string) => {
    setActiveProject(id);
    await inTransaction(db, async () => {});
  }, [db, setActiveProject]);

  const disconnect = useCallback(() => {
    setConnection(null);
    setCatalog([]);
    setPhase('idle');
    setError('');
    if (config && connection) {
      connection.lifetime.abort();
      void signOutOnline(config, connection.session).catch(() => {});
    }
  }, [connection]);

  const syncNow = useCallback(async () => {
    if (!connection || running.current || mutating.current || connection.lifetime.signal.aborted) return;
    const signal = connection.lifetime.signal;
    running.current = true;
    setPhase('syncing');
    setError('');
    try {
      await synchronizeLibrary(repository, connection.session.userId, connection.api,
        (id) => activeProject.current === id, signal, ({ changed, conflict: detected }) => {
          if (changed) setChanges((current) => current + 1);
          if (detected) setConflict('Houve um conflito. Confira as versões na biblioteca antes de continuar.');
        });
      if (!signal.aborted) setPhase('idle');
    } catch (failure) {
      if (signal.aborted) return;
      if (failure instanceof SyncApiError && (failure.status === 401 || failure.status === 403)) {
        disconnect();
        setError(failure.message);
      } else {
        setPhase(failure instanceof SyncApiError && failure.status === 0 ? 'offline' : 'error');
        setError(contentError(failure, 'Não foi possível sincronizar. As alterações salvas continuam no aparelho.'));
      }
    } finally {
      try {
        if (!signal.aborted) await refreshLinks();
      } finally { running.current = false; }
    }
  }, [connection, disconnect, refreshLinks, repository]);

  useEffect(() => {
    if (!connection) return;
    const run = () => { void syncNow().catch(() => {}); };
    run();
    const interval = setInterval(() => { if (AppState.currentState !== 'background') run(); }, 8000);
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') run(); });
    if (Platform.OS === 'web') window.addEventListener('online', run);
    return () => {
      connection.lifetime.abort();
      clearInterval(interval);
      listener.remove();
      if (Platform.OS === 'web') window.removeEventListener('online', run);
    };
  }, [connection, syncNow]);

  async function connect(input: LoginInput) {
    if (!config || request.current || connection) return;
    const invalid = validateLogin(input);
    if (invalid) { setError(invalid); return; }
    const controller = new AbortController();
    request.current = controller;
    setConnecting(true);
    setError('');
    try {
      const session = await signInOnline(config, input, controller.signal);
      await getOnlineAccount(config, session, controller.signal);
      if (controller.signal.aborted) return;
      setConnection({ session, api: createSyncApi(config, session), lifetime: new AbortController() });
      setPhase('idle');
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof AuthError ? failure.message
          : contentError(failure, 'Não foi possível conectar à conta online. Confira a conexão.'));
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setConnecting(false);
      }
    }
  }

  const refreshCatalog = useCallback(async () => {
    if (!config || !connection) return;
    const signal = connection.lifetime.signal;
    setError('');
    try {
      const remote = await createOnlineContentStore(config, connection.session).listProjects();
      if (!signal.aborted) setCatalog(remote);
    } catch (failure) {
      if (!signal.aborted) setError(contentError(failure, 'A biblioteca online está indisponível.'));
    }
  }, [connection]);

  async function changeLink(action: (active: Connection) => Promise<void>) {
    if (!connection || mutating.current) throw new SyncApiError(401, 'Entre com a conta online para continuar.');
    mutating.current = true;
    setBusy(true);
    setError('');
    try {
      await action(connection);
      await refreshLinks();
    } catch (failure) {
      const message = contentError(failure, 'Não foi possível vincular esta obra.');
      setError(message);
      throw new SyncApiError(failure instanceof SyncApiError ? failure.status : 400, message);
    } finally {
      mutating.current = false;
      setBusy(false);
    }
    void syncNow().catch(() => {});
  }

  function link(id: string) {
    return changeLink((active) => repository.link(id, active.session.userId));
  }

  function download(remoteId: string) {
    return changeLink(async (active) => {
      const signal = active.lifetime.signal;
      const snapshot = await active.api.pull(remoteId, 0, signal);
      if (snapshot && !signal.aborted) {
        await repository.import(active.session.userId, remoteId, snapshot);
        setChanges((current) => current + 1);
      }
    });
  }

  function afterLocalChange() {
    void refreshLinks().catch(() => {});
    void syncNow().catch(() => {});
  }

  function status(id: string) {
    const link = links.find((candidate) => candidate.localId === id);
    if (!link) return undefined;
    const pending = isSyncPending(link);
    if (!connection || connection.session.userId !== link.accountId) {
      return pending ? 'Sincronização pendente · entre com a conta vinculada' : 'Vinculada · conta online desconectada';
    }
    if (phase === 'offline') return pending ? 'Sem conexão · alterações na fila' : 'Sem conexão · versão local';
    if (phase === 'error') return pending ? 'Sincronização pendente · verifique a fila' : 'Sincronização indisponível';
    return pending ? 'Sincronização pendente' : 'Sincronizada';
  }

  return { available: !!config, links, phase, error, busy, connecting, catalog, conflict, changes,
    account: connection?.session, status, setActiveProject, beforeOpen, connect, disconnect, link, download,
    syncNow, refreshCatalog, afterLocalChange, clearConflict: () => setConflict('') };
}

export type LocalSync = ReturnType<typeof useLocalSync>;
