import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AuthUser } from '../../domain/auth/authTypes';
import { roleLabels, statusLabels, USER_STATUSES, UserStatus } from '../../domain/auth/authTypes';
import { canChangeUserStatus, canViewUsers, PermissionError, ADMIN_ONLY_MESSAGE } from '../../domain/permissions/permissions';
import type { AdminStore, AdminUserDetail } from '../../domain/types/admin';
import { FeedbackState } from '../components/FeedbackState';
import { AuthButton } from '../components/AuthForm';
import { useFeedback } from '../../application/contexts/FeedbackContext';
import type { AiAdminApi } from '../../domain/ai/workChat';
import { AccountCreditsCard } from '../components/AiAdminCards';
import { theme } from '../../theme';

type Props = { store: AdminStore; user: AuthUser; online?: boolean; chatApi?: AiAdminApi; userId: string; onBack: () => void };
export function AdminUserDetailScreen({ store, user, online = false, chatApi, userId, onBack }: Props) {
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { confirm, notify } = useFeedback();
  const busy = useRef(false);
  const requestId = useRef(0);
  const load = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true); setError(''); setDetail(null);
    try {
      const result = await store.getUserDetail(userId);
      if (request === requestId.current) setDetail(result);
    } catch (failure) {
      if (request === requestId.current) setError(failure instanceof PermissionError ? failure.message : 'Não foi possível carregar o usuário e suas obras.');
    } finally { if (request === requestId.current) setLoading(false); }
  }, [store, user, userId]);
  useEffect(() => { void load(); return () => { requestId.current++; }; }, [load]);

  const changeStatus = async (next: UserStatus) => {
    if (busy.current) return;
    busy.current = true; setSaving(true); setError('');
    try {
      await store.updateUserStatus(userId, next);
      setDetail((current) => current ? { ...current, user: { ...current.user, status: next } } : null);
      notify(next === USER_STATUSES.ACTIVE ? 'Conta ativada.' : 'Conta desativada. O acesso foi revogado.');
    } catch (failure) { setError(failure instanceof PermissionError ? failure.message : 'Não foi possível atualizar a conta. Tente novamente.'); }
    finally { busy.current = false; setSaving(false); }
  };

  if (!canViewUsers(user)) return <FeedbackState kind="error" title="Área restrita" message={ADMIN_ONLY_MESSAGE} actionLabel="Voltar" onAction={onBack} />;
  const nextStatus = detail?.user.status === USER_STATUSES.ACTIVE ? USER_STATUSES.DISABLED : USER_STATUSES.ACTIVE;
  const canChange = !!detail && canChangeUserStatus(user, detail.user);
  return <ScrollView contentContainerStyle={styles.content}>
    {loading ? <FeedbackState kind="loading" title="Carregando usuário e obras" message={online ? "Consultando os dados da conta online." : "Consultando os dados deste dispositivo."} /> : null}
    {error ? <FeedbackState kind="error" title="Não foi possível concluir" message={error} actionLabel={!detail ? 'Tentar novamente' : undefined} onAction={!detail ? load : undefined} /> : null}
    {detail ? <>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>{detail.user.name}</Text>
        <Text style={styles.text}>E-mail: {detail.user.email}</Text>
        <Text style={styles.text}>Perfil: {roleLabels[detail.user.role]}</Text>
        <Text style={styles.text}>Status: {statusLabels[detail.user.status]}</Text>
        <Text style={styles.text}>Quantidade de obras: {detail.user.projectCount}</Text>
        {canChange ? <AuthButton label={saving ? 'Salvando...' : nextStatus === USER_STATUSES.ACTIVE ? 'Ativar conta' : 'Desativar conta'} disabled={saving} busy={saving} onPress={() => { if (nextStatus === USER_STATUSES.DISABLED) confirm({ title: 'Desativar esta conta?', message: detail.user.name + ' não poderá entrar. As obras e capítulos serão preservados.', confirmLabel: 'Desativar conta', danger: true, errorMessage: 'Não foi possível desativar. Tente novamente.', onConfirm: async () => { await store.updateUserStatus(userId, nextStatus); notify('Conta desativada.'); await load(); } }); else void changeStatus(nextStatus); }} /> : <Text style={styles.text}>Contas administrativas são preservadas neste protótipo.</Text>}
      </View>
      {chatApi ? <AccountCreditsCard key={userId} api={chatApi} userId={userId} /> : null}
      <Text accessibilityRole="header" style={styles.title}>Obras do usuário</Text>
      <Text style={styles.text}>Metadados administrativos, sem acesso ao conteúdo do manuscrito.</Text>
      {detail.projects.length === 0 ? <FeedbackState kind="empty" title="Nenhuma obra" message="Este usuário ainda não possui obras." /> : detail.projects.map((project) => <View key={project.id} style={styles.card}>
        <Text style={styles.title}>{project.title}</Text>
        <Text style={styles.text}>{project.chapters} capítulos · {project.genre}</Text>
        <Text style={styles.text}>Progresso: {project.progress}% dos capítulos concluídos</Text>
        {project.updatedAt ? <Text style={styles.text}>Atualização: {new Date(project.updatedAt).toLocaleString('pt-BR')}</Text> : null}
      </View>)}
    </> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  content: { padding: theme.layout.page, paddingBottom: theme.spacing.xxl, width: '100%', maxWidth: theme.layout.maxWidth, alignSelf: 'center' },
  card: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, padding: 16, marginVertical: 10 },
  title: { color: theme.colors.text, fontSize: 24, fontFamily: theme.font.editorial },
  text: { color: theme.colors.textMuted, fontSize: 14, lineHeight: 22, marginTop: 8 }
});
