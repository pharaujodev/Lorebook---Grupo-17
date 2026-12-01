import type { SQLiteDatabase } from 'expo-sqlite';
import type { AuthUser, LoginInput } from '../../domain/auth/authTypes';
import { conflictTitle, isSyncPending } from '../../domain/sync/projectSync';
import { createPlanningStore } from '../../data/repositories/planningRepository';
import { authenticateUser } from '../../data/repositories/authRepository';
import { getProjectForUser, listChapters, listProjects } from '../../data/repositories/contentRepository';
import { createSyncRepository } from '../../data/repositories/syncRepository';

export async function openLegacyLibrary(legacy: SQLiteDatabase, input: LoginInput) {
  const user = await authenticateUser(legacy, input);
  const projects = await listProjects(legacy, user);
  return { user, projects };
}

export async function migrateLegacyProject(legacy: SQLiteDatabase, target: SQLiteDatabase, source: AuthUser, owner: AuthUser,
  projectId: string, onlineIds: Set<string>) {
  const project = await getProjectForUser(legacy, projectId, source);
  const chapters = await listChapters(legacy, project.id, source);
  const oldLink = (await createSyncRepository(legacy, source).links()).find(({ localId }) => localId === project.id);
  const sameRemote = oldLink?.accountId === owner.id && onlineIds.has(oldLink.remoteId);
  const pending = oldLink && isSyncPending(oldLink);
  const planning = await createPlanningStore(legacy, source).list(project.id);
  const copy = sameRemote && !pending && planning.length === 0 ? null : {
    title: sameRemote ? conflictTitle(project.title) : project.title,
    genre: project.genre,
    planning,
    chapters: chapters.map(({ id, number, title, status, content }) => ({ key: id, number, title, status, content })),
  };
  return { copied: await createSyncRepository(target, owner).copyLegacy(project.id, copy),
    alreadyOnline: copy === null };
}
