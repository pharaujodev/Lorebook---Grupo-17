import React, { useEffect, useMemo } from 'react';
import { BackHandler, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { SQLiteDatabase } from 'expo-sqlite';
import { onlineConfig, useOnlineLibrary } from '../../application/hooks/useOnlineLibrary';
import { useAccountSync } from '../../application/hooks/useAccountSync';
import type { AuthUser } from '../../domain/auth/authTypes';
import { createPlanningStore } from '../../data/repositories/planningRepository';
import { createLocalContentStore } from '../../data/repositories/localContentStore';
import { createOnlineAdminStore, listOnlineProjects, type OnlineApiConfig } from '../../infrastructure/api/onlineApi';
import { createWorkChatApi } from '../../infrastructure/api/workChatApi';
import type { AdminStore } from '../../domain/types/admin';
import { LoginScreen } from '../screens/LoginScreen';
import { RegisterScreen } from '../screens/RegisterScreen';
import { LegacyMigrationScreen } from '../screens/LegacyMigrationScreen';
import { Workspace } from '../Workspace';
import { FeedbackProvider } from './FeedbackProvider';
import { CreditFlowHost } from './CreditFlowHost';
import { FeedbackState } from './FeedbackState';
import { theme } from '../../theme';

type Account = ReturnType<typeof useOnlineLibrary>;

function AccountWorkspace({ db, user, config, account }: { db: SQLiteDatabase; user: AuthUser; config: OnlineApiConfig; account: Account }) {
  const { getSession, close, notice } = account;
  const store = useMemo(() => createLocalContentStore(db, user, true), [db, user.id, user.role]);
  const planningStore = useMemo(() => createPlanningStore(db, user), [db, user.id, user.role]);
  const sync = useAccountSync(db, user, config, getSession);
  const chatApi = useMemo(() => createWorkChatApi(config, getSession), [config, getSession]);
  const adminStore = useMemo<AdminStore>(() => {
    const admin = async () => createOnlineAdminStore(config, await getSession());
    return {
      listUsers: async () => (await admin()).listUsers(),
      getUserDetail: async (id) => (await admin()).getUserDetail(id),
      updateUserStatus: async (id, status) => (await admin()).updateUserStatus(id, status),
      getDiagnostics: async () => (await admin()).getDiagnostics(),
    };
  }, [config, getSession]);

  async function onlineProjectIds() {
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), 8000);
    try {
      const projects = await listOnlineProjects(config, await getSession(), request.signal);
      return new Set(projects.map(({ id }) => id));
    } finally { clearTimeout(timer); }
  }

  return (
    <FeedbackProvider>
      <CreditFlowHost api={chatApi}>
        <Workspace chatApi={chatApi} planningStore={planningStore} user={user} store={store} adminStore={adminStore} sync={sync}
          onSignOut={() => close('', true)} accountNotice={notice}
          renderMigration={(onImported) => <LegacyMigrationScreen target={db} owner={user}
            onlineProjectIds={onlineProjectIds} onImported={onImported} />} />
      </CreditFlowHost>
    </FeedbackProvider>
  );
}

export function OnlineLibraryFlow({ db }: { db: SQLiteDatabase }) {
  const account = useOnlineLibrary(db);
  const { state, showAuthScreen, signIn, signUp } = account;
  const registering = state.kind === 'register';

  useEffect(() => {
    if (Platform.OS !== 'android' || !registering) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { showAuthScreen('login'); return true; });
    return () => back.remove();
  }, [registering, showAuthScreen]);

  if (state.kind === 'library' && onlineConfig) {
    return <AccountWorkspace key={state.user.id} db={db} user={state.user} config={onlineConfig} account={account} />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <StatusBar style="dark" />
      {state.kind === 'restoring' || state.kind === 'library' ? (
        <FeedbackState kind="loading" title="Preparando sua conta" message="Verificando a biblioteca deste dispositivo." />
      ) : state.kind === 'register' ? (
        <RegisterScreen mode="online" error={state.error} submitting={state.submitting}
          onRegister={signUp} onLogin={() => showAuthScreen('login')} />
      ) : (
        <LoginScreen key={state.email} mode="online" initialEmail={state.email} error={state.error} success={state.success}
          submitting={state.submitting} onLogin={signIn} onRegister={() => showAuthScreen('register')} />
      )}
    </SafeAreaView>
  );
}
