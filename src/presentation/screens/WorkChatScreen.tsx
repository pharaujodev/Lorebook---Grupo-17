import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet,
  Switch, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { useCreditFlow } from '../../application/contexts/CreditFlowContext';
import { useFeedback } from '../../application/contexts/FeedbackContext';
import { useChatAttachments } from '../../application/hooks/useChatAttachments';
import { useWorkChat } from '../../application/hooks/useWorkChat';
import { CHAT_PRICE, MAX_CHAT_QUESTION } from '../../domain/ai/workChat';
import type { CreditWalletApi, WorkChatApi } from '../../domain/ai/workChat';
import type { PlanningStore } from '../../domain/planning/planning';
import { readManuscript } from '../../domain/writing/manuscriptFormat';
import { theme } from '../../theme';
import { ChatAttachmentFields } from '../components/ChatAttachmentFields';
import { ChatCreditStatement } from '../components/CreditHistory';
import { AppButton } from '../components/FormControls';
import { KeyboardAvoider } from '../components/KeyboardAvoider';
import { useKeyboardVisible } from '../../application/hooks/useKeyboardVisible';

const suggestions = [
  { label: 'Pensar numa cena', prompt: 'Me ajude a pensar em três maneiras de começar uma cena com tensão crescente.' },
  { label: 'Desenvolver um personagem', prompt: 'Que perguntas posso fazer para aprofundar as motivações de um personagem?' },
  { label: 'Comentar um trecho', prompt: 'Comente o ritmo e a clareza do trecho que vou anexar.' },
];

type Props = { api: WorkChatApi; walletApi: CreditWalletApi; projectId: string; localId: string; planning: PlanningStore;
  onOpenChapter: (chapterKey: string) => void };

export function WorkChatScreen({ api, walletApi, projectId, localId, planning, onOpenChapter }: Props) {
  const chat = useWorkChat(api, projectId);
  const creditFlow = useCreditFlow();
  const { confirm } = useFeedback();
  const wide = useWindowDimensions().width >= 920;
  const [question, setQuestion] = useState('');
  const [searchWork, setSearchWork] = useState(true);
  const attachments = useChatAttachments(planning, localId);
  const { context, contextCount, contextTooLong, clearAttachments } = attachments;
  const [dialog, setDialog] = useState<'context' | 'credits' | null>(null);
  const list = useRef<ScrollView>(null);
  const followLatest = useRef(true);
  const composer = useRef<TextInput>(null);
  const lastTurn = chat.view?.turns.at(-1)?.id;
  const keyboardVisible = useKeyboardVisible();
  // No celular, com o teclado aberto, a conversa ocupa o espaço: só a caixa de texto e o botão ficam embaixo.
  const typing = !wide && keyboardVisible;

  useEffect(() => {
    if (!typing || !followLatest.current) return;
    const wait = setTimeout(() => list.current?.scrollToEnd({ animated: true }), 120);
    return () => clearTimeout(wait);
  }, [typing]);

  useEffect(() => {
    if (!followLatest.current || (!lastTurn && !chat.sending)) return;
    const frame = requestAnimationFrame(() => list.current?.scrollToEnd({ animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [lastTurn, chat.sending, chat.partial]);

  const price = chat.view?.price ?? CHAT_PRICE;
  const available = chat.view?.available === true;
  const sufficient = (chat.view?.balance ?? 0) >= price;
  const locked = chat.busy || !!chat.retry;
  const canSend = !!chat.retry || (available && (sufficient || creditFlow !== null) && !!question.trim() && !contextTooLong);

  async function send() {
    if (!canSend) return;
    followLatest.current = true;
    if (await chat.send(question, context, searchWork)) { setQuestion(''); clearAttachments(); }
  }

  const clear = () => confirm({
    title: 'Apagar conversa?',
    message: 'As mensagens desta obra serão apagadas do chat. O extrato de créditos será preservado.',
    confirmLabel: 'Apagar conversa',
    danger: true,
    errorMessage: 'Não foi possível apagar a conversa. Aguarde se houver uma resposta em andamento.',
    onConfirm: chat.clear,
  });

  return <View style={styles.root}>
    <View style={[styles.layout, wide && styles.layoutWide]}>
      <View style={[styles.conversation, wide && styles.conversationWide]}>
        {!typing ? <View style={[styles.header, wide && styles.headerWide]}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Conversa</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Abrir extrato de créditos" onPress={() => creditFlow ? creditFlow.openCreditWallet() : setDialog('credits')}
            style={({ pressed }) => [styles.wallet, pressed && styles.pressed]}>
            <Text style={styles.controlText}>{chat.view ? chat.view.balance.toLocaleString('pt-BR') : '–'} {chat.view?.balance === 1 ? 'crédito' : 'créditos'}</Text>
            <Text style={styles.small}>Extrato</Text>
          </Pressable>
        </View> : null}
        <ScrollView ref={list} keyboardShouldPersistTaps="handled" style={styles.messagesScroll}
          scrollEventThrottle={32} onScroll={({ nativeEvent }) => {
            const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
            followLatest.current = contentSize.height - contentOffset.y - layoutMeasurement.height <= 96;
          }}
          contentContainerStyle={[styles.messages, wide && styles.messagesWide]}>
          {chat.loading && !chat.view ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Carregando a conversa" /> : null}
          {!chat.loading && !chat.view ? <View style={styles.intro}>
            <Text accessibilityRole="header" style={styles.introTitle}>Não foi possível abrir a conversa</Text>
            <Text accessibilityRole="alert" style={styles.error}>{chat.error}</Text>
            <AppButton label="Tentar novamente" secondary onPress={() => { void chat.refresh(); }} />
          </View> : null}
          {chat.view?.turns.length === 0 ? <View style={styles.intro}>
            <Text accessible={false} style={styles.mark}>✦</Text>
            <Text accessibilityRole="header" style={styles.introTitle}>O que você quer escrever hoje?</Text>
            <Text style={styles.introText}>Converse sobre uma cena, explore uma ideia ou peça uma leitura de um trecho.</Text>
            {available ? <View style={styles.suggestions}>{suggestions.map(({ label, prompt }) => (
              <Pressable accessibilityRole="button" key={label} disabled={locked}
                onPress={() => { setQuestion(prompt); composer.current?.focus(); }}
                style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}>
                <Text style={styles.controlText}>{label}</Text>
              </Pressable>))}</View> : null}
          </View> : null}
          {chat.view?.turns.map((turn) => <View key={turn.id} style={styles.turn}>
            <View style={styles.question}>
              <Text style={styles.speaker}>Você</Text>
              <Text selectable style={styles.questionText}>{turn.question}</Text>
            </View>
            <View style={styles.reply}>
              <Text style={styles.speaker}>Lore</Text>
              <Text selectable style={styles.replyText}>{readManuscript(turn.reply).map((span, index) =>
                <Text key={index} style={[span.bold && styles.bold, span.italic && styles.italic]}>{span.text}</Text>)}</Text>
              {turn.sources?.length ? <View style={styles.sources}>
                <Text style={styles.small}>Capítulos consultados</Text>
                {turn.sources.map((source) => <Pressable accessibilityRole="button" key={source.chapterKey}
                  onPress={() => onOpenChapter(source.chapterKey)}
                  style={({ pressed }) => [styles.source, pressed && styles.pressed]}>
                  <Text style={styles.controlText}>Capítulo {source.number} — {source.title}</Text>
                </Pressable>)}
              </View> : null}
            </View>
          </View>)}
          {chat.sending ? <View style={styles.turn}>
            <View style={styles.question}>
              <Text style={styles.speaker}>Você</Text>
              <Text selectable style={styles.questionText}>{chat.sending}</Text>
            </View>
            <View style={styles.reply}>
              <Text style={styles.speaker}>Lore</Text>
              {chat.partial
                ? <Text selectable style={styles.replyText}>{chat.partial}</Text>
                : <Text accessibilityLiveRegion="polite" style={styles.small}>Preparando a resposta…</Text>}
            </View>
          </View> : null}
        </ScrollView>
        {chat.view ? <View style={[styles.composer, wide && styles.composerWide]}>
          {chat.error ? <Text accessibilityRole="alert" style={styles.error}>{chat.error}</Text> : null}
          {!available ? <View style={styles.status}><Text style={styles.small}>O chat está pausado.</Text>
            <Pressable accessibilityRole="button" onPress={() => { void chat.refresh(); }} style={styles.link}><Text style={styles.controlText}>Atualizar</Text></Pressable>
          </View> : null}
          {available && !sufficient && !chat.retry && !creditFlow ? <View style={styles.status}>
            <Text style={styles.small}>Peça créditos ao administrador para começar.</Text>
            <Pressable accessibilityRole="button" onPress={() => { void chat.refresh(); }} style={styles.link}><Text style={styles.controlText}>Atualizar saldo</Text></Pressable>
          </View> : null}
          {!typing ? <View style={styles.options}>
            <View style={styles.searchSetting}>
              <Text style={styles.controlText}>Buscar na obra</Text>
              <Switch accessibilityLabel="Buscar na obra" value={searchWork} onValueChange={setSearchWork}
                disabled={locked} trackColor={{ true: theme.colors.primary }} />
            </View>
            {!wide ? <Pressable accessibilityRole="button" onPress={() => setDialog('context')} style={styles.link}>
              <Text style={styles.controlText}>{contextCount ? 'Contexto (' + contextCount + ')' : 'Anexar contexto'}</Text>
            </Pressable> : <Text style={styles.small}>{contextCount ? contextCount + (contextCount === 1 ? ' item anexado' : ' itens anexados') : 'Sem anexos'}</Text>}
          </View> : null}
          <View style={styles.inputRow}>
            <TextInput ref={composer} accessibilityLabel="Mensagem para o assistente"
              value={question} onChangeText={setQuestion} editable={!locked} maxLength={MAX_CHAT_QUESTION}
              placeholder="Escreva sua pergunta…" placeholderTextColor={theme.colors.textMuted}
              multiline style={styles.input} textAlignVertical="top" />
            <AppButton label={chat.retry ? 'Recuperar' : 'Enviar'}
              style={styles.send} busy={chat.busy} disabled={!canSend} onPress={() => void send()} />
          </View>
          {contextTooLong ? <Text style={styles.error}>O contexto excede o limite.</Text> : !typing ? <Text style={styles.small}>
            {price} {price === 1 ? 'crédito' : 'créditos'} por mensagem. {searchWork
              ? 'Em consultas à obra, a conexão externa recebe a pergunta, os trechos encontrados e seus anexos. Em conversas, recebe também o histórico recente.'
              : 'A conexão externa recebe sua mensagem, os anexos e parte da conversa recente.'}
          </Text> : null}
        </View> : null}
      </View>
      {wide ? <View style={styles.sidebar}>
        <ChatAttachmentFields attachments={attachments} wide locked={locked} />
        {chat.view?.turns.length ? <Pressable accessibilityRole="button" disabled={locked} onPress={clear} style={styles.clearAction}>
          <Text style={[styles.small, locked && styles.disabled]}>Apagar conversa</Text>
        </Pressable> : null}
      </View> : null}
    </View>
    {dialog ? <Modal visible transparent animationType="fade" onRequestClose={() => setDialog(null)}>
      <KeyboardAvoider style={styles.overlay}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <View style={styles.dialogHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{dialog === 'credits' ? 'Extrato de créditos' : 'Contexto da mensagem'}</Text>
            <Pressable accessibilityRole="button" onPress={() => setDialog(null)} style={styles.link}><Text style={styles.controlText}>Fechar</Text></Pressable>
          </View>
          {dialog === 'context' ? <ChatAttachmentFields attachments={attachments} wide={false} locked={locked}>
            {chat.view?.turns.length ? <Pressable accessibilityRole="button" disabled={locked}
              onPress={() => { setDialog(null); clear(); }} style={styles.clearAction}>
              <Text style={[styles.small, locked && styles.disabled]}>Apagar conversa</Text>
            </Pressable> : null}
          </ChatAttachmentFields> : <ChatCreditStatement api={walletApi} />}
        </View>
      </KeyboardAvoider>
    </Modal> : null}
  </View>;
}

const paper = '#FBF8F2';
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: theme.colors.background },
  layout: { flex: 1, minHeight: 0, width: '100%', maxWidth: 1230, alignSelf: 'center' },
  layoutWide: { flexDirection: 'row', padding: 18, gap: 16 },
  conversation: { flex: 1, minHeight: 0, minWidth: 0, backgroundColor: paper },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    paddingHorizontal: 16, paddingVertical: 9, borderBottomWidth: 1, borderColor: theme.colors.border },
  headerWide: { paddingHorizontal: 25, paddingVertical: 11 },
  conversationWide: { borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, overflow: 'hidden' },
  wallet: { minHeight: 48, paddingVertical: 6, paddingHorizontal: 11, borderWidth: 1, borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface, borderRadius: 10, alignItems: 'flex-end', justifyContent: 'center' },
  pressed: { backgroundColor: theme.colors.primarySoft },
  sectionTitle: { flexShrink: 1, fontSize: 23, lineHeight: 29, color: theme.colors.text, fontFamily: theme.font.editorial },
  messagesScroll: { flex: 1, minHeight: 0 },
  messages: { flexGrow: 1, padding: 15, gap: 16, width: '100%', maxWidth: 770, alignSelf: 'center' },
  messagesWide: { paddingHorizontal: 28, paddingVertical: 22 },
  intro: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 12, gap: 9 },
  mark: { color: theme.colors.accent, fontSize: 22, marginBottom: 2 },
  introTitle: { color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 27, lineHeight: 34, textAlign: 'center' },
  introText: { fontSize: 15, lineHeight: 23, color: theme.colors.textMuted, textAlign: 'center', maxWidth: 370 },
  suggestions: { marginTop: 7, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  suggestion: { justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 7, minHeight: 44,
    backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 9 },
  turn: { gap: 11 },
  question: { maxWidth: '88%', alignSelf: 'flex-end', borderRadius: 13, padding: 12, backgroundColor: theme.colors.primarySoft },
  reply: { alignSelf: 'flex-start', width: '100%', borderRadius: 12, padding: 13,
    backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  speaker: { color: theme.colors.primary, fontSize: 13, fontWeight: '700', marginBottom: 5 },
  questionText: { color: theme.colors.text, fontSize: 15, lineHeight: 23 },
  replyText: { color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 17, lineHeight: 27 },
  sources: { marginTop: 9, paddingTop: 8, borderTopWidth: 1, borderColor: theme.colors.border },
  source: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6, borderRadius: 6, alignSelf: 'flex-start' },
  searchSetting: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9, minHeight: 38 },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  composer: { padding: 12, paddingTop: 9, gap: 6, borderTopWidth: 1, borderColor: theme.colors.border, backgroundColor: paper },
  composerWide: { paddingHorizontal: 24, paddingBottom: 15 },
  input: { flex: 1, color: theme.colors.text, backgroundColor: theme.colors.surface, borderColor: theme.colors.border,
    borderWidth: 1, borderRadius: 22, minHeight: 48, maxHeight: 132, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 },
  send: { marginTop: 0, paddingHorizontal: 18, minHeight: 48, borderRadius: 24 },
  small: { color: theme.colors.textMuted, fontSize: 13, lineHeight: 19, flexShrink: 1 },
  status: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  error: { color: theme.colors.danger, fontSize: 13, lineHeight: 19 },
  controlText: { color: theme.colors.primary, fontSize: 13, fontWeight: '700', lineHeight: 19 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  clearAction: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center', alignSelf: 'flex-start' },
  disabled: { opacity: 0.6 },
  sidebar: { width: 305, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: paper, overflow: 'hidden' },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 13, backgroundColor: theme.colors.scrim },
  dialog: { width: '100%', maxWidth: 510, maxHeight: '87%', backgroundColor: paper, borderRadius: 15, overflow: 'hidden' },
  dialogHeader: { paddingHorizontal: 15, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 8,
    justifyContent: 'space-between', borderBottomWidth: 1, borderColor: theme.colors.border },
});
