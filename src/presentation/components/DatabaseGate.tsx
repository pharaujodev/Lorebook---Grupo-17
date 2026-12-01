import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import type { SQLiteDatabase } from 'expo-sqlite';
import { LocalStartupState } from './LocalStartupState';
import { theme } from '../../theme';
import { useDatabase } from '../../application/hooks/useDatabase';

type Props = { children: (db: SQLiteDatabase) => React.ReactNode; onOnlineLogin?: () => void; unified?: boolean };

export function DatabaseGate({ children, onOnlineLogin, unified }: Props) {
  const { db, error, retry } = useDatabase(unified);
  if (db) return children(db);
  return <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
    <StatusBar style="dark" />
    <LocalStartupState loadingTitle="Preparando sua biblioteca local"
      loadingMessage="Abrindo o armazenamento deste dispositivo."
      errorTitle="Não conseguimos abrir sua biblioteca local" error={error}
      onRetry={retry} onOnlineLogin={onOnlineLogin} />
  </SafeAreaView>;
}
