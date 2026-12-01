import { ContentValidationError, normalizeTitle } from '../validation/contentValidation';

export const planningKinds = ['character', 'note', 'canon'] as const;
export type PlanningKind = typeof planningKinds[number];
export const canonCategories = ['Mundo', 'Local', 'Regra', 'Evento', 'Organização', 'Outro'] as const;
export type CanonCategory = typeof canonCategories[number];

export type PlanningEntry = {
  id: string;
  kind: PlanningKind;
  title: string;
  text: string;
  role?: string;
  age?: string;
  goal?: string;
  conflict?: string;
  category?: CanonCategory;
};

export type PlanningInput = Omit<PlanningEntry, 'id' | 'kind'>;
export type PlanningSelection = { kind: PlanningKind; ids?: readonly string[] };

export interface PlanningStore {
  list(projectId: string, selection?: PlanningSelection): Promise<PlanningEntry[]>;
  save(projectId: string, kind: PlanningKind, input: PlanningInput, id?: string): Promise<void>;
  remove(projectId: string, kind: PlanningKind, id: string): Promise<void>;
}

const characterFields = ['role', 'age', 'goal', 'conflict'] as const;

function clean(value: string | undefined): string {
  if (value?.includes('\0')) throw new ContentValidationError('Remova caracteres nulos do texto.');
  return value?.trim() ?? '';
}

export function validatePlanningInput(kind: PlanningKind, input: PlanningInput): PlanningInput {
  const title = normalizeTitle(clean(input.title));
  const text = clean(input.text);
  if (kind === 'canon') {
    if (!input.category || !canonCategories.includes(input.category)) {
      throw new ContentValidationError('Escolha uma categoria para a Bíblia da obra.');
    }
    return { title, text, category: input.category };
  }
  if (kind === 'character') {
    return { title, text, role: clean(input.role), age: clean(input.age), goal: clean(input.goal), conflict: clean(input.conflict) };
  }
  return { title, text };
}

export function isPlanningEntry(value: unknown): value is PlanningEntry {
  if (typeof value !== 'object' || !value) return false;
  const row = value as Partial<PlanningEntry>;
  return typeof row.id === 'string' && !!row.id && typeof row.title === 'string' && typeof row.text === 'string'
    && row.kind !== undefined && planningKinds.includes(row.kind)
    && (row.kind !== 'canon' || row.category !== undefined && canonCategories.includes(row.category))
    && (row.kind !== 'character' || characterFields.every((field) => row[field] == null || typeof row[field] === 'string'));
}

export function selectPlanning(entries: readonly PlanningEntry[], selection: PlanningSelection) {
  const ids = selection.ids && new Set(selection.ids);
  return entries.filter((entry) => entry.kind === selection.kind && (!ids || ids.has(entry.id)));
}

export function decodePlanning(value: string): PlanningEntry[] {
  const rows: unknown = JSON.parse(value);
  if (!Array.isArray(rows) || !rows.every(isPlanningEntry)) {
    throw new ContentValidationError('Não foi possível ler os dados de planejamento.');
  }
  return rows;
}
