import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppButton } from './FormControls';
import { FeedbackState } from './FeedbackState';
import { theme } from '../../theme';

type Props = {
  loadingTitle: string;
  loadingMessage: string;
  errorTitle: string;
  error: string;
  onRetry: () => void;
  onOnlineLogin?: () => void;
};

export function LocalStartupState({ loadingTitle, loadingMessage, errorTitle, error, onRetry, onOnlineLogin }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <FeedbackState kind={error ? 'error' : 'loading'}
        title={error ? errorTitle : loadingTitle}
        message={error || loadingMessage}
        actionLabel={error ? 'Tentar novamente' : undefined}
        onAction={error ? onRetry : undefined} />
      {onOnlineLogin ? (
        <View style={styles.online}>
          <AppButton label="Entrar com conta online" onPress={onOnlineLogin} secondary />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', padding: theme.spacing.lg },
  online: { width: '100%', maxWidth: 320, alignSelf: 'center' },
});
