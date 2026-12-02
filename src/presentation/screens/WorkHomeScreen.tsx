import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { AppButton } from '../components/FormControls';
import { ChapterRow } from '../components/ChapterRow';
import { FeatureCard } from '../components/FeatureCard';
import { FeedbackState } from '../components/FeedbackState';
import { theme } from '../../theme';
import type { Chapter, Project, ScreenName } from '../../domain/types/content';
import type { AuthUser } from '../../domain/auth/authTypes';
import { canCreateChapter } from '../../domain/permissions/permissions';
import { useTextExport } from '../../application/hooks/useTextExport';

type Props = {
  user: AuthUser;
  readOnly?: boolean;
  onChat?: () => void;
  project: Project;
  chapters: Chapter[];
  recentChapterId?: string;
  syncStatus?: string;
  loading: boolean;
  errorMessage: string;
  onRetry: () => void;
  navigate: (screen: ScreenName) => void;
  onOpenChapter: (id: string) => void;
  onCreateChapter: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function WorkHomeScreen({
  user, readOnly = false, project, chapters, recentChapterId, syncStatus, loading, errorMessage,
  onRetry, navigate, onOpenChapter, onCreateChapter, onEdit, onDelete, onChat,
}: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 940;
  const [optionsOpen, setOptionsOpen] = useState(false);
  const exporter = useTextExport();
  const canManage = !readOnly && canCreateChapter(user);
  const target = chapters.find((chapter) => chapter.id === recentChapterId)
    ?? chapters.find((chapter) => chapter.status !== 'Concluído')
    ?? chapters[chapters.length - 1];
  const words = chapters.reduce((sum, item) => sum + item.words, 0);
  const ready = !loading && !errorMessage;
  const preview = chapters.slice(0, 3);

  return (
    <ScrollView contentContainerStyle={[styles.content, wide && styles.contentWide]}>
      <View style={styles.heading}>
        <View style={styles.titleBox}>
          <Text accessibilityRole="header" style={[styles.title, wide && styles.titleWide]}>{project.title}</Text>
          {project.genre ? <Text style={styles.genre}>{project.genre}</Text> : null}
          {syncStatus ? <Text accessibilityLiveRegion="polite" style={styles.syncStatus}>{syncStatus}</Text> : null}
        </View>
        {canManage ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Opções da obra" accessibilityState={{ expanded: optionsOpen }}
            onPress={() => setOptionsOpen((open) => !open)}
            style={({ pressed }) => [styles.options, (pressed || optionsOpen) && styles.optionsActive]}>
            <Text style={styles.optionsText}>Opções</Text>
          </Pressable>
        ) : null}
      </View>
      {canManage && optionsOpen ? (
        <View style={styles.optionsPanel}>
          <AppButton label="Exportar obra (.txt)" secondary style={styles.inlineButton} busy={exporter.exporting}
            onPress={() => { setOptionsOpen(false); void exporter.shareWork(project.title, chapters); }} />
          <AppButton label="Editar título e gênero" secondary style={styles.inlineButton} onPress={() => { setOptionsOpen(false); onEdit(); }} />
          <Pressable accessibilityRole="button" onPress={() => { setOptionsOpen(false); onDelete(); }} style={styles.delete}>
            <Text style={styles.deleteText}>Excluir obra</Text>
          </Pressable>
        </View>
      ) : null}

      {!ready ? (
        <FeedbackState kind={loading ? 'loading' : 'error'}
          title={loading ? 'Carregando capítulos' : 'Não foi possível carregar os capítulos'}
          message={loading ? 'Consultando o manuscrito.' : errorMessage}
          actionLabel={loading ? undefined : 'Tentar novamente'} onAction={loading ? undefined : onRetry} />
      ) : (
        <View style={[styles.dashboard, wide && styles.dashboardWide]}>
          <View style={[styles.writingCard, wide && styles.panelWide]}>
            <View style={styles.metrics}>
              <View style={styles.metric}><Text style={styles.metricValue}>{chapters.length}</Text><Text style={styles.metricLabel}>{chapters.length === 1 ? 'capítulo' : 'capítulos'}</Text></View>
              <View style={styles.metric}><Text style={styles.metricValue}>{words.toLocaleString('pt-BR')}</Text><Text style={styles.metricLabel}>{words === 1 ? 'palavra' : 'palavras'}</Text></View>
              <View style={styles.metric}><Text style={styles.metricValue}>{project.progress}%</Text><Text style={styles.metricLabel}>concluído</Text></View>
            </View>
            {target ? (
              <View style={styles.writingAction}>
                <View style={styles.target}>
                  <Text style={styles.targetNumber}>Capítulo {target.number}</Text>
                  <Text numberOfLines={2} style={styles.targetTitle}>{target.title}</Text>
                </View>
                <AppButton label={canManage ? 'Continuar escrevendo' : 'Abrir capítulo'} style={styles.inlineButton} onPress={() => onOpenChapter(target.id)} />
              </View>
            ) : canManage ? (
              <AppButton label="Criar primeiro capítulo" style={styles.firstChapter} onPress={onCreateChapter} />
            ) : (
              <Text style={styles.empty}>Esta obra ainda não tem capítulos.</Text>
            )}
          </View>

          {preview.length ? (
            <View style={[styles.chapterPanel, wide && styles.panelWide]}>
              <View style={styles.chapterHeader}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>Capítulos</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Ver todos os capítulos"
                  onPress={() => navigate('chapters')} style={({ pressed }) => [styles.chapterLink, pressed && styles.optionsActive]}>
                  <Text style={styles.optionsText}>Ver todos</Text>
                </Pressable>
              </View>
              {preview.map((chapter) => (
                <View key={chapter.id} style={styles.chapterDivider}><ChapterRow chapter={chapter} onOpen={onOpenChapter} /></View>
              ))}
            </View>
          ) : null}
        </View>
      )}

      {onChat ? <FeatureCard icon="✦" title="Chat da obra" description="Converse com a Lore sobre cenas, personagens e trechos." onPress={onChat} /> : null}

      <View style={styles.planning}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Planejamento</Text>
        <FeatureCard icon="♙" title="Fichas de personagens" description="Perfis, motivações e conflitos." onPress={() => navigate('characters')} />
        <FeatureCard icon="◇" title="Bíblia da obra" description="Lugares, eventos e regras do universo." onPress={() => navigate('bible')} />
        <FeatureCard icon="✎" title="Anotações" description="Ideias e cenas que ainda estão tomando forma." onPress={() => navigate('notes')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32, maxWidth: theme.layout.workspaceWidth, width: '100%', alignSelf: 'center', gap: 17 },
  contentWide: { paddingHorizontal: 24, paddingTop: 30, gap: 20 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, justifyContent: 'space-between' },
  titleBox: { flex: 1, minWidth: 0, paddingTop: 3 },
  title: { fontFamily: theme.font.editorial, color: theme.colors.text, fontSize: 31, lineHeight: 37 },
  titleWide: { fontSize: 42, lineHeight: 49 },
  genre: { color: theme.colors.textMuted, fontSize: 14, lineHeight: 19, marginTop: 3 },
  syncStatus: { marginTop: 6, fontSize: 13, lineHeight: 18, color: theme.colors.accent, fontWeight: '700' },
  options: { minHeight: 48, justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 9, paddingHorizontal: 12 },
  optionsActive: { backgroundColor: theme.colors.primarySoft },
  optionsText: { color: theme.colors.primary, fontWeight: '700', fontSize: 13 },
  optionsPanel: {
    alignSelf: 'flex-end', maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 7,
    borderWidth: 1, borderColor: theme.colors.border, borderRadius: 9, backgroundColor: theme.colors.surface,
  },
  inlineButton: { marginTop: 0 },
  delete: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 10 },
  deleteText: { color: theme.colors.danger, fontSize: 13, fontWeight: '700' },

  dashboard: { gap: 13, alignItems: 'stretch' },
  dashboardWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  panelWide: { flex: 1 },
  writingCard: { minWidth: 0, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 13, backgroundColor: theme.colors.surface },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 13, backgroundColor: theme.colors.navigation, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  metric: { flexGrow: 1, flexBasis: 64, minWidth: 0 },
  metricValue: { color: theme.colors.copper, fontFamily: theme.font.editorial, fontSize: 26, lineHeight: 32 },
  metricLabel: { color: theme.colors.onNavigationMuted, fontSize: 12, lineHeight: 17 },
  writingAction: { padding: 12, gap: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  target: { flexGrow: 1, flexBasis: 120, minWidth: 0 },
  targetNumber: { color: theme.colors.accent, fontSize: 12, lineHeight: 16 },
  targetTitle: { color: theme.colors.text, fontSize: 21, lineHeight: 26, fontFamily: theme.font.editorial },
  firstChapter: { margin: 12 },
  empty: { color: theme.colors.textMuted, fontSize: 14, padding: 13 },

  chapterPanel: { minWidth: 0, borderRadius: 13, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, overflow: 'hidden' },
  chapterHeader: { minHeight: 55, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 11, gap: 8 },
  sectionTitle: { fontSize: 22, lineHeight: 28, fontFamily: theme.font.editorial, color: theme.colors.text },
  chapterLink: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 8 },
  chapterDivider: { borderTopWidth: 1, borderColor: theme.colors.border },
  planning: { gap: 5, width: '100%', maxWidth: 600 },
});
