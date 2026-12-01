import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { USER_STATUSES, type AuthUser } from '../../domain/auth/authTypes';
import { isUserRole } from '../../domain/validation/authValidation';

const key = 'lorebook.account.session.v1';
export type DeviceSession = { scope: string; user: AuthUser; refreshToken: string };

export async function readDeviceSession(scope: string): Promise<DeviceSession | null> {
  const raw = Platform.OS === 'web' ? window.localStorage.getItem(key) : await SecureStore.getItemAsync(key);
  if (!raw) return null;
  let stored: Partial<DeviceSession>;
  try { stored = JSON.parse(raw) as Partial<DeviceSession>; } catch { return null; }
  if (!stored || stored.scope !== scope || !stored.refreshToken || typeof stored.refreshToken !== 'string') return null;
  const user = stored.user;
  if (!user || typeof user.id !== 'string' || typeof user.email !== 'string' || typeof user.name !== 'string'
    || !isUserRole(user.role) || user.status !== USER_STATUSES.ACTIVE) return null;
  return { scope, user, refreshToken: stored.refreshToken };
}

export async function saveDeviceSession(value: DeviceSession | null) {
  if (Platform.OS === 'web') {
    if (value) window.localStorage.setItem(key, JSON.stringify(value));
    else window.localStorage.removeItem(key);
  } else if (value) {
    await SecureStore.setItemAsync(key, JSON.stringify(value), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  } else {
    await SecureStore.deleteItemAsync(key);
  }
}

export async function withSessionLock<T>(action: () => Promise<T>): Promise<T> {
  return Platform.OS === 'web' && typeof navigator.locks?.request === 'function'
    ? navigator.locks.request(key, action) : action();
}

export function watchDeviceSession(changed: () => void) {
  if (Platform.OS !== 'web') return () => {};
  const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) changed(); };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
