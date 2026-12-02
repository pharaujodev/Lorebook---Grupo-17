import { useCallback, useEffect, useRef, useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { CHAT_PRICE, type ChatInput, type ChatView, type WorkChatApi } from '../../domain/ai/workChat';
import { useInsufficientCredits } from './useInsufficientCredits';
import { OnlineApiProblem } from '../../infrastructure/api/onlineApi';

export function useWorkChat(api: WorkChatApi, projectId: string) {
  const { beforeAction, afterBalanceError, purchaseRevision } = useInsufficientCredits();
  const [view, setView] = useState<ChatView | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState('');
  const [partial, setPartial] = useState('');
  const [retry, setRetry] = useState<ChatInput | null>(null);
  const request = useRef(false);
  const loadSequence = useRef(0);

  const refresh = useCallback(async (signal?: AbortSignal): Promise<ChatView | null> => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError('');
    try {
      const result = await api.view(projectId, signal);
      if (sequence === loadSequence.current && !signal?.aborted) setView(result);
      return result;
    } catch (failure) {
      if (sequence === loadSequence.current && !signal?.aborted) {
        setError(failure instanceof Error ? failure.message : 'Não foi possível abrir o chat.');
      }
      return null;
    } finally {
      if (sequence === loadSequence.current && !signal?.aborted) setLoading(false);
    }
  }, [api, projectId]);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh, purchaseRevision]);

  async function send(question: string, context: string, searchWork: boolean): Promise<boolean> {
    if (request.current) return false;
    const need = { action: 'Enviar mensagem', cost: view?.price ?? CHAT_PRICE, balance: view?.balance ?? null };
    if (!retry && beforeAction(need)) return false;
    const input = retry ?? { requestId: randomUUID(), question, context, searchWork };
    request.current = true;
    loadSequence.current++;
    setLoading(false);
    setSending(input.question);
    setPartial('');
    setBusy(true);
    setError('');
    let preview = '';
    let frame: number | undefined;
    try {
      const result = await api.send(projectId, input, (text) => {
        preview += text;
        frame ??= requestAnimationFrame(() => {
          frame = undefined;
          setPartial(preview);
        });
      });
      if (!result.turns.some((turn) => turn.id === input.requestId)) {
        setView(result);
        setRetry(null);
        setError('A resposta anterior já foi processada e não está mais no histórico.');
        return false;
      }
      setView(result);
      setRetry(null);
      return true;
    } catch (failure) {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      setPartial('');
      setSending('');
      if (await afterBalanceError(failure, need, async () => (await refresh())?.balance ?? null)) {
        setRetry(null);
        return false;
      }
      const inProgress = failure instanceof OnlineApiProblem && failure.code === 'IN_PROGRESS';
      const ambiguous = !(failure instanceof OnlineApiProblem);
      if (inProgress || ambiguous) setRetry(input);
      else {
        setRetry(null);
        await refresh();
      }
      setError(ambiguous ? 'A conexão foi interrompida. Tente recuperar a mesma solicitação.' :
        failure instanceof Error ? failure.message : 'Não foi possível enviar.');
      return false;
    } finally {
      if (frame !== undefined) cancelAnimationFrame(frame);
      request.current = false;
      setPartial('');
      setSending('');
      setBusy(false);
    }
  }

  async function clear() {
    if (request.current) return;
    request.current = true;
    setBusy(true);
    try {
      setView(await api.clear(projectId));
      setError('');
    } finally {
      request.current = false;
      setBusy(false);
    }
  }

  return { view, loading, busy, sending, partial, error, retry, refresh, send, clear };
}
