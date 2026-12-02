import type { PlanningEntry } from '../planning/planning';
import type { ChapterStatus } from '../types/content';

export type SyncChapter = { key: string; number: number; title: string; status: ChapterStatus; content: string };
export type SyncManuscript = { title: string; genre: string; chapters: SyncChapter[]; planning?: PlanningEntry[] };
export type SyncSnapshot = { revision: number; manuscript: SyncManuscript | null };
export type SyncChange = { operationId: string; baseRevision: number; manuscript: SyncManuscript | null };
export type SyncReceipt = {
  projectId: string; revision: number; deleted: boolean; conflict: boolean;
  copyId: string | null; copyRevision: number | null;
};

export type SyncLink = {
  localId: string; accountId: string; remoteId: string; revision: number;
  generation: number; cleanGeneration: number; pending: string | null;
};

export function isSyncPending(link: SyncLink) {
  return link.generation !== link.cleanGeneration || link.pending !== null || link.revision === 0;
}

export function conflictTitle(title: string) {
  const suffix = ' (conflito)';
  if (title.endsWith(suffix)) return title;
  const shortened = title.slice(0, 80 - suffix.length).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
  return shortened + suffix;
}
