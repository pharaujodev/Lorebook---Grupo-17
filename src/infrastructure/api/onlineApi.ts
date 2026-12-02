import { AuthError, USER_STATUSES, type AuthUser, type LoginInput } from '../../domain/auth/authTypes';
import type { AdminProjectMetadata, AdminStore, AdminUser, AdminUserDetail, DatabaseDiagnostics } from '../../domain/types/admin';
import { ADMIN_ONLY_MESSAGE, PermissionError } from '../../domain/permissions/permissions';
import { chapterStatuses, type Chapter, type Project } from '../../domain/types/content';
import type { ContentStore } from '../../domain/types/contentStore';
import { isUserRole, normalizeEmail } from '../../domain/validation/authValidation';
import { ContentValidationError } from '../../domain/validation/contentValidation';

export type OnlineApiConfig = { authUrl: string; publishableKey: string; apiUrl: string };
export type OnlineSession = { userId: string; email: string; accessToken: string; refreshToken?: string };

export class OnlineAuthRejected extends AuthError {}
export class OnlineNetworkError extends ContentValidationError {}
export class OnlineApiProblem extends Error {
  constructor(public readonly code: string, message: string) { super(message); }
}
export class OnlineRequestError extends PermissionError {
  constructor(public readonly status: number, message: string) { super(message); }
}

export function getOnlineApiConfig(): OnlineApiConfig | null {
  const authUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const apiUrl = process.env.EXPO_PUBLIC_LOREBOOK_API_URL?.trim().replace(/\/+$/, '');
  return authUrl && publishableKey && apiUrl ? { authUrl, publishableKey, apiUrl } : null;
}

export async function signInOnline(config: OnlineApiConfig, input: LoginInput, signal: AbortSignal): Promise<OnlineSession> {
  const email = normalizeEmail(input.email);
  const response = await fetch(`${config.authUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: config.publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: input.password }),
    signal,
  });
  if (response.status === 400) {
    const detail = await response.json().catch(() => null);
    throw new AuthError(detail?.error_code === 'email_not_confirmed'
      ? 'Confirme o e-mail da sua conta online para entrar.'
      : 'E-mail ou senha da conta online inválidos.');
  }
  if (response.status === 429) throw new AuthError('Muitas tentativas. Aguarde um pouco e tente novamente.');
  if (!response.ok) throw new AuthError('Não foi possível autenticar a conta online. Confira a configuração do Supabase.');

  return parseSession(await response.json(), email);
}

export async function refreshOnlineSession(config: OnlineApiConfig, refreshToken: string, previousEmail: string,
  signal: AbortSignal): Promise<OnlineSession> {
  const response = await fetch(`${config.authUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { apikey: config.publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
    signal,
  });
  const body = await response.json().catch(() => null);
  if (response.status === 400 || response.status === 401 || response.status === 403) {
    throw new OnlineAuthRejected('Entre novamente para confirmar o acesso à sua conta.');
  }
  if (!response.ok) throw new AuthError('Não foi possível renovar a sessão agora.');
  const result = parseSession(body, previousEmail);
  if (!result.refreshToken) throw new AuthError('O serviço de autenticação não retornou a renovação da sessão.');
  return result;
}

function parseSession(result: { access_token?: unknown; refresh_token?: unknown; user?: { id?: unknown; email?: unknown } } | null,
  fallbackEmail: string): OnlineSession {
  if (typeof result?.access_token !== 'string' || !result.access_token.trim()
      || typeof result.user?.id !== 'string' || !result.user.id) {
    throw new AuthError('O login online não retornou uma sessão válida.');
  }
  return { userId: result.user.id, email: typeof result.user.email === 'string' ? result.user.email : fallbackEmail,
    accessToken: result.access_token, refreshToken: typeof result.refresh_token === 'string' ? result.refresh_token : undefined };
}

export async function signUpOnline(config: OnlineApiConfig, input: LoginInput, signal: AbortSignal): Promise<'email-confirmation' | 'ready'> {
  const response = await fetch(`${config.authUrl}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: config.publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: normalizeEmail(input.email), password: input.password }),
    signal,
  });
  const result = await response.json().catch(() => null);
  if (response.ok) {
    if (typeof result?.access_token === 'string' && result.access_token && typeof result.user?.id === 'string') return 'ready';
    if (typeof result?.id === 'string' || typeof result?.user?.id === 'string') return 'email-confirmation';
  }
  if (result?.error_code === 'user_already_exists' || result?.error_code === 'email_exists') return 'email-confirmation';
  if (response.status === 429) throw new AuthError('Muitas tentativas de cadastro. Aguarde um pouco e tente novamente.');
  if (result?.error_code === 'signup_disabled' || result?.error_code === 'email_provider_disabled') {
    throw new AuthError('O cadastro online está desativado. Se você já tem conta, use a opção de entrar.');
  }
  if (result?.error_code === 'weak_password') throw new AuthError('A senha não atende aos requisitos do cadastro online. Use uma senha mais forte.');
  if (result?.error_code === 'email_address_invalid') throw new AuthError('Informe um e-mail válido.');
  if (result?.error_code === 'email_address_not_authorized') throw new AuthError('O serviço de confirmação ainda não aceita este e-mail. Entre em contato com o suporte do LoreBook.');
  throw new AuthError('Não foi possível concluir o cadastro online. Tente novamente.');
}

export async function listOnlineProjects(config: OnlineApiConfig, session: OnlineSession, signal: AbortSignal): Promise<Project[]> {
  return list(await requestOnline(config, session, '/api/projects', 'GET', undefined, signal),
    (item) => ({ ...projectMetadata(item), ownerUserId: session.userId }));
}

export function createOnlineContentStore(config: OnlineApiConfig, session: OnlineSession): ContentStore {
  const projectsPath = '/api/projects';
  const projectPath = (id: string) => `${projectsPath}/${encodeURIComponent(id)}`;
  const chaptersPath = (projectId: string) => `${projectPath(projectId)}/chapters`;
  const chapterPath = (projectId: string, chapterId: string) =>
    `${chaptersPath(projectId)}/${encodeURIComponent(chapterId)}`;

  const request = (path: string, method?: string, body?: object) => requestOnline(config, session, path, method, body);

  function project(value: unknown): Project {
    return { ...projectMetadata(value), ownerUserId: session.userId };
  }

  return {
    listProjects: async () => list(await request(projectsPath), project),
    getProject: async (id) => project(await request(projectPath(id))),
    createProject: async (input) => project(await request(projectsPath, 'POST', input)),
    updateProject: async (id, input) => project(await request(projectPath(id), 'PUT', input)),
    deleteProject: async (id) => { await request(projectPath(id), 'DELETE'); },
    listChapters: async (id) => list(await request(chaptersPath(id)), chapter),
    createChapter: async (id, title) => chapter(await request(chaptersPath(id), 'POST', { title })),
    saveChapter: async (id, chapterId, draft, version) => {
      const result = await request(chapterPath(id, chapterId), 'PUT', { ...draft, ...version });
      const saved = chapter(result);
      const original = (result as { original?: unknown }).original;
      return { chapter: saved, original: original ? chapter(original) : null };
    },
    deleteChapter: async (id, chapterId) => { await request(chapterPath(id, chapterId), 'DELETE'); },
  };
}

export async function getOnlineAccount(config: OnlineApiConfig, session: OnlineSession, signal: AbortSignal) {
  const user = account(await requestOnline(config, session, '/api/me', 'GET', undefined, signal));
  if (user.id !== session.userId || user.status !== USER_STATUSES.ACTIVE) throw invalidResponse();
  return user;
}

export function createOnlineAdminStore(config: OnlineApiConfig, session: OnlineSession): AdminStore {
  const usersPath = '/api/admin/users';
  const userPath = (id: string) => `${usersPath}/${encodeURIComponent(id)}`;
  const request = (path: string, method?: string, body?: object) => requestOnline(config, session, path, method, body);
  return {
    listUsers: async () => list(await request(usersPath), adminUser),
    getUserDetail: async (id) => adminDetail(await request(userPath(id))),
    updateUserStatus: async (id, status) => { await request(`${userPath(id)}/status`, 'PUT', { status }); },
    getDiagnostics: async () => diagnostics(await request('/api/admin/diagnostics')),
  };
}

export async function requestOnline(config: OnlineApiConfig, session: OnlineSession, path: string,
  method = 'GET', body?: object, signal?: AbortSignal): Promise<unknown> {
  let response;
  try {
    response = await fetch(`${config.apiUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch {
    throw new OnlineNetworkError('Não foi possível conectar à API. Confira a rede e tente novamente.');
  }
  if (!response.ok) await rejectOnlineResponse(response, path);
  return response.status === 204 ? null : response.json();
}

export async function rejectOnlineResponse(response: Pick<Response, 'status' | 'json'>, path: string): Promise<never> {
  if (response.status === 401) throw new OnlineRequestError(401, 'Sua sessão online expirou. Entre novamente.');
  if (response.status === 403) {
    if (path === '/api/me') throw new OnlineRequestError(403, 'Esta conta está desativada ou indisponível no LoreBook.');
    if (path.startsWith('/api/admin/')) {
      const error = await response.json().catch(() => null);
      throw new PermissionError(typeof error?.message === 'string' ? error.message : ADMIN_ONLY_MESSAGE);
    }
    throw new OnlineRequestError(403, 'Sua conta não tem acesso ao acervo online. Verifique se ela está ativa.');
  }
  const problem = await response.json().catch(() => null);
  if (typeof problem?.code === 'string' && typeof problem?.message === 'string') {
    throw new OnlineApiProblem(problem.code, problem.message);
  }
  if (response.status === 404) throw new PermissionError('Conteúdo indisponível para esta conta.');
  if (response.status === 400) {
    throw new ContentValidationError(typeof problem?.message === 'string' ? problem.message : 'Confira os dados enviados.');
  }
  throw new Error('Falha na API do LoreBook.');
}

function projectMetadata(value: unknown): AdminProjectMetadata {
  if (!value || typeof value !== 'object') throw invalidResponse();
  const row = value as Partial<AdminProjectMetadata>;
  if (typeof row.id !== 'string' || typeof row.title !== 'string' || typeof row.genre !== 'string'
      || typeof row.updatedAt !== 'string' || typeof row.chapters !== 'number' || typeof row.progress !== 'number') {
    throw invalidResponse();
  }
  return {
    id: row.id, title: row.title, genre: row.genre,
    updatedAt: row.updatedAt, chapters: row.chapters, progress: row.progress,
  };
}

function account(value: unknown): AuthUser {
  if (!value || typeof value !== 'object') throw invalidResponse();
  const row = value as Partial<AuthUser>;
  if (typeof row.id !== 'string' || typeof row.name !== 'string' || typeof row.email !== 'string'
      || !isUserRole(row.role) || (row.status !== USER_STATUSES.ACTIVE && row.status !== USER_STATUSES.DISABLED)) {
    throw invalidResponse();
  }
  return { id: row.id, name: row.name, email: row.email, role: row.role, status: row.status };
}

function adminUser(value: unknown): AdminUser {
  const user = account(value);
  const projectCount = (value as Partial<AdminUser>).projectCount;
  if (typeof projectCount !== 'number') throw invalidResponse();
  return { ...user, projectCount };
}

function adminDetail(value: unknown): AdminUserDetail {
  if (!value || typeof value !== 'object') throw invalidResponse();
  const row = value as Partial<AdminUserDetail>;
  return { user: adminUser(row.user), projects: list(row.projects, projectMetadata) };
}

function diagnostics(value: unknown): DatabaseDiagnostics {
  if (!value || typeof value !== 'object') throw invalidResponse();
  const row = value as Partial<DatabaseDiagnostics>;
  if (typeof row.projects !== 'number' || typeof row.chapters !== 'number'
      || typeof row.users !== 'number' || typeof row.unownedProjects !== 'number') {
    throw invalidResponse();
  }
  return { projects: row.projects, chapters: row.chapters, users: row.users, unownedProjects: row.unownedProjects };
}

export function signOutOnline(config: OnlineApiConfig, session: OnlineSession): Promise<Response> {
  return fetch(`${config.authUrl}/auth/v1/logout?scope=local`, {
    method: 'POST',
    headers: { apikey: config.publishableKey, Authorization: `Bearer ${session.accessToken}` },
  });
}

function list<T>(value: unknown, parse: (row: unknown) => T): T[] {
  if (!Array.isArray(value)) throw invalidResponse();
  return value.map(parse);
}

function chapter(value: unknown): Chapter {
  if (!value || typeof value !== 'object') throw invalidResponse();
  const row = value as Partial<Chapter>;
  if (typeof row.id !== 'string' || typeof row.number !== 'number' || typeof row.title !== 'string'
      || !row.status || !chapterStatuses.includes(row.status) || typeof row.words !== 'number' || typeof row.content !== 'string') {
    throw invalidResponse();
  }
  if (row.revision !== undefined && (!Number.isSafeInteger(row.revision) || row.revision < 1)) throw invalidResponse();
  return { id: row.id, number: row.number, title: row.title, status: row.status, words: row.words, content: row.content,
    revision: row.revision };
}

function invalidResponse() {
  return new ContentValidationError('A API retornou dados incompatíveis. Confira se o backend está atualizado.');
}
