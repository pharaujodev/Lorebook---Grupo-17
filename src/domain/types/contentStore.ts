import type { Chapter, Project } from './content';
import type { ChapterDraft } from '../validation/chapterDraft';
import type { ProjectInput } from '../validation/contentValidation';

export type ChapterVersion = { expectedRevision: number; operationId: string };
export type ChapterSave = number | { chapter: Chapter; original: Chapter | null };

export interface ContentStore {
  listProjects(): Promise<Project[]>;
  getProject(id: string): Promise<Project>;
  createProject(input: ProjectInput): Promise<Project>;
  updateProject(id: string, input: ProjectInput): Promise<Project>;
  deleteProject(id: string): Promise<void>;
  listChapters(projectId: string): Promise<Chapter[]>;
  createChapter(projectId: string, title: string): Promise<Chapter>;
  saveChapter(projectId: string, chapterId: string, draft: ChapterDraft, version?: ChapterVersion): Promise<ChapterSave>;
  deleteChapter(projectId: string, chapterId: string): Promise<void>;
}
