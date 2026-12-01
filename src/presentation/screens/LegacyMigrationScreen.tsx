import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { AuthError, type AuthUser } from '../../domain/auth/authTypes';
import { theme } from '../../theme';
import { initializeDatabase } from '../../infrastructure/database/database';
import { AppButton, AppField } from '../components/FormControls';
import { useFeedback } from '../../application/contexts/FeedbackContext';
import { migrateLegacyProject, openLegacyLibrary } from '../../application/sync/migrateLegacyLibrary';
import { contentError } from '../../domain/validation/contentValidation';

export function LegacyMigrationScreen({ target, owner, onlineProjectIds, onImported }: {
  target: SQLiteDatabase; owner: AuthUser; onlineProjectIds: () => Promise<Set<string>>; onImported: () => void;
}) {
  const [email, setEmail] = useState(owner.email);
  const [password, setPassword] = useState('');
  const [source, setSource] = useState<Awaited<ReturnType<typeof openLegacyLibrary>>>();
  const [completed, setCompleted] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const db = useRef<SQLiteDatabase | null>(null);
  const live = useRef(true);
  const { confirm, notify } = useFeedback();

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; void db.current?.closeAsync().catch(() => {}); };
  }, []);

  async function unlock() {
    if (busy) return;
    setBusy(true);
    setError('');
    const credentials = { email, password };
    setPassword('');
    try {
      if (!db.current) {
        const database = await openDatabaseAsync('lorebook.db');
        if (!live.current) { await database.closeAsync(); return; }
        db.current = database;
        await initializeDatabase(database, false);
      }
      const library = await openLegacyLibrary(db.current, credentials);
      if (live.current) setSource(library);
    } catch (failure) {
      if (live.current) setError(failure instanceof AuthError ? failure.message
        : 'Não foi possível abrir a biblioteca antiga deste dispositivo.');
    } finally { if (live.current) setBusy(false); }
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.text}>Recupere obras criadas na versão anterior deste aparelho. Confirme a senha local uma vez e escolha o que quer copiar para {owner.email}.</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!source ? (
        <>
          <AppField label="E-mail da conta local antiga" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <AppField label="Senha da conta local antiga" secureTextEntry value={password} onChangeText={setPassword} />
          <AppButton label="Abrir acervo antigo" busy={busy} onPress={() => { void unlock(); }} />
        </>
      ) : (
        <>
          <Text accessibilityRole="header" style={styles.heading}>Obras do acervo antigo</Text>
          {!source.projects.length ? <Text style={styles.text}>Nenhuma obra encontrada.</Text> : null}
          {source.projects.map((project) => (
            <View key={project.id} style={styles.item}>
              <Text style={styles.title}>{project.title}</Text>
              <AppButton label={completed.has(project.id) ? 'Conferida' : `Importar ${project.title}`}
                disabled={completed.has(project.id)} secondary onPress={() => confirm({
                  title: 'Importar esta obra?',
                  message: `O LoreBook vai copiar “${project.title}” e seus capítulos para ${owner.email} e sincronizá-los. A obra original continuará no acervo antigo.`,
                  confirmLabel: 'Importar obra',
                  errorMessage: 'Não foi possível importar a obra. Confira a conexão e tente novamente.',
                  onConfirm: async () => {
                    const old = db.current;
                    if (!old) return;
                    try {
                      const ids = await onlineProjectIds();
                      if (!live.current) return;
                      const result = await migrateLegacyProject(old, target, source.user, owner, project.id, ids);
                      if (!live.current) return;
                      setCompleted((current) => new Set([...current, project.id]));
                      onImported();
                      notify(result.copied ? 'Obra importada. A sincronização seguirá automaticamente.'
                        : result.alreadyOnline ? 'Esta obra já está na sua conta online.' : 'Esta obra já foi importada.');
                    } catch (failure) {
                      if (live.current) {
                        setError(contentError(failure, 'Não foi possível importar a obra agora.'));
                        throw failure;
                      }
                    }
                  },
                })} />
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: theme.layout.page, maxWidth: theme.layout.maxWidth, width: '100%', alignSelf: 'center', paddingBottom: 32 },
  text: { color: theme.colors.textMuted, lineHeight: 22 },
  error: { marginTop: 12, color: theme.colors.danger },
  heading: { color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 23, marginTop: 20, marginBottom: 8 },
  item: { padding: 13, borderRadius: 10, borderColor: theme.colors.border, borderWidth: 1,
    backgroundColor: theme.colors.surface, marginTop: 8 },
  title: { color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 19 },
});
