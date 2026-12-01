import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { CreditBalanceCard } from '../components/CreditBalanceCard';
import { FeedbackState } from '../components/FeedbackState';
import { AppButton, AppField } from '../components/FormControls';
import { ScreenHeader } from '../components/ScreenHeader';
import { theme } from '../../theme';
import type { Project } from '../../domain/types/content';
import type { AuthUser } from '../../domain/auth/authTypes';
import { canWriteContent } from '../../domain/permissions/permissions';
import { filterByTitle } from '../../domain/search/titleSearch';

type Props = {
  user: AuthUser;
  online?: boolean;
  unified?: boolean;
  projects: Project[];
  loading: boolean;
  opening: boolean;
  errorMessage?: string;
  recentProject?: Project;
  onResume: () => void;
  onRetry: () => void;
  onOpenProject: (id: string) => void;
  onSettings: () => void;
  onCreateProject: () => void;
};

function ProjectCard({ project, wide, muted, onPress }: {
  project: Project;
  wide: boolean;
  muted: boolean;
  onPress: () => void;
}) {
  const chapters = `${project.chapters} ${project.chapters === 1 ? 'capítulo' : 'capítulos'}`;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir obra ${project.title}, ${chapters}`}
      accessibilityHint={`${project.progress}% dos capítulos concluídos`}
      onPress={onPress} style={({ pressed }) => [styles.card, wide && styles.wideCard, pressed && styles.cardPressed]}>
      <View accessible={false} style={[styles.book, muted && styles.bookMuted, wide && styles.bookWide]}>
        <View style={styles.bookBinding} />
        <View style={styles.bookLine} />
        <View style={[styles.bookLine, styles.bookShortLine]} />
      </View>
      <View style={styles.cardBody}>
        <Text numberOfLines={2} style={styles.cardTitle}>{project.title}</Text>
        <Text numberOfLines={1} style={styles.meta}>{[project.genre, chapters].filter(Boolean).join(' · ')}</Text>
        <View style={styles.progressRow}>
          <View style={styles.track} accessible={false}><View style={[styles.fill, { width: `${project.progress}%` }]} /></View>
          <Text style={styles.progressLabel}>{project.progress}%</Text>
        </View>
      </View>
      {!wide ? <Text accessible={false} style={styles.arrow}>›</Text> : null}
    </Pressable>
  );
}

export function ProjectsScreen({
  user, online = false, unified = false, projects, loading, opening, errorMessage, recentProject, onResume, onRetry, onOpenProject, onSettings, onCreateProject,
}: Props) {
  const [search, setSearch] = useState('');
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const threeColumns = width >= 1160;
  const visible = filterByTitle(projects, search);
  const canCreate = canWriteContent(user);
  const count = visible.length < projects.length
    ? `${visible.length} de ${projects.length} obras`
    : `${projects.length} ${projects.length === 1 ? 'obra' : 'obras'}`;

  return (
    <>
      <ScreenHeader title="LoreBook" subtitle={unified ? 'Biblioteca pessoal' : online ? 'Biblioteca online' : 'Biblioteca neste dispositivo'}
        rightLabel="Conta" rightAccessibilityLabel="Abrir conta e configurações" onRightPress={onSettings} />
      <ScrollView contentContainerStyle={[styles.content, wide && styles.contentWide]} keyboardShouldPersistTaps="handled">
        {!errorMessage && recentProject ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Continuar escrevendo"
            accessibilityHint={`Abre o último capítulo de ${recentProject.title} neste dispositivo`}
            accessibilityState={{ disabled: opening }} disabled={opening} onPress={onResume}
            style={({ pressed }) => [styles.resume, wide && styles.resumeWide, pressed && styles.resumePressed]}>
            <View style={styles.resumeDetails}>
              <Text style={styles.resumeLabel}>Último capítulo aberto</Text>
              <Text style={styles.resumeTitle} numberOfLines={2}>{recentProject.title}</Text>
            </View>
            <View style={styles.resumeAction}>
              <Text style={styles.resumeActionText}>{opening ? 'Abrindo…' : 'Continuar escrevendo'}</Text>
              <Text accessible={false} style={styles.resumeArrow}>›</Text>
            </View>
          </Pressable>
        ) : null}

        <CreditBalanceCard />

        <View style={styles.section}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.headingTitle}>{online && !unified ? 'Minhas obras online' : 'Minhas obras'}</Text>
            {!loading && !errorMessage ? <Text style={styles.meta}>{count}</Text> : null}
          </View>
          {canCreate ? <AppButton label="＋ Nova obra" onPress={onCreateProject} style={styles.newProject} /> : null}
        </View>

        {loading ? <FeedbackState kind="loading" title="Abrindo sua biblioteca" message="Consultando as obras da conta." />
          : errorMessage ? <FeedbackState kind="error" title="Não foi possível carregar" message={errorMessage} actionLabel="Tentar novamente" onAction={onRetry} />
          : projects.length === 0 ? <FeedbackState kind="empty" title="Nenhuma obra na biblioteca" message="Crie sua primeira obra para começar a escrever." />
          : (
            <>
              <AppField label="Buscar obras por título" placeholder="Buscar obras por título" value={search} onChangeText={setSearch}
                autoCapitalize="none" autoCorrect={false} returnKeyType="search" hideLabel containerStyle={styles.search} />
              {visible.length === 0 ? (
                <FeedbackState kind="empty" compact title="Nenhuma obra encontrada" message="Tente outro título ou limpe a busca."
                  actionLabel="Limpar busca" onAction={() => setSearch('')} />
              ) : (
                <View style={[styles.grid, wide && styles.gridWide]}>
                  {visible.map((project) => (
                    <View key={project.id} style={[wide && (threeColumns ? styles.third : styles.half)]}>
                      <ProjectCard project={project} wide={wide} muted={project.id.charCodeAt(0) % 2 === 0}
                        onPress={() => onOpenProject(project.id)} />
                    </View>
                  ))}
                </View>
              )}
            </>
          )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32, width: '100%', maxWidth: theme.layout.workspaceWidth, alignSelf: 'center' },
  contentWide: { paddingHorizontal: 24, paddingTop: 28 },
  resume: {
    borderRadius: 14, backgroundColor: theme.colors.navigation, borderLeftWidth: 3, borderLeftColor: theme.colors.copper,
    padding: 15, marginBottom: 22, gap: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
  },
  resumeWide: { paddingVertical: 21, paddingHorizontal: 24, marginBottom: 27 },
  resumePressed: { backgroundColor: theme.colors.navigationBorder },
  resumeDetails: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
  resumeLabel: { fontSize: 12, color: theme.colors.copper, fontWeight: '600' },
  resumeTitle: { fontSize: 23, lineHeight: 28, color: theme.colors.onNavigation, fontFamily: theme.font.editorial, marginTop: 3 },
  resumeAction: {
    minHeight: theme.layout.buttonHeight, borderRadius: 8, paddingHorizontal: 11, flexDirection: 'row',
    gap: 7, alignItems: 'center', backgroundColor: theme.colors.copper, justifyContent: 'center',
  },
  resumeActionText: { fontSize: 13, fontWeight: '700', color: theme.colors.navigation },
  resumeArrow: { fontSize: 22, color: theme.colors.navigation },

  section: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 9, justifyContent: 'space-between' },
  heading: { flex: 1, minWidth: 138 },
  headingTitle: { fontFamily: theme.font.editorial, fontSize: 28, lineHeight: 33, color: theme.colors.text },
  newProject: { marginTop: 0, flexShrink: 0, paddingHorizontal: 13 },
  search: { marginTop: 13, marginBottom: 12, maxWidth: 460 },
  meta: { color: theme.colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 3 },

  grid: { gap: 9 },
  gridWide: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  third: { width: '32%' },
  half: { width: '48.5%' },
  card: {
    minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11,
    borderRadius: 11, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface,
  },
  wideCard: { minHeight: 124, padding: 16, gap: 15 },
  cardPressed: { backgroundColor: theme.colors.primarySoft },
  book: {
    width: 39, height: 55, borderRadius: 4, backgroundColor: theme.colors.primary, paddingLeft: 10,
    paddingTop: 17, justifyContent: 'flex-start', gap: 5, overflow: 'hidden',
  },
  bookMuted: { backgroundColor: '#5C4238' },
  bookWide: { width: 53, height: 75, paddingTop: 21, paddingLeft: 13 },
  bookBinding: { position: 'absolute', top: 0, bottom: 0, left: 4, width: 1, backgroundColor: theme.colors.gold },
  bookLine: { width: '66%', height: 1, backgroundColor: theme.colors.copper },
  bookShortLine: { width: '44%' },
  cardBody: { flex: 1, minWidth: 0 },
  cardTitle: { color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 20, lineHeight: 24 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 7 },
  track: { flex: 1, height: 3, borderRadius: 3, backgroundColor: theme.colors.surfaceMuted, overflow: 'hidden' },
  fill: { backgroundColor: theme.colors.primary, height: '100%' },
  progressLabel: { fontSize: 12, color: theme.colors.textMuted, fontVariant: ['tabular-nums'] },
  arrow: { fontSize: 24, color: theme.colors.accent },
});
