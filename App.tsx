import React, { useMemo } from 'react';
import type { SQLiteDatabase } from 'expo-sqlite';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/application/contexts/AuthContext';
import type { AuthUser } from './src/domain/auth/authTypes';
import { useLocalSync } from './src/application/hooks/useLocalSync';
import { onlineConfig } from './src/application/hooks/useOnlineLibrary';
import { createLocalAdminStore } from './src/data/repositories/localAdminStore';
import { createPlanningStore } from './src/data/repositories/planningRepository';
import { createLocalContentStore } from './src/data/repositories/localContentStore';
import { AuthGate } from './src/presentation/components/AuthGate';
import { DatabaseGate } from './src/presentation/components/DatabaseGate';
import { FeedbackProvider } from './src/presentation/components/FeedbackProvider';
import { OnlineLibraryFlow } from './src/presentation/components/OnlineLibraryFlow';
import { Workspace } from './src/presentation/Workspace';

function LocalWorkspace({ db }: { db: SQLiteDatabase }) {
  const { user } = useAuth();
  return user ? <LocalLibrary db={db} user={user} /> : null;
}

function LocalLibrary({ db, user }: { db: SQLiteDatabase; user: AuthUser }) {
  const sync = useLocalSync(db, user);
  const store = useMemo(() => createLocalContentStore(db, user), [db, user]);
  const adminStore = useMemo(() => createLocalAdminStore(db, user), [db, user]);
  const planningStore = useMemo(() => createPlanningStore(db, user), [db, user]);
  return <Workspace planningStore={planningStore} user={user} store={store} adminStore={adminStore} sync={sync} />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      {onlineConfig ? (
        <DatabaseGate unified>{(db) => <OnlineLibraryFlow db={db} />}</DatabaseGate>
      ) : <DatabaseGate>{(db) => (
        <AuthProvider db={db}>
          <AuthGate>
            <FeedbackProvider><LocalWorkspace db={db} /></FeedbackProvider>
          </AuthGate>
        </AuthProvider>
      )}</DatabaseGate>}
    </SafeAreaProvider>
  );
}
