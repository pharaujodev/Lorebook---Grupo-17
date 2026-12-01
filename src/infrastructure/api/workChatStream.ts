import { fetch } from 'expo/fetch';
import type { ChatInput, ChatView } from '../../domain/ai/workChat';
import { OnlineApiProblem, OnlineNetworkError, rejectOnlineResponse, type OnlineApiConfig, type OnlineSession } from './onlineApi';

type Frame =
  | { type: 'delta'; text: string }
  | { type: 'result'; view: ChatView }
  | { type: 'error'; code: string; message: string };

export async function requestWorkChatStream(config: OnlineApiConfig, session: OnlineSession, path: string,
  input: ChatInput, signal: AbortSignal, onText: (text: string) => void): Promise<ChatView> {
  const response = await fetch(config.apiUrl + path, {
    method: 'POST',
    headers: {
      Accept: 'text/event-stream',
      Authorization: `Bearer ${session.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
    signal,
  });
  if (!response.ok) await rejectOnlineResponse(response, path);

  const reader = response.body?.getReader();
  if (!reader) throw disconnected();
  const decoder = new TextDecoder();
  let pending = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) throw disconnected();
      pending += decoder.decode(value, { stream: true });
      let boundary = pending.indexOf('\n\n');
      while (boundary !== -1) {
        const event = pending.slice(0, boundary);
        if (!event.startsWith('data: ')) throw disconnected();
        const frame = JSON.parse(event.slice(6)) as Frame;
        switch (frame.type) {
          case 'delta': onText(frame.text); break;
          case 'result': return frame.view;
          case 'error': throw new OnlineApiProblem(frame.code, frame.message);
          default: throw disconnected();
        }
        pending = pending.slice(boundary + 2);
        boundary = pending.indexOf('\n\n');
      }
    }
  } finally {
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

function disconnected() {
  return new OnlineNetworkError('A conexão com o chat foi interrompida.');
}
