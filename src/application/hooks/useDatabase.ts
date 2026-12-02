import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { initializeDatabase } from '../../infrastructure/database/database';

export function useDatabase(unified = false) {
  const [db, setDb] = useState<SQLiteDatabase | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let settled = false;
    let database: SQLiteDatabase | undefined;
    async function prepare() {
      try {
        database = await openDatabaseAsync(unified ? 'lorebook-account.db' : 'lorebook.db');
        if (cancelled) return;
        await initializeDatabase(database, !unified);
        if (!cancelled) setDb(database);
      } catch (failure) {
        if (!cancelled) setError(databaseError(failure));
      } finally {
        settled = true;
        if (cancelled) void database?.closeAsync().catch(() => {});
      }
    }
    void prepare();
    return () => { cancelled = true; if (settled) void database?.closeAsync().catch(() => {}); };
  }, [attempt, unified]);
  function retry() {
    if (Platform.OS === 'web') {
      // Reload starts a new SQLite worker after a failed OPFS initialization.
      window.location.reload();
      return;
    }
    setError('');
    setAttempt((value) => value + 1);
  }

  return { db, error, retry };
}

function databaseError(failure: unknown): string {
  if (Platform.OS === 'web') {
    if (globalThis.isSecureContext === false) {
      return 'Abra o LoreBook pelo endereço local do Expo ou por HTTPS para acessar o armazenamento do navegador.';
    }
    const detail = failure instanceof Error ? `${failure.name} ${failure.message}` : '';
    if (/NoModificationAllowedError|createSyncAccessHandle|access handle/i.test(detail)) {
      return 'O navegador bloqueou o acesso ao armazenamento local. Feche outras abas do LoreBook e tente novamente.';
    }
  }
  return 'O armazenamento local não respondeu. Tente novamente para acessar suas obras deste dispositivo.';
}
