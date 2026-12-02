import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { AuthUser } from '../../domain/auth/authTypes';
import { decodePlanning, selectPlanning, validatePlanningInput, type PlanningEntry, type PlanningInput,
  type PlanningKind, type PlanningSelection, type PlanningStore } from '../../domain/planning/planning';
import { ContentValidationError } from '../../domain/validation/contentValidation';
import { inTransaction } from '../../infrastructure/database/transactions';
import { getProjectForUser } from './contentRepository';

export function createPlanningStore(db: SQLiteDatabase, actor: AuthUser | null): PlanningStore {
  async function read(projectId: string) {
    const project = await getProjectForUser(db, projectId, actor);
    const row = await db.getFirstAsync<{ planning: string }>(
      'SELECT planning FROM projects WHERE id = ? AND owner_user_id = ?', project.id, project.ownerUserId);
    if (!row) throw new ContentValidationError('Esta obra não está disponível.');
    return decodePlanning(row.planning);
  }

  function change(projectId: string, apply: (entries: PlanningEntry[]) => PlanningEntry[]) {
    return inTransaction(db, async () => {
      const entries = apply(await read(projectId));
      await db.runAsync('UPDATE projects SET planning = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?',
        JSON.stringify(entries), new Date().toISOString(), projectId, actor!.id);
    });
  }

  return {
    async list(projectId: string, selection?: PlanningSelection) {
      const entries = await read(projectId);
      return selection ? selectPlanning(entries, selection) : entries;
    },
    save(projectId: string, kind: PlanningKind, input: PlanningInput, id?: string) {
      return change(projectId, (entries) => {
        const normalized = validatePlanningInput(kind, input);
        if (id && !entries.some((entry) => entry.id === id && entry.kind === kind)) {
          throw new ContentValidationError('Este registro não está mais disponível.');
        }
        const record: PlanningEntry = { ...normalized, id: id ?? randomUUID(), kind };
        return [record, ...entries.filter((entry) => entry.id !== record.id)];
      });
    },
    remove(projectId: string, kind: PlanningKind, id: string) {
      return change(projectId, (entries) => entries.filter((entry) => entry.id !== id || entry.kind !== kind));
    },
  };
}

