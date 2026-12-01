import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { AiAdminApi, AiIntegration, AiModelOption, AiSettingsUpdate } from '../../domain/ai/workChat';
import { theme } from '../../theme';
import { AppButton, AppField } from './FormControls';

type Draft = {
  custom: boolean;
  endpoint: string;
  key: string;
  model: string;
  limit: string;
};

const LOCAL_ADDRESS = 'http://127.0.0.1:11434/v1';

function fromIntegration(integration: AiIntegration): Draft {
  return {
    custom: !!integration.endpoint,
    endpoint: integration.endpoint ?? '',
    key: '',
    model: integration.model,
    limit: String(integration.requestLimit),
  };
}

function errorMessage(failure: unknown, fallback: string) {
  return failure instanceof Error ? failure.message : fallback;
}

export function AiIntegrationCard({ api }: { api: AiAdminApi }) {
  const [integration, setIntegration] = useState<AiIntegration | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [modelSearch, setModelSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState<'loading' | 'lookup' | 'save' | 'toggle' | null>('loading');
  const lock = useRef(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (lock.current) return;
    lock.current = true;
    setWorking('loading');
    setError('');
    setNotice('');
    try {
      const result = await api.integration(signal);
      if (!signal?.aborted) {
        setIntegration(result);
        setDraft(fromIntegration(result));
        setModels([]);
        setModelSearch('');
      }
    } catch (failure) {
      if (!signal?.aborted) setError(errorMessage(failure, 'Não foi possível carregar a configuração da Lore.'));
    } finally {
      lock.current = false;
      if (!signal?.aborted) setWorking(null);
    }
  }, [api]);

  useEffect(() => {
    const request = new AbortController();
    void load(request.signal);
    return () => request.abort();
  }, [load]);

  async function run(action: 'lookup' | 'save' | 'toggle', operation: () => Promise<void>, fallback: string) {
    if (lock.current) return;
    lock.current = true;
    setWorking(action);
    setError('');
    setNotice('');
    try { await operation(); }
    catch (failure) { setError(errorMessage(failure, fallback)); }
    finally { lock.current = false; setWorking(null); }
  }

  function changeConnection(custom: boolean) {
    if (!integration) return;
    setDraft((value) => value && {
      ...value, custom, key: '',
      endpoint: custom ? integration.endpoint ?? '' : '',
      model: custom ? (integration.endpoint ? integration.model : '') :
        (integration.serverModels ?? []).find((option) => option.id === integration.model)?.id ?? integration.serverModels?.[0]?.id ?? '',
    });
    setModels([]);
    setModelSearch('');
    setError('');
    setNotice('');
  }

  function changeEndpoint(endpoint: string) {
    setDraft((value) => value && { ...value, endpoint, key: '', model: '' });
    setModels([]);
    setModelSearch('');
  }

  if (!integration || !draft) {
    return <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Configuração da Lore</Text>
      {error ? <><Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        <AppButton label="Tentar novamente" secondary onPress={() => void load()} /></> :
        <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Carregando configuração" />}
    </View>;
  }

  const busy = working !== null;
  const local = /^http:\/\/(?:localhost|127\.0\.0\.1):11434(?:\/|$)/i.test(draft.endpoint.trim());
  const visibleModels = models.filter((id) => id.toLowerCase().includes(modelSearch.trim().toLowerCase())).slice(0, 12);
  const options: AiModelOption[] = draft.custom ? visibleModels.map((id) => ({ id, label: id })) : integration.serverModels ?? [];
  const limit = Number(draft.limit);
  const dirty = (draft.custom ? draft.endpoint.trim() : '') !== (integration.endpoint ?? '')
    || draft.model.trim() !== integration.model || limit !== integration.requestLimit || !!draft.key.trim();

  const lookup = () => void run('lookup', async () => {
    const results = await api.discoverModels(draft.endpoint.trim(), draft.key.trim() || undefined);
    setModels(results);
    setModelSearch('');
    setNotice(results.length ? 'Selecione um modelo de conversa na lista.' : 'Informe o ID do modelo manualmente.');
    const [onlyModel] = results;
    if (results.length === 1 && onlyModel && !draft.model) {
      setDraft((value) => value && { ...value, model: onlyModel });
    }
  }, 'Não foi possível buscar os modelos.');

  const save = () => void run('save', async () => {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 2147483647) {
      throw new Error('Informe um limite positivo para as últimas 24 horas.');
    }
    if (!draft.model.trim() || draft.custom && !draft.endpoint.trim()) {
      throw new Error('Preencha o endereço da conexão e selecione um modelo.');
    }
    const update: AiSettingsUpdate = { model: draft.model.trim(), requestLimit: limit };
    const endpoint = draft.custom ? draft.endpoint.trim() : '';
    if (endpoint !== (integration.endpoint ?? '')) update.endpoint = endpoint;
    if (draft.custom && !local && draft.key.trim()) update.key = draft.key.trim();
    const result = await api.updateIntegration(update);
    setIntegration(result);
    setDraft(fromIntegration(result));
    setNotice('Configurações salvas.');
  }, 'Não foi possível salvar a configuração.');

  const toggle = () => void run('toggle', async () => {
    setIntegration(await api.updateIntegration({ enabled: !integration.enabled }));
  }, 'Não foi possível alterar o estado do chat.');

  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>Configuração da Lore</Text>
    <Text style={styles.text}>{integration.recentRequests} de {integration.requestLimit} solicitações nas últimas 24 horas</Text>
    <Text accessibilityLiveRegion="polite" style={styles.text}>
      {integration.enabled && integration.configured ? 'Chat ativo' : 'Chat pausado'}
      {' · '}{integration.configured ? 'Conexão configurada' : 'Aguardando conexão'}
    </Text>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
    <Text style={styles.label}>Conexão</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="Tipo de conexão" style={styles.options}>
      <Option label="Configuração do servidor" selected={!draft.custom} disabled={busy} onPress={() => changeConnection(false)} />
      <Option label="Conexão personalizada" selected={draft.custom} disabled={busy} onPress={() => changeConnection(true)} />
    </View>
    {draft.custom ? <>
      <AppField label="Endereço da API" value={draft.endpoint} maxLength={500} editable={!busy}
        autoCapitalize="none" autoCorrect={false} onChangeText={changeEndpoint} />
      {integration.localAvailable ? <AppButton label="Usar endereço do Ollama local" secondary disabled={busy}
        onPress={() => changeEndpoint(LOCAL_ADDRESS)} /> : null}
      {!local ? <AppField label="Chave da API" value={draft.key} maxLength={2048} editable={!busy}
        placeholder={integration.endpoint === draft.endpoint ? 'Em branco para manter a chave atual' : 'Cole a chave do serviço'}
        secureTextEntry autoCapitalize="none" autoCorrect={false} onChangeText={(key) => setDraft({ ...draft, key })} /> : null}
      {!local && !integration.connectionEditingAvailable ? <Text style={styles.text}>
        A proteção de credenciais precisa ser configurada no servidor para salvar uma conexão externa.
      </Text> : null}
      <AppButton label="Buscar modelos" secondary busy={working === 'lookup'} disabled={busy || !draft.endpoint.trim()} onPress={lookup} />
      <AppField label="ID do modelo" value={draft.model} maxLength={160} editable={!busy}
        autoCapitalize="none" autoCorrect={false} onChangeText={(model) => setDraft({ ...draft, model })} />
    </> : null}
    {draft.custom && models.length > 12 ? <AppField label="Filtrar modelos" value={modelSearch} maxLength={160}
      autoCapitalize="none" autoCorrect={false} editable={!busy} onChangeText={setModelSearch} /> : null}
    {draft.custom && models.length > 0 && options.length === 0 ? <Text style={styles.text}>Nenhum modelo corresponde à busca.</Text> : null}
    {options.length > 0 ? <>
      <Text style={styles.label}>{draft.custom ? 'Modelos encontrados' : 'Modelo'}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Lista de modelos" style={styles.options}>
        {options.map((option) => <Option key={option.id} label={option.label} selected={draft.model === option.id}
          disabled={busy} onPress={() => setDraft({ ...draft, model: option.id })} />)}
      </View>
    </> : null}
    <AppField label="Limite de solicitações em 24 horas" value={draft.limit} maxLength={10} editable={!busy}
      keyboardType="number-pad" onChangeText={(value) => setDraft({ ...draft, limit: value.replace(/\D/g, '') })} />
    <View style={styles.actions}>
      <AppButton label="Salvar configurações" busy={working === 'save'} disabled={busy || !dirty} onPress={save} />
      <AppButton label={integration.enabled ? 'Pausar chat' : 'Ativar chat'} secondary busy={working === 'toggle'}
        disabled={busy || !integration.enabled && !integration.configured} onPress={toggle} />
      <AppButton label="Atualizar integração" secondary disabled={busy} onPress={() => void load()} />
    </View>
  </View>;
}

function Option({ label, selected, disabled, onPress }: {
  label: string; selected: boolean; disabled: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [
      styles.option, (pressed || selected) && styles.optionSelected,
    ]}>
    <Text style={styles.optionText}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border,
    borderRadius: theme.radius.md, padding: 16, marginVertical: 10 },
  title: { color: theme.colors.text, fontSize: 24, fontFamily: theme.font.editorial, marginBottom: 5 },
  text: { color: theme.colors.textMuted, fontSize: 14, lineHeight: 22, marginTop: 3 },
  error: { color: theme.colors.danger, fontSize: 14, lineHeight: 21, marginTop: 6 },
  notice: { color: theme.colors.success, fontSize: 14, lineHeight: 21, marginTop: 6 },
  label: { color: theme.colors.text, fontWeight: '700', marginTop: 14, marginBottom: 6 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 7,
    maxWidth: '100%', borderWidth: 1, borderRadius: 8, borderColor: theme.colors.border },
  optionSelected: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary },
  optionText: { color: theme.colors.primary, fontWeight: '700', flexShrink: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
