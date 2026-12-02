import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { canonCategories, type PlanningEntry, type PlanningInput, type PlanningKind, type PlanningStore } from '../../domain/planning/planning';
import { filterByTitle } from '../../domain/search/titleSearch';
import { TITLE_MAX_LENGTH, contentError } from '../../domain/validation/contentValidation';
import { useFeedback } from '../../application/contexts/FeedbackContext';
import { AppButton, AppField } from '../components/FormControls';
import { FeedbackState } from '../components/FeedbackState';
import { theme } from '../../theme';

const sections = {
  character: {
    label: 'Fichas', add: 'Nova ficha', edit: 'Editar ficha', empty: 'Nenhuma ficha de personagem',
    description: 'Reúna motivações, conflitos e características dos personagens.', title: 'Nome',
    text: 'Perfil e relações',
  },
  note: {
    label: 'Anotações', add: 'Nova anotação', edit: 'Editar anotação', empty: 'Nenhuma anotação',
    description: 'Guarde ideias, perguntas e cenas para desenvolver depois.', title: 'Título',
    text: 'Anotação',
  },
  canon: {
    label: 'Bíblia', add: 'Novo registro', edit: 'Editar registro', empty: 'Nenhum registro na Bíblia',
    description: 'Registre o que já faz parte do universo da história.', title: 'Título',
    text: 'Descrição',
  },
} as const;

const characterFields = [
  { key: 'role', label: 'Papel na história' },
  { key: 'age', label: 'Idade' },
  { key: 'goal', label: 'Objetivo' },
  { key: 'conflict', label: 'Conflito' },
] as const;

type Draft = { original?: PlanningEntry; value: PlanningInput };

function emptyDraft(kind: PlanningKind): Draft {
  return { value: { title: '', text: '', ...(kind === 'canon' && { category: 'Mundo' }) } };
}

function EntryPreview({ entry, onOpen }: { entry: PlanningEntry; onOpen: () => void }) {
  const tag = entry.category ?? entry.role;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${entry.title}`} onPress={onOpen}
      style={({ pressed }) => [styles.entry, pressed && styles.pressed]}>
      <View style={styles.entryBody}>
        {tag ? <Text numberOfLines={1} style={styles.tag}>{tag}</Text> : null}
        <Text style={styles.entryTitle}>{entry.title}</Text>
        {entry.text ? <Text numberOfLines={2} style={styles.entryText}>{entry.text}</Text> : null}
      </View>
      <Text accessible={false} style={styles.arrow}>›</Text>
    </Pressable>
  );
}

export function PlanningScreen({ store, projectId, kind, remoteChanges, onEditing, onDirty, onSaved }: {
  store: PlanningStore; projectId: string; kind: PlanningKind; remoteChanges: number;
  onEditing: (active: boolean) => boolean; onDirty: (dirty: boolean) => void; onSaved: () => void;
}) {
  const section = sections[kind];
  const { width } = useWindowDimensions();
  const wide = width >= 920;
  const { confirm, notify } = useFeedback();
  const [entries, setEntries] = useState<PlanningEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState<string>();
  const [draft, setDraft] = useState<Draft>();
  const [dirty, setDirty] = useState(false);
  const readToken = useRef(0);
  const active = useRef(true);
  const current = entries.find(({ id }) => id === opened);

  const load = useCallback(async () => {
    const token = ++readToken.current;
    try {
      const records = await store.list(projectId, { kind });
      if (token === readToken.current) { setEntries(records); setError(''); }
    } catch (failure) {
      if (token === readToken.current) setError(contentError(failure, 'Não foi possível carregar os registros.'));
    } finally { if (token === readToken.current) setLoading(false); }
  }, [store, projectId, kind]);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; readToken.current++; };
  }, []);
  useEffect(() => { void load(); }, [load, remoteChanges]);
  useLayoutEffect(() => () => { onEditing(false); onDirty(false); }, [onEditing, onDirty]);

  function edit(record?: PlanningEntry) {
    if (busy || !onEditing(true)) return;
    setError('');
    if (!record) setOpened(undefined);
    setDraft(record ? { original: record, value: record } : emptyDraft(kind));
  }

  function update(key: keyof PlanningInput, value: string) {
    if (busy || !draft) return;
    onDirty(true);
    setDirty(true);
    setDraft((previous) => previous ? { ...previous, value: { ...previous.value, [key]: value } } : previous);
    setError('');
  }

  function leave() {
    setDraft(undefined);
    setDirty(false);
    onEditing(false);
    onDirty(false);
    setError('');
  }

  function cancel() {
    if (!dirty) { leave(); return; }
    confirm({ title: 'Descartar alterações?', message: 'As mudanças neste registro ainda não foram salvas.',
      confirmLabel: 'Descartar alterações', danger: true, errorMessage: 'Não foi possível fechar o formulário.', onConfirm: leave });
  }

  async function save() {
    if (!draft || busy) return;
    setBusy(true);
    onDirty(true);
    try {
      await store.save(projectId, kind, draft.value, draft.original?.id);
      await load();
      if (active.current) {
        leave();
        onSaved();
        notify('Registro salvo.');
      }
    } catch (failure) {
      if (active.current) {
        onDirty(dirty);
        setError(contentError(failure, 'Não foi possível salvar o registro.'));
      }
    } finally { if (active.current) setBusy(false); }
  }

  function remove(record: PlanningEntry) {
    confirm({
      title: 'Excluir este registro?', message: `“${record.title}” será removido do planejamento da obra.`,
      confirmLabel: 'Excluir registro', danger: true, errorMessage: 'Não foi possível excluir o registro.',
      onConfirm: async () => {
        if (!onEditing(true)) throw new Error('Aguarde a atualização da obra.');
        onDirty(true);
        try {
          await store.remove(projectId, kind, record.id);
          if (active.current) {
            setOpened(undefined);
            await load();
            onSaved();
            notify('Registro excluído.');
          }
        } finally { if (active.current) { onEditing(false); onDirty(false); } }
      },
    });
  }

  const visible = filterByTitle(entries, search);
  return (
    <ScrollView contentContainerStyle={[styles.page, wide && styles.pageWide]} keyboardShouldPersistTaps="handled">
      {draft ? (
        <View style={styles.sheet}>
          <Text accessibilityRole="header" style={styles.heading}>{draft.original ? section.edit : section.add}</Text>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <AppField label={section.title} maxLength={TITLE_MAX_LENGTH} editable={!busy}
            value={draft.value.title} onChangeText={(text) => update('title', text)} />
          {kind === 'canon' ? (
            <View accessibilityRole="radiogroup" accessibilityLabel="Categoria" style={styles.categoryGroup}>
              <Text style={styles.fieldLabel}>Categoria</Text>
              <View style={styles.categories}>
                {canonCategories.map((category) => {
                  const checked = draft.value.category === category;
                  return <Pressable accessibilityRole="radio" accessibilityState={{ checked, disabled: busy }} disabled={busy} key={category}
                    style={[styles.category, checked && styles.categoryActive]} onPress={() => update('category', category)}>
                    <Text style={[styles.categoryText, checked && styles.categoryTextActive]}>{category}</Text>
                  </Pressable>;
                })}
              </View>
            </View>
          ) : null}
          {kind === 'character' ? (
            <View style={[styles.characterFields, wide && styles.characterFieldsWide]}>
              {characterFields.map(({key, label}) => (
                <View key={key} style={wide && styles.fieldWide}>
                  <AppField label={label} editable={!busy} value={draft.value[key] ?? ''} onChangeText={(text) => update(key, text)} />
                </View>
              ))}
            </View>
          ) : null}
          <AppField label={section.text} style={styles.longField} editable={!busy} multiline textAlignVertical="top"
            value={draft.value.text} onChangeText={(text) => update('text', text)} />
          <View style={styles.actions}>
            <AppButton label="Salvar registro" busy={busy} onPress={() => { void save(); }} />
            <AppButton label="Cancelar" secondary disabled={busy} onPress={cancel} />
          </View>
        </View>
      ) : current ? (
        <View style={styles.sheet}>
          {current.category ? <Text style={styles.tag}>{current.category}</Text> : null}
          <Text accessibilityRole="header" style={styles.heading}>{current.title}</Text>
          {kind === 'character' ? (
            <View style={styles.details}>
              {characterFields.map(({ key, label }) => current[key] ? (
                <View key={key} style={styles.detail}>
                  <Text style={styles.fieldLabel}>{label}</Text>
                  <Text style={styles.detailValue}>{current[key]}</Text>
                </View>
              ) : null)}
            </View>
          ) : null}
          {current.text ? <Text selectable style={styles.recordText}>{current.text}</Text> : null}
          <View style={styles.actions}>
            <AppButton label="Editar registro" onPress={() => edit(current)} />
            <AppButton label="Voltar à lista" secondary onPress={() => setOpened(undefined)} />
            <AppButton label="Excluir registro" secondary onPress={() => remove(current)} />
          </View>
        </View>
      ) : (
        <>
          <View style={styles.section}>
            <View style={styles.sectionText}>
              <Text style={styles.description}>{section.description}</Text>
            </View>
            <AppButton label={section.add} style={styles.add} onPress={() => edit()} />
          </View>
          {loading ? <FeedbackState kind="loading" title="Carregando registros" message="Abrindo o planejamento desta obra." />
            : error ? <FeedbackState kind="error" title="Planejamento indisponível" message={error}
              actionLabel="Tentar novamente" onAction={() => { void load(); }} />
            : entries.length === 0 ? <FeedbackState compact kind="empty" title={section.empty} message={section.description} />
            : <>
              <AppField label={`Buscar em ${section.label}`} placeholder="Buscar por título" hideLabel
                containerStyle={styles.search} value={search} onChangeText={setSearch} returnKeyType="search" />
              {visible.length === 0 ? <FeedbackState compact kind="empty" title="Nenhum registro encontrado"
                message="Tente outro título ou limpe a busca." actionLabel="Limpar busca" onAction={() => setSearch('')} />
                : <View style={[styles.grid, wide && styles.gridWide]}>
                  {visible.map((entry) => (
                    <View key={entry.id} style={wide && styles.cardWide}><EntryPreview entry={entry} onOpen={() => setOpened(entry.id)} /></View>
                  ))}
                </View>}
            </>}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 32, width: '100%', maxWidth: theme.layout.workspaceWidth, alignSelf: 'center' },
  pageWide: { paddingTop: 28, paddingHorizontal: 26 },
  section: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  sectionText: { flexGrow: 1, flexBasis: 165 },
  description: { color: theme.colors.textMuted, lineHeight: 22, fontSize: 15 },
  add: { marginTop: 0 },
  search: { marginTop: 15, marginBottom: 12, maxWidth: 490 },
  grid: { gap: 10 },
  gridWide: { flexDirection: 'row', flexWrap: 'wrap', gap: 13 },
  cardWide: { width: '48.5%' },
  entry: {
    padding: 14, minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12,
    borderWidth: 1, borderLeftWidth: 3, borderColor: theme.colors.border, borderLeftColor: theme.colors.accent, backgroundColor: theme.colors.surface,
  },
  pressed: { backgroundColor: theme.colors.primarySoft },
  entryBody: { flex: 1, minWidth: 0, gap: 3 },
  tag: { fontSize: 13, fontWeight: '700', color: theme.colors.accent },
  entryTitle: { color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 22, lineHeight: 27 },
  entryText: { color: theme.colors.textMuted, fontSize: 14, lineHeight: 21 },
  arrow: { fontSize: 27, color: theme.colors.accent },
  sheet: {
    width: '100%', maxWidth: 760, alignSelf: 'center', padding: 16, borderTopWidth: 3, borderColor: theme.colors.primary,
    borderRadius: 13, backgroundColor: theme.colors.surface,
  },
  heading: { color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 30, lineHeight: 38 },
  fieldLabel: { color: theme.colors.primary, fontSize: 14, fontWeight: '700' },
  longField: { minHeight: 155 },
  categoryGroup: { marginTop: 16, gap: 7 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  category: {
    minHeight: 46, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border,
  },
  categoryActive: { backgroundColor: theme.colors.navigation, borderColor: theme.colors.navigation },
  categoryText: { color: theme.colors.text, fontSize: 13, fontWeight: '600' },
  categoryTextActive: { color: theme.colors.copper },
  characterFields: { gap: 0 },
  characterFieldsWide: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  fieldWide: { width: '48.5%' },
  details: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 15, rowGap: 12, marginTop: 12 },
  detail: { flexGrow: 1, flexBasis: 130, padding: 10, borderRadius: 8, backgroundColor: theme.colors.surfaceMuted },
  detailValue: { color: theme.colors.text, fontSize: 14, lineHeight: 20, marginTop: 4 },
  recordText: { marginTop: 17, color: theme.colors.text, lineHeight: 25, fontSize: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 7 },
  error: { color: theme.colors.danger, fontSize: 14, lineHeight: 21, marginTop: 7 },
});
