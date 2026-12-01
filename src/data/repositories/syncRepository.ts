import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { AuthUser } from '../../domain/auth/authTypes';
import { conflictTitle, type SyncChange, type SyncChapter, type SyncLink,
  type SyncManuscript, type SyncReceipt, type SyncSnapshot } from '../../domain/sync/projectSync';
import { decodePlanning } from '../../domain/planning/planning';
import { countWords } from '../../domain/validation/chapterDraft';
import { ContentValidationError } from '../../domain/validation/contentValidation';
import { inTransaction } from '../../infrastructure/database/transactions';
import { requireActiveUser } from './authRepository';
import { getProjectForUser } from './contentRepository';

type Pending = { generation: number; change: SyncChange };
export type SyncApply = { changed: boolean; conflict: boolean };

const linksSql = `SELECT local_id AS localId, account_id AS accountId, remote_id AS remoteId,
    revision, generation, clean_generation AS cleanGeneration, pending FROM sync_links WHERE owner_id = ?`;

export function createSyncRepository(db: SQLiteDatabase, actor: AuthUser) {
  const find = (id: string) => db.getFirstAsync<SyncLink>(linksSql + ' AND local_id = ?', actor.id, id);
  const drop = (id: string) => db.runAsync('DELETE FROM sync_links WHERE owner_id = ? AND local_id = ?', actor.id, id);

  async function manuscript(id: string): Promise<SyncManuscript | null> {
    const project = await db.getFirstAsync<{ title: string; genre: string; planning: string }>(
      'SELECT title, genre, planning FROM projects WHERE id = ? AND owner_user_id = ?', id, actor.id);
    if (!project) return null;
    const chapters = await db.getAllAsync<SyncChapter>(`
        SELECT COALESCE(sync_key, id) AS key, number, title, status, content FROM chapters WHERE project_id = ? ORDER BY number
      `, id);
    const { title, genre, planning } = project;
    const entries = decodePlanning(planning);
    return { title, genre, chapters: chapters.map((chapter) => ({ ...chapter })), planning: entries };
  }

  async function replace(id: string, snapshot: SyncManuscript) {
    const now = new Date().toISOString();
    const planning = snapshot.planning === undefined ? null : JSON.stringify(snapshot.planning);
    const write = await db.runAsync(`
      INSERT INTO projects (id, title, genre, owner_user_id, updated_at, planning) VALUES (?, ?, ?, ?, ?, COALESCE(?, '[]'))
      ON CONFLICT(id) DO UPDATE SET title = excluded.title, genre = excluded.genre, updated_at = excluded.updated_at,
        planning = COALESCE(?, projects.planning)
      WHERE projects.owner_user_id = excluded.owner_user_id
    `, id, snapshot.title, snapshot.genre, actor.id, now, planning, planning);
    if (write.changes !== 1) throw new ContentValidationError('Esta obra pertence a outra conta local.');
    const existing = await db.getAllAsync<{ id: string; key: string }>(
      'SELECT id, COALESCE(sync_key, id) AS key FROM chapters WHERE project_id = ?', id);
    const ids = new Map(existing.map((row) => [row.key, row.id]));
    await db.runAsync('DELETE FROM chapters WHERE project_id = ?', id);
    for (const chapter of snapshot.chapters) {
      await db.runAsync(`
        INSERT INTO chapters (id, project_id, number, title, status, words, content, updated_at, sync_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, ids.get(chapter.key) ?? randomUUID(), id, chapter.number, chapter.title, chapter.status,
      countWords(chapter.content), chapter.content, now, chapter.key);
    }
  }

  return {
    waitForWrites: () => inTransaction(db, async () => {}),

    async links() {
      await requireActiveUser(db, actor);
      return db.getAllAsync<SyncLink>(linksSql, actor.id);
    },

    link(localId: string, accountId: string) {
      return inTransaction(db, async () => {
        await getProjectForUser(db, localId, actor);
        if (await find(localId)) throw new ContentValidationError('Esta obra já está vinculada.');
        await db.runAsync(`
          INSERT INTO sync_links (local_id, owner_id, account_id, remote_id, generation)
          VALUES (?, ?, ?, ?, 1)
        `, localId, actor.id, accountId, randomUUID());
      });
    },

    import(accountId: string, remoteId: string, snapshot: SyncSnapshot, skipExisting = false) {
      return inTransaction(db, async () => {
        await requireActiveUser(db, actor);
        if (!snapshot.manuscript) throw new ContentValidationError('Esta obra online foi excluída.');
        const existing = await db.getFirstAsync<{ id: string }>(`
          SELECT local_id AS id FROM sync_links WHERE owner_id = ? AND account_id = ? AND remote_id = ?
        `, actor.id, accountId, remoteId);
        if (existing) {
          if (skipExisting) return false;
          throw new ContentValidationError('Esta obra já está vinculada neste acervo.');
        }
        const id = randomUUID();
        await replace(id, snapshot.manuscript);
        await db.runAsync(`
          INSERT INTO sync_links (local_id, owner_id, account_id, remote_id, revision) VALUES (?, ?, ?, ?, ?)
        `, id, actor.id, accountId, remoteId, snapshot.revision);
        return true;
      });
    },

    copyLegacy(sourceId: string, snapshot: SyncManuscript | null) {
      return inTransaction(db, async () => {
        await requireActiveUser(db, actor);
        const marker = await db.runAsync(`
          INSERT OR IGNORE INTO imported_legacy_projects (owner_id, source_id) VALUES (?, ?)
        `, actor.id, sourceId);
        if (!marker.changes || !snapshot) return false;
        const id = randomUUID();
        await replace(id, snapshot);
        await db.runAsync(`
          INSERT INTO sync_links (local_id, owner_id, account_id, remote_id, generation) VALUES (?, ?, ?, ?, 1)
        `, id, actor.id, actor.id, id);
        return true;
      });
    },

    prepare(candidate: SyncLink): Promise<Pending | null> {
      return inTransaction(db, async () => {
        await requireActiveUser(db, actor);
        const link = await find(candidate.localId);
        if (!link || link.accountId !== candidate.accountId || link.remoteId !== candidate.remoteId
          || link.generation === link.cleanGeneration) return null;
        if (link.pending) return JSON.parse(link.pending) as Pending;
        const snapshot = await manuscript(link.localId);
        if (!snapshot && link.revision === 0) {
          // Criada e excluída antes do primeiro envio.
          await drop(link.localId);
          return null;
        }
        const pending = { generation: link.generation,
          change: { operationId: randomUUID(), baseRevision: link.revision, manuscript: snapshot } };
        await db.runAsync('UPDATE sync_links SET pending = ? WHERE local_id = ? AND owner_id = ?',
          JSON.stringify(pending), link.localId, actor.id);
        return pending;
      });
    },

    acknowledge(candidate: SyncLink, pending: Pending, reply: SyncReceipt): Promise<SyncApply> {
      return inTransaction(db, async () => {
        await requireActiveUser(db, actor);
        const link = await find(candidate.localId);
        if (!link || link.remoteId !== reply.projectId || link.accountId !== candidate.accountId
          || link.pending !== JSON.stringify(pending)) return { changed: false, conflict: false };
        if (reply.copyId && reply.copyRevision !== null) {
          const current = await manuscript(link.localId);
          let clean = pending.generation;
          if (current) {
            const title = conflictTitle(current.title);
            if (title !== current.title) {
              await db.runAsync('UPDATE projects SET title = ? WHERE id = ? AND owner_user_id = ?', title, link.localId, actor.id);
              if (link.generation === pending.generation) clean++;
            }
          }
          await db.runAsync(`
            UPDATE sync_links SET remote_id = ?, revision = ?, clean_generation = ?, pending = NULL
            WHERE owner_id = ? AND local_id = ?
          `, reply.copyId, reply.copyRevision, clean, actor.id, link.localId);
          if (!reply.deleted) {
            await db.runAsync(`
              INSERT INTO sync_links (local_id, owner_id, account_id, remote_id) VALUES (?, ?, ?, ?)
            `, randomUUID(), actor.id, link.accountId, link.remoteId);
          }
          return { changed: true, conflict: true };
        }
        if (reply.deleted && link.generation === pending.generation) {
          await drop(link.localId);
        } else {
          await db.runAsync(`
            UPDATE sync_links SET revision = ?, clean_generation = ?, pending = NULL WHERE owner_id = ? AND local_id = ?
          `, reply.conflict ? 0 : reply.revision, pending.generation, actor.id, link.localId);
        }
        return { changed: false, conflict: reply.conflict };
      });
    },

    pull(candidate: SyncLink, incoming: SyncSnapshot, canApply: () => boolean) {
      return inTransaction(db, async () => {
        await requireActiveUser(db, actor);
        const current = await find(candidate.localId);
        if (!current || current.accountId !== candidate.accountId || current.remoteId !== candidate.remoteId
          || current.revision !== candidate.revision || current.pending
          || current.generation !== current.cleanGeneration || !canApply()) return false;
        if (incoming.manuscript) {
          await replace(current.localId, incoming.manuscript);
          await db.runAsync(`
            UPDATE sync_links SET revision = ?, clean_generation = generation WHERE owner_id = ? AND local_id = ?
          `, incoming.revision, actor.id, current.localId);
        } else {
          await db.runAsync('DELETE FROM chapters WHERE project_id = ? AND EXISTS (SELECT 1 FROM projects WHERE id = ? AND owner_user_id = ?)',
            current.localId, current.localId, actor.id);
          await db.runAsync('DELETE FROM projects WHERE owner_user_id = ? AND id = ?', actor.id, current.localId);
          await drop(current.localId);
        }
        return true;
      });
    },

    reject(candidate: SyncLink, pending: Pending) {
      return inTransaction(db, async () => {
        await requireActiveUser(db, actor);
        await db.runAsync('UPDATE sync_links SET pending = NULL WHERE owner_id = ? AND local_id = ? AND pending = ?',
          actor.id, candidate.localId, JSON.stringify(pending));
      });
    },
  };
}

export type SyncRepository = ReturnType<typeof createSyncRepository>;
