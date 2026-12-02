import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { LocalSync } from '../../application/hooks/useLocalSync';
import type { Project } from '../../domain/types/content';
import { isSyncPending } from '../../domain/sync/projectSync';
import { useFeedback } from '../../application/contexts/FeedbackContext';
import { AppButton, AppField } from '../components/FormControls';
import { theme } from '../../theme';

export function SyncScreen({ sync, projects }: { sync: LocalSync; projects: Project[] }) {
  const [email, setEmail] = useState(sync.account?.email ?? '');
  const [password, setPassword] = useState('');
  const { confirm } = useFeedback();
  const { refreshCatalog } = sync;

  useEffect(() => { void refreshCatalog(); }, [refreshCatalog]);

  const linked = new Set(sync.links.map((link) => link.localId));
  const remoteLinked = new Set(sync.links.filter((link) => link.accountId === sync.account?.userId).map((link) => link.remoteId));
  const pending = sync.links.filter(isSyncPending).length;
  const availableLocally = projects.filter((project) => !linked.has(project.id));
  const availableOnline = sync.catalog.filter((project) => !remoteLinked.has(project.id));
  const blocked = sync.busy || sync.phase === 'syncing';

  function choose(project: Project, direction: 'upload' | 'download') {
    if (!sync.account) return;
    const upload = direction === 'upload';
    confirm({
      title: upload ? 'Vincular esta obra à conta online?' : 'Guardar esta obra neste dispositivo?',
      message: upload
        ? `O LoreBook vai enviar “${project.title}” e seus capítulos para ${sync.account.email}. As alterações futuras serão sincronizadas com essa conta.`
        : `O LoreBook vai guardar “${project.title}” e seus capítulos neste acervo para edição offline.`,
      confirmLabel: upload ? 'Vincular obra' : 'Baixar obra',
      errorMessage: 'A vinculação não pôde ser concluída.',
      onConfirm: () => upload ? sync.link(project.id) : sync.download(project.id),
    });
  }

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.intro}>Escolha as obras que deseja manter neste dispositivo e na conta online. O LoreBook sincroniza enquanto o app está aberto.</Text>
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.heading}>{sync.account ? 'Conta de sincronização' : 'Conectar conta online'}</Text>
        {sync.account ? (
          <>
            <Text style={styles.text}>{sync.account.email}</Text>
            <Text accessibilityLiveRegion="polite" style={styles.text}>
              {sync.phase === 'syncing' ? 'Sincronizando…' : sync.phase === 'offline' ? 'Sem conexão com a API' : 'Conta conectada'}
              {pending > 0 ? ` · ${pending} ${pending === 1 ? 'obra pendente' : 'obras pendentes'}` : ''}
            </Text>
            <AppButton label="Sincronizar agora" onPress={() => { void sync.syncNow().catch(() => {}); }} disabled={blocked} />
            <AppButton label="Desconectar sincronização" onPress={sync.disconnect} disabled={sync.busy} secondary />
          </>
        ) : (
          <>
            {pending ? <Text style={styles.text}>{pending} na fila. Entre com a conta online vinculada para retomar.</Text> : null}
            <AppField label="E-mail da conta online" value={email} onChangeText={setEmail} autoCapitalize="none"
              keyboardType="email-address" autoComplete="email" editable={!sync.connecting} />
            <AppField label="Senha da conta online" value={password} onChangeText={setPassword} autoCapitalize="none"
              secureTextEntry autoComplete="current-password" editable={!sync.connecting} />
            <AppButton label="Conectar conta online" busy={sync.connecting} onPress={() => {
              const secret = password;
              setPassword('');
              void sync.connect({ email, password: secret });
            }} />
          </>
        )}
        {sync.error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{sync.error}</Text> : null}
        {sync.conflict ? (
          <>
            <Text accessibilityLiveRegion="polite" style={styles.text}>{sync.conflict}</Text>
            <AppButton label="Dispensar aviso" secondary onPress={sync.clearConflict} />
          </>
        ) : null}
      </View>

      {projects.some((project) => linked.has(project.id)) ? (
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.heading}>Obras vinculadas</Text>
          {projects.filter((project) => linked.has(project.id)).map((project) => (
            <View key={project.id} style={styles.row}>
              <Text style={styles.title}>{project.title}</Text>
              <Text style={styles.text}>{sync.status(project.id)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {sync.account ? (
        <>
          <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.heading}>Enviar obra deste dispositivo</Text>
            {availableLocally.length ? availableLocally.map((project) => (
              <View key={project.id} style={styles.row}>
                <Text style={styles.title}>{project.title}</Text>
                <AppButton label={`Vincular ${project.title}`} secondary disabled={blocked} onPress={() => choose(project, 'upload')} />
              </View>
            )) : <Text style={styles.text}>Nenhuma obra local disponível para vincular.</Text>}
          </View>
          <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.heading}>Baixar obra da conta online</Text>
            <AppButton label="Atualizar lista online" secondary disabled={blocked} onPress={() => { void sync.refreshCatalog(); }} />
            {availableOnline.length ? availableOnline.map((project) => (
              <View key={project.id} style={styles.row}>
                <Text style={styles.title}>{project.title}</Text>
                <AppButton label={`Baixar ${project.title}`} secondary disabled={blocked} onPress={() => choose(project, 'download')} />
              </View>
            )) : <Text style={styles.text}>Nenhuma obra online disponível para baixar.</Text>}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 24, gap: 12, width: '100%', maxWidth: theme.layout.maxWidth, alignSelf: 'center' },
  intro: { color: theme.colors.textMuted, fontSize: 14, lineHeight: 21 },
  panel: { padding: 15, borderRadius: 12, borderColor: theme.colors.border, borderWidth: 1, backgroundColor: theme.colors.surface },
  heading: { color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 22, lineHeight: 28 },
  row: { borderTopWidth: 1, borderColor: theme.colors.border, marginTop: 12, paddingTop: 10 },
  title: { fontFamily: theme.font.editorial, fontSize: 20, color: theme.colors.text },
  text: { color: theme.colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  error: { color: theme.colors.danger, marginTop: 10, fontSize: 14, lineHeight: 20 },
});
