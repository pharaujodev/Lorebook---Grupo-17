import type { PlanningEntry } from '../planning/planning';
import type { EditorActionApi } from './editorActions';
import type { CreditUsageSummary } from '../credits/creditUsage';

export const CHAT_PRICE = 1;
export const MAX_CHAT_QUESTION = 1600;
export const MAX_CHAT_CONTEXT = 6000;

export type ChatSource = { chapterKey: string; number: number; title: string };
export type ChatTurn = { id: string; question: string; reply: string; createdAt: string; sources?: ChatSource[] };
export type ChatView = { turns: ChatTurn[]; balance: number; price: number; available: boolean };
export type ChatInput = { requestId: string; question: string; context: string; searchWork?: boolean };
export type CreditEntry = {
  id: string;
  kind: 'GRANT' | 'RESERVED' | 'CHARGED' | 'REFUNDED';
  credits: number;
  createdAt: string;
  reason?: string | null;
  source?: 'ADMIN' | 'WELCOME' | 'PURCHASE' | null;
  grantedBy?: string | null;
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  failure?: string | null;
  /** Ação do editor que gerou a cobrança; ausente para o chat. */
  action?: string | null;
};
export type CreditWallet = { balance: number; entries: CreditEntry[] };
export type AiModelOption = { id: string; label: string };
export type AiIntegration = {
  enabled: boolean;
  configured: boolean;
  model: string;
  requestLimit: number;
  recentRequests: number;
  endpoint: string | null;
  connectionEditingAvailable: boolean;
  localAvailable: boolean;
  serverModels: AiModelOption[];
};
export type AiSettingsUpdate = { enabled?: boolean; endpoint?: string; key?: string; model?: string; requestLimit?: number };
export type CreditGrant = { id: string; credits: number; reason: string };

export interface WorkChatApi {
  view(projectId: string, signal?: AbortSignal): Promise<ChatView>;
  send(projectId: string, input: ChatInput, onText?: (text: string) => void): Promise<ChatView>;
  clear(projectId: string): Promise<ChatView>;
}

export interface CreditWalletApi {
  wallet(signal?: AbortSignal): Promise<CreditWallet>;
  /** Consumo dos últimos 7 dias, para o gráfico do extrato. */
  usageSummary(signal?: AbortSignal): Promise<CreditUsageSummary>;
}

export interface AiAdminApi {
  userCredits(userId: string, signal?: AbortSignal): Promise<CreditWallet>;
  grant(userId: string, grant: CreditGrant): Promise<CreditWallet>;
  integration(signal?: AbortSignal): Promise<AiIntegration>;
  updateIntegration(update: AiSettingsUpdate): Promise<AiIntegration>;
  discoverModels(endpoint: string, key?: string): Promise<string[]>;
}

export type AiApi = WorkChatApi & CreditWalletApi & AiAdminApi & EditorActionApi;

export function planningContext(entry: PlanningEntry) {
  const fields = entry.kind === 'character'
    ? [entry.role && 'Papel: ' + entry.role, entry.age && 'Idade: ' + entry.age,
      entry.goal && 'Objetivo: ' + entry.goal, entry.conflict && 'Conflito: ' + entry.conflict]
    : [entry.category];
  return [entry.title, ...fields.filter(Boolean), entry.text].filter(Boolean).join('\n');
}
