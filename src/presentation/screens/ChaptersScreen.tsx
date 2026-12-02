import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChapterRow } from '../components/ChapterRow';
import { FeedbackState } from '../components/FeedbackState';
import { AppButton, AppField } from '../components/FormControls';
import { theme } from '../../theme';
import type { AuthUser } from '../../domain/auth/authTypes';
import type { Chapter } from '../../domain/types/content';
import { canCreateChapter } from '../../domain/permissions/permissions';
import { filterByTitle } from '../../domain/search/titleSearch';

type Props = {
  user: AuthUser;
  online?: boolean;
  readOnly?: boolean;
  chapters: Chapter[];
  loading?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  onOpenChapter: (id: string) => void;
  onCreateChapter: () => void;
};

export function ChaptersScreen({
  user, online = false, readOnly = false, chapters, loading, errorMessage, onRetry, onOpenChapter, onCreateChapter,
}: Props) {
  const [search, setSearch] = useState('');
  const canCreate = !readOnly && canCreateChapter(user);
  const visibleChapters = filterByTitle(chapters, search);
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {loading ? <FeedbackState kind="loading" title="Carregando capítulos" message={online ? 'Consultando o manuscrito online.' : 'Consultando o manuscrito local.'} />
        : errorMessage ? (
          <FeedbackState kind="error" title="Não foi possível carregar os capítulos" message={errorMessage}
            actionLabel="Tentar novamente" onAction={onRetry} />
        ) : chapters.length === 0 ? (
          <FeedbackState kind="empty" title="Nenhum capítulo" message="Os capítulos desta obra aparecerão aqui."
            actionLabel={canCreate ? 'Criar capítulo' : undefined} onAction={canCreate ? onCreateChapter : undefined} />
        ) : (
          <>
            <View style={styles.toolbar}>
              <AppField label="Buscar capítulos por título" placeholder="Buscar capítulos por título" value={search} onChangeText={setSearch}
                autoCapitalize="none" autoCorrect={false} returnKeyType="search" hideLabel containerStyle={styles.search} />
              {canCreate ? <AppButton label="＋ Novo capítulo" onPress={onCreateChapter} style={styles.add} /> : null}
            </View>
            <Text style={styles.count}>
              {visibleChapters.length === chapters.length
                ? `${chapters.length} ${chapters.length === 1 ? 'capítulo' : 'capítulos'}`
                : `${visibleChapters.length} de ${chapters.length} capítulos`}
            </Text>
            {visibleChapters.length === 0 ? (
              <FeedbackState kind="empty" compact title="Nenhum capítulo encontrado" message="Tente outro título ou limpe a busca."
                actionLabel="Limpar busca" onAction={() => setSearch('')} />
            ) : (
              <View style={styles.list}>
                {visibleChapters.map((chapter, index) => (
                  <View key={chapter.id} style={index > 0 && styles.divider}><ChapterRow chapter={chapter} onOpen={onOpenChapter} /></View>
                ))}
              </View>
            )}
          </>
        )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 30, width: '100%', maxWidth: theme.layout.maxWidth, alignSelf: 'center' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  search: { flexGrow: 1, flexBasis: 153, minWidth: 0, marginTop: 0 },
  add: { marginTop: 0, paddingHorizontal: 10 },
  count: { fontSize: 13, lineHeight: 17, color: theme.colors.textMuted, marginTop: 13, marginBottom: 7 },
  list: { borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border, overflow: 'hidden' },
  divider: { borderTopWidth: 1, borderColor: theme.colors.border },
});
