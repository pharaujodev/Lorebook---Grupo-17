import type { CreditPackageAdminApi, CreditStoreApi } from '../../domain/credits/creditStore';
import { createCreditStoreApi } from './creditStoreApi';
import type { EditorActionResult } from '../../domain/ai/editorActions';
import type { AiApi, AiIntegration, ChatView, CreditWallet } from '../../domain/ai/workChat';
import { OnlineRequestError, requestOnline, type OnlineApiConfig, type OnlineSession } from './onlineApi';
import { requestWorkChatStream } from './workChatStream';
import type { CreditUsageSummary } from '../../domain/credits/creditUsage';

export function createWorkChatApi(config: OnlineApiConfig,
  getSession: (expiredToken?: string) => Promise<OnlineSession>): AiApi & CreditStoreApi & CreditPackageAdminApi {
  async function withSession<T>(run: (session: OnlineSession, signal: AbortSignal) => Promise<T>, timeout: number,
    signal?: AbortSignal): Promise<T> {
    const deadline = new AbortController();
    const abort = () => deadline.abort();
    if (signal?.aborted) abort();
    signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, timeout);
    try {
      const session = await getSession();
      try { return await run(session, deadline.signal); }
      catch (error) {
        if (!(error instanceof OnlineRequestError) || error.status !== 401) throw error;
        const refreshed = await getSession(session.accessToken);
        if (refreshed.userId !== session.userId) throw error;
        return await run(refreshed, deadline.signal);
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }

  const chat = (projectId: string) => '/api/projects/' + encodeURIComponent(projectId) + '/ai/chat';
  const actions = (projectId: string) => '/api/projects/' + encodeURIComponent(projectId) + '/ai/actions';
  const credits = (userId: string) => '/api/admin/users/' + encodeURIComponent(userId) + '/credits';

  function request<T>(path: string, method?: string, body?: object, signal?: AbortSignal): Promise<T> {
    const generating = path.endsWith('/ai/chat') || path.endsWith('/ai/actions');
    const timeout = method === 'POST' && generating ? 105000 : 50000;
    return withSession((session, deadline) => requestOnline(config, session, path, method, body, deadline) as Promise<T>,
      timeout, signal);
  }

  return {
    ...createCreditStoreApi(request),
    view: (projectId, signal) => request<ChatView>(chat(projectId), 'GET', undefined, signal),
    send: (projectId, input, onText) => onText
      ? withSession((session, deadline) => requestWorkChatStream(config, session, chat(projectId) + '/stream',
        input, deadline, onText), 105000)
      : request<ChatView>(chat(projectId), 'POST', input),
    clear: (projectId) => request<ChatView>(chat(projectId), 'DELETE'),
    runEditorAction: (projectId, input) => request<EditorActionResult>(actions(projectId), 'POST', input),
    wallet: (signal) => request<CreditWallet>('/api/credits', 'GET', undefined, signal),
    usageSummary: (signal) => request<CreditUsageSummary>('/api/credits/summary', 'GET', undefined, signal),
    userCredits: (userId, signal) => request<CreditWallet>(credits(userId), 'GET', undefined, signal),
    grant: (userId, grant) => request<CreditWallet>(credits(userId), 'POST', grant),
    integration: (signal) => request<AiIntegration>('/api/admin/ai', 'GET', undefined, signal),
    updateIntegration: (update) => request<AiIntegration>('/api/admin/ai', 'PUT', update),
    discoverModels: (endpoint, key) => request<string[]>('/api/admin/ai/models', 'POST', { endpoint, key }),
  };
}
