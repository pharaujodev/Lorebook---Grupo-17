import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomNav } from './components/BottomNav';
import { KeyboardAvoider } from './components/KeyboardAvoider';
import { FeedbackState } from './components/FeedbackState';
import { ScreenHeader } from './components/ScreenHeader';
import { UnsavedChangesModal } from './components/UnsavedChangesModal';
import { useProjects } from '../application/hooks/useProjects';
import { useChapters } from '../application/hooks/useChapters';
import { useRecentWriting } from '../application/hooks/useRecentWriting';
import type { AccountSync } from '../application/hooks/useAccountSync';
import type { LocalSync } from '../application/hooks/useLocalSync';
import type { AiApi } from '../domain/ai/workChat';
import type { CreditPackageAdminApi } from '../domain/credits/creditStore';
import { WorkChatScreen } from './screens/WorkChatScreen';
import type { PlanningStore } from '../domain/planning/planning';
import { PlanningScreen } from './screens/PlanningScreen';
import { SyncScreen } from './screens/SyncScreen';
import { useFeedback } from '../application/contexts/FeedbackContext';
import { ProjectFormScreen } from './screens/ProjectFormScreen';
import { useProjectAccess } from '../application/hooks/useProjectAccess';
import { AdminUserDetailScreen } from './screens/AdminUserDetailScreen';
import { useAuthorization } from '../application/hooks/useAuthorization';
import { ChaptersScreen } from './screens/ChaptersScreen';
import { EDITOR_WIDE_MIN_WIDTH, editorBackground, EditorScreen } from './screens/EditorScreen';
import { NewChapterScreen } from './screens/NewChapterScreen';
import { ProjectsScreen } from './screens/ProjectsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { AdminScreen } from './screens/AdminScreen';
import { WorkHomeScreen } from './screens/WorkHomeScreen';
import { theme } from '../theme';
import { ScreenName } from '../domain/types/content';

import type { AuthUser } from '../domain/auth/authTypes';
import { canAccessAdminPanel } from '../domain/permissions/permissions';
import type { AdminStore } from '../domain/types/admin';
import type { ContentStore } from '../domain/types/contentStore';
import { OnlineSettingsScreen } from './screens/OnlineSettingsScreen';
import { useKeyboardVisible } from '../application/hooks/useKeyboardVisible';

type WorkTab = 'home' | 'chapters' | 'characters' | 'bible' | 'notes';
type EditorDestination = { screen: ScreenName } | { chapterId: string };

const workScreens = new Set<ScreenName>(['workHome', 'workChat', 'editProject', 'chapters', 'newChapter', 'editor', 'characters', 'bible', 'notes']);

type WorkspaceProps = { user: AuthUser; store: ContentStore; adminStore: AdminStore; sync?: LocalSync | AccountSync; onSignOut?: () => void | Promise<void>;
  planningStore: PlanningStore; chatApi?: AiApi & CreditPackageAdminApi; accountNotice?: string; renderMigration?: (onImported: () => void) => React.ReactNode };

export function Workspace({ user, store, adminStore, sync, onSignOut, planningStore, chatApi, accountNotice, renderMigration }: WorkspaceProps) {
  const online = !!onSignOut;
  const legacySync = sync && 'connect' in sync ? sync : undefined;
  const autoSync = sync && 'setDownloadHandler' in sync ? sync : undefined;
  const syncMessage = autoSync && (autoSync.error || autoSync.conflict
    || (autoSync.phase === 'syncing' ? 'Sincronizando biblioteca…'
      : autoSync.phase === 'offline' ? 'Sem conexão. As alterações salvas ficam no aparelho.' : 'Sincronização automática ativa.'));
  const { width } = useWindowDimensions();
  const wideEditor = width >= EDITOR_WIDE_MIN_WIDTH;
  const { requireAdmin, permissionMessage } = useAuthorization(user);
  const { project: openedProject, opening, accessError, open: openProject, requireProjectWrite: requireWrite, clear: clearProject } = useProjectAccess(store, user);
  const library = useProjects(store);
  const manuscript = useChapters(store, openedProject?.id, requireWrite);
  const { positions, remember, forget } = useRecentWriting(user.id, online);
  const { confirm, notify } = useFeedback();
  const navigationRequest = useRef(0);
  const openingWork = useRef<{ id: string; request: number } | null>(null);
  const editingInput = useRef(false);
  const [formDirty, setFormDirty] = useState(false);
  const [adminUserId, setAdminUserId] = useState('');
  const [chatOrigin, setChatOrigin] = useState<'workHome' | 'editor'>('workHome');
  const [screen, setScreen] = useState<ScreenName>('projects');
  const [settingsOrigin, setSettingsOrigin] = useState<'projects' | 'workHome'>('projects');
  const selectedProjectId = openedProject?.id;
  const chatProjectId = selectedProjectId && autoSync?.remoteProjectId(selectedProjectId);
  const selectedChapterId = manuscript.selected?.id;
  const syncStatus = selectedProjectId && sync ? sync.status(selectedProjectId) : undefined;
  const [pendingDestination, setPendingDestination] = useState<EditorDestination | null>(null);
  const [editorOutlineOpen, setEditorOutlineOpen] = useState(false);
  const planningEditing = useRef(false);
  const isManuscriptBusy = useRef(manuscript.isBusy);
  isManuscriptBusy.current = manuscript.isBusy;

  const setPlanningEditing = useCallback((editing: boolean) => {
    if (editing && isManuscriptBusy.current()) return false;
    planningEditing.current = editing;
    return true;
  }, []);
  const planningScreen = screen === 'characters' || screen === 'bible' || screen === 'notes';
  const selectedProject = useMemo(
    () => library.projects.find((project) => project.id === selectedProjectId) ?? openedProject,
    [library.projects, selectedProjectId, openedProject]
  );
  const recentPosition = positions.find(({ projectId }) =>
    library.projects.some((project) => project.id === projectId && project.ownerUserId === user.id && project.chapters > 0));
  const recentProject = library.projects.find(({ id }) => id === recentPosition?.projectId);
  const recentChapterId = positions.find(({ projectId }) => projectId === selectedProjectId)?.chapterId;

  useEffect(() => {
    if (screen === 'editor' && selectedProjectId && selectedChapterId) remember(selectedProjectId, selectedChapterId);
  }, [remember, screen, selectedProjectId, selectedChapterId]);

  const setActiveSyncProject = legacySync?.setActiveProject;
  const setDownloadHandler = autoSync?.setDownloadHandler;
  const runSync = sync?.syncNow;
  const refreshLibrary = library.refresh;
  const syncChanges = sync?.changes ?? 0;
  useEffect(() => { if (syncChanges) void refreshLibrary(); }, [syncChanges, refreshLibrary]);
  useEffect(() => {
    const returningToWork = settingsOrigin === 'workHome'
      && (screen === 'settings' || screen === 'migration' || screen === 'sync' || screen === 'admin' || screen === 'adminUserDetail');
    setActiveSyncProject?.(workScreens.has(screen) || returningToWork ? selectedProjectId : undefined);
    if (screen === 'projects' && runSync) void runSync().catch(() => {});
  }, [screen, selectedProjectId, setActiveSyncProject, settingsOrigin, runSync]);

  useLayoutEffect(() => { editingInput.current = false; }, [screen, selectedChapterId]);

  useLayoutEffect(() => {
    if (!setDownloadHandler) return;
    setDownloadHandler(async (id, deleted, apply) => {
      if (openingWork.current?.id === id) return false;
      const open = id === selectedProjectId && screen !== 'projects' && screen !== 'newProject';
      if (!open) return apply();
      if (screen === 'editProject' || screen === 'newChapter' || planningEditing.current || formDirty || library.isBusy()
        || (screen === 'editor' && editingInput.current)) return false;

      const changed = await manuscript.receive(id, deleted, apply);
      if (changed && deleted) {
        manuscript.reset();
        clearProject();
        forget(id);
        setEditorOutlineOpen(false);
        setScreen('projects');
        notify('A obra foi excluída em outro dispositivo.');
      }
      return changed;
    });
    return () => setDownloadHandler(null);
  });

  const openWork = async (projectId: string, chapterId?: string) => {
    if (manuscript.isBusy()) return;
    const request = ++navigationRequest.current;
    openingWork.current = { id: projectId, request };
    try {
      if (sync) {
        try { await sync.beforeOpen(projectId); }
        catch { legacySync?.setActiveProject(undefined); }
        if (request !== navigationRequest.current) return;
      }
      const project = await openProject(projectId);
      if (request !== navigationRequest.current) return;
      if (!project) { legacySync?.setActiveProject(undefined); return; }
      setScreen('workHome');
      const chapters = await manuscript.load(projectId);
      if (!chapterId || !chapters || request !== navigationRequest.current) return;
      if (chapters.some(({ id }) => id === chapterId)) {
        manuscript.select(chapterId);
        setScreen('editor');
      } else {
        forget(projectId, chapterId);
        notify('O último capítulo aberto não está mais disponível.');
      }
    } finally {
      if (openingWork.current?.request === request) openingWork.current = null;
    }
  };

  const navigate = (next: ScreenName) => {
    if (next === screen && planningScreen) return;
    if (manuscript.isBusy() || library.isBusy()) return;
    if ((next === 'newChapter' || next === 'editProject') && !requireWrite()) return;
    if ((next === 'admin' || next === 'adminUserDetail') && !requireAdmin()) return;
    if (next === 'workChat' && !chatApi) return;
    if (workScreens.has(next) && !selectedProject) return;
    navigationRequest.current++;
    if (formDirty && (screen === 'newProject' || screen === 'editProject' || screen === 'newChapter' || planningScreen)) {
      confirm({ title: 'Descartar alterações?', message: 'Os campos deste formulário ainda não foram salvos.', confirmLabel: 'Descartar e sair', danger: true, errorMessage: 'Não foi possível sair.', onConfirm: () => { setFormDirty(false); setScreen(next); } });
      return;
    }
    if (screen === 'editor' && manuscript.dirty) {
      setPendingDestination({ screen: next });
    } else {
      setEditorOutlineOpen(false);
      setScreen(next);
    }
  };

  const openChapter = (chapterId: string) => {
    if (manuscript.isBusy()) return;
    navigationRequest.current++;
    if (!wideEditor) setEditorOutlineOpen(false);
    if (screen === 'editor' && manuscript.selected?.id === chapterId) return;
    if (screen === 'editor' && manuscript.dirty) {
      setPendingDestination({ chapterId });
      return;
    }
    manuscript.select(chapterId);
    setScreen('editor');
  };

  const openChatSource = (chapterKey: string) => {
    const chapter = manuscript.chapters.find((entry) => (entry.syncKey ?? entry.id) === chapterKey);
    if (chapter) openChapter(chapter.id);
    else notify('Este capítulo não está disponível neste aparelho. Confira a sincronização.');
  };

  const openNewChapter = () => {
    manuscript.clearCreateError();
    setFormDirty(false);
    setEditorOutlineOpen(false);
    navigate('newChapter');
  };

  const completeEditorNavigation = (destination: EditorDestination) => {
    setPendingDestination(null);
    if ('chapterId' in destination) manuscript.select(destination.chapterId);
    else {
      setEditorOutlineOpen(false);
      setScreen(destination.screen);
    }
  };

  const goBackToWork = () => navigate('workHome');
  const openChat = (origin: 'workHome' | 'editor') => {
    setChatOrigin(origin);
    navigate('workChat');
  };
  const closeChat = () => navigate(chatOrigin === 'editor' && manuscript.selected ? 'editor' : 'workHome');

  const handleTab = (tab: WorkTab) => {
    const map: Record<WorkTab, ScreenName> = {
      home: 'workHome',
      chapters: 'chapters',
      characters: 'characters',
      bible: 'bible',
      notes: 'notes'
    };
    navigate(map[tab]);
  };

  const handleBack = () => {
    if (manuscript.isBusy() || library.isBusy()) return true;
    if (pendingDestination) { setPendingDestination(null); return true; }
    if (screen === 'editor' && !wideEditor && editorOutlineOpen) { setEditorOutlineOpen(false); return true; }
    if (screen === 'projects') return false;
    if (screen === 'newProject') navigate('projects');
    else if (screen === 'editProject') navigate('workHome');
    else if (screen === 'editor' || screen === 'newChapter') navigate('chapters');
    else if (screen === 'workChat') closeChat();
    else if (screen === 'workHome') navigate('projects');
    else if (screen === 'settings') navigate(settingsOrigin);
    else if (screen === 'sync' || screen === 'migration') navigate('settings');
    else if (screen === 'admin') navigate('settings');
    else if (screen === 'adminUserDetail') navigate('admin');
    else navigate('workHome');
    return true;
  };

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', handleBack);
    return () => subscription.remove();
  });

  const requestOnlineSignOut = () => {
    if (!onSignOut) return;
    confirm({
      title: 'Sair da conta?',
      message: 'As alterações ainda na fila vão ficar neste dispositivo. Entre novamente na mesma conta para sincronizá-las.',
      confirmLabel: 'Sair da conta',
      errorMessage: 'Não foi possível sair. Tente novamente.',
      onConfirm: onSignOut,
    });
  };

  const removeProject = () => {
    if (!selectedProject || !requireWrite()) return;
    const message = online && !autoSync ? 'A obra e seus capítulos serão excluídos da biblioteca online.'
      : syncStatus ? 'A obra e seus capítulos serão excluídos deste dispositivo e da conta vinculada quando o LoreBook sincronizar.'
      : 'Os capítulos desta obra também serão removidos deste dispositivo. Esta ação não pode ser desfeita.';
    confirm({ title: 'Excluir “' + selectedProject.title + '”?', message, confirmLabel: 'Excluir obra', danger: true, errorMessage: 'Não foi possível excluir a obra. Tente novamente.', onConfirm: async () => {
      await library.remove(selectedProject.id); manuscript.reset(); clearProject(); setScreen('projects');
      forget(selectedProject.id);
      sync?.afterLocalChange();
    } });
  };
  const removeChapter = () => {
    const chapter = manuscript.selected;
    if (!selectedProjectId || !chapter || !requireWrite()) return;
    confirm({ title: 'Excluir capítulo?', message: '“' + chapter.title + '” será removido ' + (online && !autoSync ? 'da biblioteca online' : (syncStatus ? 'deste dispositivo e da conta vinculada ao sincronizar' : 'deste dispositivo')) + ', incluindo alterações não salvas.', confirmLabel: 'Excluir capítulo', danger: true, errorMessage: 'Não foi possível excluir o capítulo. Tente novamente.', onConfirm: async () => {
      await manuscript.remove(); forget(selectedProjectId, chapter.id); setScreen('chapters');
      sync?.afterLocalChange(); await library.refresh();
    } });
  };
  const saveSelectedChapter = async () => {
    const saved = await manuscript.save();
    if (saved) { sync?.afterLocalChange(); void library.refresh(); }
    return saved;
  };

  const activeTab: WorkTab | null =
    screen === 'workHome' ? 'home' :
    screen === 'chapters' || screen === 'newChapter' || screen === 'editor' ? 'chapters' :
    screen === 'characters' ? 'characters' :
    screen === 'bible' ? 'bible' :
    screen === 'notes' ? 'notes' : null;

  const editorSaveState = manuscript.busy ? 'saving' : manuscript.saveError ? 'error' : manuscript.dirty ? 'dirty' : 'saved';
  const writing = screen === 'editor' && !!manuscript.selected;
  const keyboardVisible = useKeyboardVisible();

  useEffect(() => {
    if (Platform.OS !== 'web' || !(manuscript.dirty || formDirty)) return;
    const warnBeforeClosing = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warnBeforeClosing);
    return () => window.removeEventListener('beforeunload', warnBeforeClosing);
  }, [manuscript.dirty, formDirty]);

  return (
    <SafeAreaView style={[styles.safe, writing && styles.writing]}>
      <ExpoStatusBar style="light" />
      <KeyboardAvoider style={styles.app}>
        {opening ? <Text accessibilityLiveRegion="polite" style={styles.permission}>Abrindo obra...</Text> : null}
        {accessError ? <Text accessibilityRole="alert" style={styles.permission}>{accessError}</Text> : null}
        {permissionMessage ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.permission}>{permissionMessage}</Text> : null}
        {screen === 'projects' ? (
          <ProjectsScreen user={user} online={online} unified={!!autoSync} projects={library.projects} loading={library.loading} opening={opening}
            errorMessage={library.error} recentProject={recentProject} onRetry={library.refresh}
            onResume={() => { if (recentPosition) void openWork(recentPosition.projectId, recentPosition.chapterId); }}
            onCreateProject={() => { library.clearFormError(); setFormDirty(false); navigate('newProject'); }}
            onOpenProject={(id) => { void openWork(id); }}
            onSettings={() => { setSettingsOrigin('projects'); navigate('settings'); }} />
        ) : !workScreens.has(screen) || selectedProject ? (
          <>
            {screen === 'newProject' ? <ScreenHeader title="Nova obra" subtitle="Biblioteca pessoal" canGoBack onBack={() => navigate('projects')} /> : null}
            {screen === 'editProject' ? <ScreenHeader title="Editar obra" canGoBack onBack={goBackToWork} /> : null}
            {screen === 'workHome' ? (
              <ScreenHeader
                title="Obra"
                canGoBack
                onBack={() => navigate('projects')}
                rightLabel="Conta"
                rightAccessibilityLabel="Abrir conta e configurações"
                onRightPress={() => { setSettingsOrigin('workHome'); navigate('settings'); }}
              />
            ) : null}
            {screen === 'workChat' ? <ScreenHeader title="Chat da obra" subtitle={selectedProject?.title} canGoBack onBack={closeChat} /> : null}
            {screen === 'chapters' ? <ScreenHeader title="Capítulos" subtitle={selectedProject?.title} canGoBack onBack={goBackToWork} /> : null}
            {screen === 'newChapter' ? <ScreenHeader title="Novo capítulo" subtitle={selectedProject?.title} canGoBack onBack={() => navigate('chapters')} /> : null}
            {screen === 'editor' && !manuscript.selected ? <ScreenHeader title="Editor" subtitle={selectedProject?.title} canGoBack onBack={() => navigate('chapters')} /> : null}
            {screen === 'characters' ? <ScreenHeader title="Fichas de personagens" subtitle={selectedProject?.title} canGoBack onBack={goBackToWork} /> : null}
            {screen === 'bible' ? <ScreenHeader title="Bíblia da obra" subtitle={selectedProject?.title} canGoBack onBack={goBackToWork} /> : null}
            {screen === 'notes' ? <ScreenHeader title="Anotações" subtitle={selectedProject?.title} canGoBack onBack={goBackToWork} /> : null}
            {screen === 'migration' ? <ScreenHeader title="Importar obras antigas" canGoBack onBack={() => navigate('settings')} /> : null}
            {screen === 'sync' ? <ScreenHeader title="Sincronização" canGoBack onBack={() => navigate('settings')} /> : null}
            {screen === 'settings' ? <ScreenHeader title="Conta" canGoBack onBack={() => navigate(settingsOrigin)} /> : null}
            {screen === 'adminUserDetail' ? <ScreenHeader title="Usuário e obras" subtitle="Administração" canGoBack onBack={() => navigate('admin')} /> : null}
            {screen === 'admin' ? <ScreenHeader title="Administração" subtitle={online ? 'Contas e banco online' : 'Contas e banco local'} canGoBack onBack={() => navigate('settings')} /> : null}

            <View style={styles.content}>
              {screen === 'newProject' || (screen === 'editProject' && selectedProject) ? <ProjectFormScreen online={online} key={screen === 'newProject' ? 'new' : selectedProject!.id}
                project={screen === 'editProject' ? selectedProject! : undefined} saving={library.saving} error={library.formError} onDirtyChange={setFormDirty}
                onCancel={() => navigate(screen === 'newProject' ? 'projects' : 'workHome')}
                onSave={async (input) => {
                  if (screen === 'editProject' && !requireWrite()) return;
                  const result = await library.save(input, screen === 'editProject' ? selectedProject?.id : undefined);
                  if (result) { sync?.afterLocalChange(); setFormDirty(false); setScreen('projects'); await openWork(result.id); }
                }} /> : null}
              {screen === 'workHome' && selectedProject ? (
                <WorkHomeScreen key={selectedProject.id} user={user} project={selectedProject}
                  chapters={manuscript.chapters} recentChapterId={recentChapterId} syncStatus={syncStatus} loading={manuscript.loading}
                  errorMessage={manuscript.error} onRetry={() => manuscript.load(selectedProject.id)} navigate={navigate}
                  onChat={chatApi ? () => openChat('workHome') : undefined}
                  onOpenChapter={openChapter} onCreateChapter={openNewChapter}
                  onEdit={() => { library.clearFormError(); setFormDirty(false); navigate('editProject'); }} onDelete={removeProject} />
              ) : null}
              {screen === 'workChat' && chatApi && selectedProject ? (chatProjectId
                ? <WorkChatScreen key={chatProjectId} api={chatApi} walletApi={chatApi} projectId={chatProjectId}
                  localId={selectedProject.id} planning={planningStore} onOpenChapter={openChatSource} />
                : <FeedbackState kind="empty" title="A obra ainda está no dispositivo"
                    message="Sincronize esta obra com sua conta para abrir o chat."
                    actionLabel="Sincronizar agora" onAction={() => { void autoSync?.syncNow(); }} />) : null}
              {screen === 'chapters' && selectedProject ? (
                <ChaptersScreen
                  user={user}
                  online={online}
                  chapters={manuscript.chapters}
                  loading={manuscript.loading}
                  errorMessage={manuscript.error}
                  onRetry={() => manuscript.load(selectedProject.id)}
                  onOpenChapter={openChapter}
                  onCreateChapter={openNewChapter}
                />
              ) : null}
              {screen === 'newChapter' ? (
                <NewChapterScreen
                  user={user}
                  nextNumber={Math.max(0, ...manuscript.chapters.map((chapter) => chapter.number)) + 1}
                  onCancel={() => navigate('chapters')}
                  onDirtyChange={setFormDirty}
                  onCreate={async (title) => { if (await manuscript.create(title)) { sync?.afterLocalChange(); setFormDirty(false); setScreen('editor'); await library.refresh(); } }}
                  creating={manuscript.busy}
                  errorMessage={manuscript.createError}
                />
              ) : null}
              {screen === 'editor' && selectedProject && manuscript.selected && manuscript.draft ? (
                <EditorScreen
                  user={user}
                  online={online && !autoSync}
                  wide={wideEditor}
                  projectTitle={selectedProject.title}
                  chapters={manuscript.chapters}
                  chapter={manuscript.selected}
                  outlineOpen={editorOutlineOpen}
                  onToggleOutline={() => setEditorOutlineOpen((open) => !open)}
                  onChat={chatApi ? () => openChat('editor') : undefined}
                  ai={chatApi && chatProjectId ? { api: chatApi, projectId: chatProjectId } : undefined}
                  onOpenChapter={openChapter}
                  onCreateChapter={openNewChapter}
                  onBack={() => editorOutlineOpen && !wideEditor ? setEditorOutlineOpen(false) : navigate('chapters')}
                  content={manuscript.draft.content}
                  status={manuscript.draft.status}
                  saveState={editorSaveState}
                  receivingUpdate={manuscript.receiving}
                  onEditingFocus={(focused) => {
                    editingInput.current = focused;
                    if (!focused && autoSync) void autoSync.syncNow();
                  }}
                  syncStatus={syncStatus}
                  onSave={async () => { await saveSelectedChapter(); }}
                  title={manuscript.draft.title ?? manuscript.selected.title}
                  errorMessage={manuscript.saveError}
                  onChangeTitle={(title) => manuscript.change({ title })}
                  onChangeStatus={(status) => manuscript.change({ status })}
                  onChangeContent={(content) => manuscript.change({ content })}
                  onDelete={removeChapter}
                />
              ) : null}
              {screen === 'editor' && !manuscript.selected ? <FeedbackState kind="empty" title="Capítulo indisponível" message="Volte ao manuscrito e selecione um capítulo para continuar." actionLabel="Ver capítulos" onAction={() => navigate('chapters')} /> : null}
              {planningScreen && selectedProject ? (
                <PlanningScreen key={`${selectedProject.id}:${screen}`} store={planningStore} projectId={selectedProject.id}
                  kind={screen === 'characters' ? 'character' : screen === 'bible' ? 'canon' : 'note'}
                  remoteChanges={syncChanges} onEditing={setPlanningEditing} onDirty={setFormDirty}
                  onSaved={() => {
                    sync?.afterLocalChange();
                    void refreshLibrary();
                  }} />
              ) : null}
              {screen === 'settings' ? (online
                ? <OnlineSettingsScreen user={user} onSignOut={requestOnlineSignOut} notice={accountNotice} syncMessage={syncMessage}
                    onSync={autoSync ? () => { void autoSync.syncNow(); } : undefined}
                    onMigrate={renderMigration ? () => navigate('migration') : undefined}
                    onOpenAdmin={canAccessAdminPanel(user) ? () => navigate('admin') : undefined} />
                : <SettingsScreen onOpenAdmin={() => navigate('admin')}
                    onOpenSync={legacySync?.available ? () => navigate('sync') : undefined} />) : null}
              {screen === 'sync' && legacySync ? <SyncScreen sync={legacySync} projects={library.projects} /> : null}
              {screen === 'migration' && renderMigration ? renderMigration(() => {
                autoSync?.afterLocalChange();
                void refreshLibrary();
              }) : null}
              {screen === 'admin' ? <AdminScreen store={adminStore} user={user} online={online} chatApi={chatApi} onBack={() => navigate('settings')}
                onOpenUser={(id) => { if (!requireAdmin()) return; setAdminUserId(id); navigate('adminUserDetail'); }} /> : null}
              {screen === 'adminUserDetail' ? <AdminUserDetailScreen store={adminStore} user={user} online={online} chatApi={chatApi}
                userId={adminUserId} onBack={() => navigate('admin')} /> : null}
            </View>

            {activeTab && !keyboardVisible && screen !== 'settings' && screen !== 'editor' && screen !== 'newChapter' && screen !== 'editProject' ? <BottomNav active={activeTab} onChange={handleTab} /> : null}
          </>
        ) : <FeedbackState kind="error" title="Obra indisponível" message="Selecione uma obra da sua conta para continuar." actionLabel="Ver obras" onAction={() => setScreen('projects')} />}
      </KeyboardAvoider>
      <UnsavedChangesModal visible={pendingDestination !== null} saving={manuscript.busy} error={manuscript.saveError}
        onStay={() => setPendingDestination(null)}
        onDiscard={() => { if (pendingDestination) { manuscript.discard(); completeEditorNavigation(pendingDestination); } }}
        onSave={async () => { if (pendingDestination && await saveSelectedChapter()) completeEditorNavigation(pendingDestination); }} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.navigation },
  writing: { backgroundColor: editorBackground },
  app: { flex: 1, backgroundColor: theme.colors.background },
  content: { flex: 1 },
  permission: { padding: 12, color: theme.colors.danger, backgroundColor: theme.colors.dangerSoft, fontSize: 13 }
});
