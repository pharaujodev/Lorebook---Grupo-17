import type { SQLiteDatabase } from 'expo-sqlite';
import type { AuthUser } from '../../domain/auth/authTypes';
import type { ContentStore } from '../../domain/types/contentStore';
import * as content from './contentRepository';

export function createLocalContentStore(db: SQLiteDatabase, user: AuthUser | null, autoSync = false): ContentStore {
  return {
    listProjects: () => content.listProjects(db, user),
    getProject: (id) => content.getProjectForUser(db, id, user),
    createProject: (input) => content.createProject(db, user, input, autoSync ? user?.id : undefined),
    updateProject: (id, input) => content.updateProject(db, user, id, input),
    deleteProject: (id) => content.deleteProject(db, user, id),
    listChapters: (id) => content.listChapters(db, id, user),
    createChapter: (id, title) => content.createChapter(db, id, title, user),
    saveChapter: (projectId, chapterId, draft) => content.saveChapter(db, projectId, chapterId, draft, user),
    deleteChapter: (projectId, chapterId) => content.deleteChapter(db, projectId, chapterId, user),
  };
}
