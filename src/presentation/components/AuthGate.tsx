import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LocalStartupState } from './LocalStartupState';
import { theme } from '../../theme';
import { useAuth } from '../../application/contexts/AuthContext';
import { AuthFlow } from './AuthFlow';

export function AuthGate({ children, onOnlineLogin }: { children: React.ReactNode; onOnlineLogin?: () => void }) {
  const { user, isRestoringSession, restorationError, retryRestoration } = useAuth();
  if (!isRestoringSession && !restorationError && user) return <React.Fragment key={user.id}>{children}</React.Fragment>;
  return <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
    <StatusBar style="dark" />
    {isRestoringSession || restorationError ? (
      <LocalStartupState loadingTitle="Carregando sua sessão local"
        loadingMessage="Verificando sua conta neste dispositivo."
        errorTitle="Não conseguimos abrir sua sessão local" error={isRestoringSession ? '' : restorationError}
        onRetry={retryRestoration} onOnlineLogin={onOnlineLogin} />
    ) : <AuthFlow onOnlineLogin={onOnlineLogin} />}
  </SafeAreaView>;
}
