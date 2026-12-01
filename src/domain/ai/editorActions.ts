import type { ManuscriptSelection } from '../writing/manuscriptFormat';

export type EditorActionId = 'rewrite' | 'continue' | 'improve-dialogue' | 'intensify-emotion';

export type EditorActionDefinition = {
  id: EditorActionId;
  label: string;
  hint: string;
  /** Preço exibido ao autor; o servidor é quem cobra. */
  price: number;
  needsSelection: boolean;
};

export const editorActions: readonly EditorActionDefinition[] = [
  { id: 'rewrite', label: 'Reescrever trecho', hint: 'Mais fluidez e precisão, mesmo conteúdo', price: 1, needsSelection: true },
  { id: 'continue', label: 'Continuar daqui', hint: 'Um ou dois parágrafos a partir do cursor', price: 2, needsSelection: false },
  { id: 'improve-dialogue', label: 'Melhorar diálogo', hint: 'Falas mais naturais e com subtexto', price: 1, needsSelection: true },
  { id: 'intensify-emotion', label: 'Intensificar emoção', hint: 'Sensações e reações, sem melodrama', price: 1, needsSelection: true },
];

/** Mesmos limites validados pelo backend. */
export const EDITOR_LIMITS = { selection: 3000, before: 3000, after: 1500, instruction: 300, chapterTitle: 80 } as const;
const ANCHOR = 200;

export type EditorActionInput = {
  requestId: string;
  action: EditorActionId;
  chapterTitle: string;
  before: string;
  selection: string;
  after: string;
  instruction: string;
};

/** Pedido sem identificador: cada envio (inclusive "Outra versão") recebe um requestId novo. */
export type EditorActionDraft = Omit<EditorActionInput, 'requestId'>;

export type EditorActionResult = { suggestion: string; balance: number; price: number };

/** Onde a sugestão vai entrar e um retrato do texto em volta, para detectar se o autor mexeu nele. */
export type EditorTarget = { start: number; end: number; original: string; anchorBefore: string; anchorAfter: string };

export interface EditorActionApi {
  runEditorAction(projectId: string, input: EditorActionInput): Promise<EditorActionResult>;
}

export class EditorActionError extends Error {}

export function editorAction(id: EditorActionId): EditorActionDefinition {
  const action = editorActions.find((candidate) => candidate.id === id);
  if (!action) throw new EditorActionError('Ação de IA desconhecida.');
  return action;
}

/** Rótulo usado no extrato de créditos. */
export function editorActionLabel(id: string | null | undefined): string | null {
  return editorActions.find((action) => action.id === id)?.label ?? null;
}

/**
 * Recorta do capítulo só o necessário para a ação: o trecho selecionado e uma janela antes e depois.
 * "Continuar" ignora a seleção e escreve a partir do fim dela (ou do cursor).
 */
export function prepareEditorAction(content: string, selection: ManuscriptSelection, id: EditorActionId,
  instruction: string, chapterTitle: string): { draft: EditorActionDraft; target: EditorTarget } {
  const action = editorAction(id);
  const low = clamp(Math.min(selection.start, selection.end), content.length);
  const high = clamp(Math.max(selection.start, selection.end), content.length);
  const start = action.needsSelection ? low : high;
  const end = high;
  const selected = content.slice(start, end);
  const cleanInstruction = instruction.trim();
  if (action.needsSelection && !selected.trim()) throw new EditorActionError('Selecione um trecho do capítulo para esta ação.');
  if (selected.length > EDITOR_LIMITS.selection) throw new EditorActionError('Selecione no máximo 3.000 caracteres.');
  if (cleanInstruction.length > EDITOR_LIMITS.instruction) throw new EditorActionError('A instrução pode ter até 300 caracteres.');
  const before = content.slice(Math.max(0, start - EDITOR_LIMITS.before), start);
  if (!before.trim() && !selected.trim()) throw new EditorActionError('Escreva ou selecione um trecho antes de pedir à IA.');
  return {
    draft: {
      action: id, chapterTitle: chapterTitle.trim().slice(0, EDITOR_LIMITS.chapterTitle), before,
      selection: selected, after: content.slice(end, end + EDITOR_LIMITS.after), instruction: cleanInstruction,
    },
    target: {
      start, end, original: selected,
      anchorBefore: content.slice(Math.max(0, start - ANCHOR), start), anchorAfter: content.slice(end, end + ANCHOR),
    },
  };
}

/**
 * Coloca a sugestão no lugar do trecho (ou no cursor, para "Continuar") e devolve a seleção do texto novo.
 * Recusa se o trecho ou o texto ao redor mudou desde o pedido.
 */
export function applyEditorSuggestion(content: string, target: EditorTarget, suggestion: string,
  id: EditorActionId): { content: string; selection: ManuscriptSelection } {
  const unchanged = content.slice(target.start, target.end) === target.original
    && content.slice(target.start - target.anchorBefore.length, target.start) === target.anchorBefore
    && content.slice(target.end, target.end + target.anchorAfter.length) === target.anchorAfter;
  if (!unchanged) throw new EditorActionError('O trecho mudou enquanto a IA escrevia. Peça uma nova sugestão.');
  const text = suggestion.trim();
  if (!text) throw new EditorActionError('A sugestão está vazia.');
  const before = content.slice(0, target.start);
  const after = content.slice(target.end);
  const prefix = id === 'continue' ? paragraphBreak(before, 'before') : '';
  const suffix = id === 'continue' ? paragraphBreak(after, 'after') : '';
  const start = target.start + prefix.length;
  return { content: before + prefix + text + suffix + after, selection: { start, end: start + text.length } };
}

/** Texto continuado entra como parágrafo próprio, sem duplicar quebras que já existem. */
function paragraphBreak(text: string, side: 'before' | 'after'): string {
  if (!text.trim()) return '';
  const edge = side === 'before' ? text.match(/\n*$/)?.[0].length ?? 0 : text.match(/^\n*/)?.[0].length ?? 0;
  return '\n'.repeat(Math.max(0, 2 - edge));
}

function clamp(value: number, max: number): number {
  return Math.max(0, Math.min(Number.isFinite(value) ? value : 0, max));
}
