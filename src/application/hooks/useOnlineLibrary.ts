import { useCallback, useEffect, useRef, useState } from 'react';
import type { SQLiteDatabase } from 'expo-sqlite';
import { AuthError, type AuthUser, type LoginInput, type PasswordRegistrationInput } from '../../domain/auth/authTypes';
import { normalizeEmail, validateLogin, validatePasswordRegistration } from '../../domain/validation/authValidation';
import { contentError } from '../../domain/validation/contentValidation';
import { saveDeviceAccount } from '../../data/repositories/deviceAccount';
import { readDeviceSession, saveDeviceSession, watchDeviceSession, withSessionLock, type DeviceSession } from '../../infrastructure/auth/deviceSession';
import { getOnlineAccount, getOnlineApiConfig, OnlineAuthRejected, OnlineRequestError, refreshOnlineSession,
  signInOnline, signOutOnline, signUpOnline, type OnlineSession } from '../../infrastructure/api/onlineApi';

type CredentialsScreen = { kind: 'login' | 'register'; submitting: boolean; error: string; success: string; email: string };
type State = CredentialsScreen | { kind: 'restoring' } | { kind: 'library'; user: AuthUser };
type Access = { device: DeviceSession; session: OnlineSession | null; lifetime: AbortController; persisted: boolean };

const loginState = { kind: 'login', submitting: false, error: '', success: '', email: '' } satisfies CredentialsScreen;
export const onlineConfig = getOnlineApiConfig();
const scope = onlineConfig ? `${onlineConfig.authUrl}|${onlineConfig.apiUrl}` : '';

function networkDeadline(lifetime: AbortSignal) {
  const request = new AbortController();
  const abort = () => request.abort();
  lifetime.addEventListener('abort', abort, { once: true });
  if (lifetime.aborted) abort();
  const deadline = setTimeout(abort, 6500);
  return { signal: request.signal, dispose: () => { clearTimeout(deadline); lifetime.removeEventListener('abort', abort); } };
}

export function useOnlineLibrary(db: SQLiteDatabase) {
  const [state, setState] = useState<State>({ kind: 'restoring' });
  const [notice, setNotice] = useState('');
  const active = useRef<Access | null>(null);
  const pending = useRef<AbortController | null>(null);
  const renewing = useRef<{ owner: Access; task: Promise<OnlineSession> } | null>(null);

  const close = useCallback(async (error = '', revoke = false) => {
    const previous = active.current;
    pending.current?.abort();
    active.current = null;
    previous?.lifetime.abort();
    let message = error;
    try {
      await withSessionLock(async () => {
        const stored = await readDeviceSession(scope);
        if (!active.current && (!stored || stored.user.id === previous?.device.user.id)) await saveDeviceSession(null);
      });
    } catch {
      message = 'Não foi possível remover a sessão lembrada neste aparelho.';
    }
    if (!active.current) {
      setNotice('');
      setState({ ...loginState, email: previous?.device.user.email ?? '', error: message });
    }
    if (revoke && onlineConfig && previous?.session) void signOutOnline(onlineConfig, previous.session).catch(() => {});
  }, []);

  const getSession = useCallback(async (previousToken?: string): Promise<OnlineSession> => {
    const access = active.current;
    const config = onlineConfig;
    if (!access || !config || access.lifetime.signal.aborted) throw new OnlineAuthRejected('Entre na sua conta para sincronizar.');
    if (access.session && previousToken !== access.session.accessToken) return access.session;
    if (renewing.current?.owner === access) return renewing.current.task;

    const task = withSessionLock(async () => {
      if (access.lifetime.signal.aborted) throw new Error('Sessão encerrada.');
      const request = networkDeadline(access.lifetime.signal);
      try {
        try {
          const saved = await readDeviceSession(scope);
          if (saved?.user.id === access.device.user.id) access.device = saved;
          else if (access.persisted) throw new OnlineAuthRejected('A sessão foi encerrada neste dispositivo.');
        } catch (failure) {
          if (failure instanceof OnlineAuthRejected) throw failure;
        }
        const session = await refreshOnlineSession(config, access.device.refreshToken, access.device.user.email, request.signal);
        if (session.userId !== access.device.user.id) throw new OnlineAuthRejected('Entre novamente para confirmar a conta.');
        if (access.lifetime.signal.aborted) throw new Error('Sessão encerrada.');
        access.device = { ...access.device, refreshToken: session.refreshToken! };
        try { await saveDeviceSession(access.device); access.persisted = true; }
        catch { setNotice('Este aparelho não conseguiu guardar a sessão. Ela pode ser solicitada de novo ao reabrir o app.'); }

        const user = await getOnlineAccount(config, session, request.signal);
        if (access.lifetime.signal.aborted) throw new Error('Sessão encerrada.');
        await saveDeviceAccount(db, user);
        if (access.lifetime.signal.aborted) throw new Error('Sessão encerrada.');
        access.session = session;
        access.device = { ...access.device, user };
        try { await saveDeviceSession(access.device); }
        catch { /* A sessão em memória continua válida. */ }
        if (active.current === access) setState({ kind: 'library', user });
        return session;
      } finally { request.dispose(); }
    });

    renewing.current = { owner: access, task };
    try { return await task; }
    catch (failure) {
      if (active.current === access && (failure instanceof OnlineAuthRejected || failure instanceof OnlineRequestError && failure.status === 403)) {
        const latest = await readDeviceSession(scope).catch(() => null);
        if (latest && latest.user.id !== access.device.user.id) {
          access.lifetime.abort();
          if (active.current === access) {
            active.current = null;
            setState({ ...loginState, email: access.device.user.email, error: failure.message });
          }
        } else await close(failure.message);
      }
      throw failure;
    } finally {
      if (renewing.current?.task === task) renewing.current = null;
    }
  }, [db, close]);

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      try {
        const saved = await readDeviceSession(scope);
        if (cancelled) return;
        if (!saved) { setState(loginState); return; }
        await saveDeviceAccount(db, saved.user);
        if (cancelled) return;
        const access = { device: saved, session: null, lifetime: new AbortController(), persisted: true };
        active.current = access;
        try { await getSession(); }
        catch {
          if (!cancelled && active.current === access) setState({ kind: 'library', user: saved.user });
        }
      } catch {
        if (!cancelled) setState({ ...loginState, error: 'Não foi possível restaurar a sessão neste aparelho.' });
      }
    }
    void restore();
    const stopWatching = watchDeviceSession(() => {
      void readDeviceSession(scope).then((saved) => {
        const current = active.current;
        if (!cancelled && current && saved?.user.id !== current.device.user.id) {
          current.lifetime.abort();
          active.current = null;
          setState({ ...loginState, email: current.device.user.email });
        }
      }).catch(() => {});
    });
    return () => { cancelled = true; stopWatching(); pending.current?.abort(); active.current?.lifetime.abort(); active.current = null; };
  }, [db, getSession]);

  const showAuthScreen = useCallback((kind: CredentialsScreen['kind']) => {
    if (!pending.current) setState({ ...loginState, kind });
  }, []);

  async function signIn(input: LoginInput) {
    const config = onlineConfig;
    if (!config || pending.current) return;
    const error = validateLogin(input);
    if (error) { setState({ ...loginState, error }); return; }

    const request = new AbortController();
    pending.current = request;
    setState({ ...loginState, email: normalizeEmail(input.email), submitting: true });
    try {
      const session = await signInOnline(config, input, request.signal);
      const user = await getOnlineAccount(config, session, request.signal);
      if (!session.refreshToken) throw new AuthError('O Supabase não retornou uma sessão que possa ser renovada.');
      if (request.signal.aborted) return;
      await saveDeviceAccount(db, user);
      if (request.signal.aborted) return;
      const device = { scope, user, refreshToken: session.refreshToken };
      let persisted = false;
      await withSessionLock(async () => {
        if (request.signal.aborted) return;
        try { await saveDeviceSession(device); persisted = true; }
        catch { setNotice('Este aparelho não conseguiu guardar a sessão. Ela será solicitada de novo ao reabrir o app.'); }
      });
      if (!request.signal.aborted) {
        active.current = { device, session, lifetime: new AbortController(), persisted };
        setState({ kind: 'library', user });
      }
    } catch (failure) {
      if (!request.signal.aborted) setState({ ...loginState, email: normalizeEmail(input.email), error:
        failure instanceof AuthError ? failure.message
          : contentError(failure, 'Não foi possível entrar. Confira a conexão e tente novamente.') });
    } finally { if (pending.current === request) pending.current = null; }
  }

  async function signUp(input: PasswordRegistrationInput) {
    if (!onlineConfig || pending.current) return;
    const registrationState = { ...loginState, kind: 'register' } as const;
    const error = validatePasswordRegistration(input);
    if (error) { setState({ ...registrationState, error }); return; }
    const request = new AbortController();
    pending.current = request;
    setState({ ...registrationState, submitting: true });
    try {
      const result = await signUpOnline(onlineConfig, input, request.signal);
      const success = result === 'ready' ? 'Conta pronta. Entre com seu e-mail e senha.'
        : 'Confira sua caixa de entrada e o spam. Confirme seu e-mail e volte para entrar.';
      if (!request.signal.aborted) setState({ ...loginState, email: normalizeEmail(input.email), success });
    } catch (failure) {
      if (!request.signal.aborted) setState({ ...registrationState, error: failure instanceof AuthError ? failure.message
        : 'Não foi possível concluir o cadastro. Confira a conexão e tente novamente.' });
    } finally { if (pending.current === request) pending.current = null; }
  }

  return { state, notice, getSession, close, showAuthScreen, signIn, signUp };
}
