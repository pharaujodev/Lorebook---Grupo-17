import { Platform } from 'react-native';
import storage from 'expo-sqlite/kv-store';

export type WritingPosition = { projectId: string; chapterId: string };

export function recentWritingKey(userId: string, online: boolean) {
  return `lorebook:recent-writing:${online ? 'online' : 'local'}:${userId}`;
}

export async function readRecentWriting(key: string): Promise<WritingPosition[]> {
  const raw = Platform.OS === 'web' ? window.localStorage.getItem(key) : await storage.getItem(key);
  if (!raw) return [];
  const items: unknown = JSON.parse(raw);
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is WritingPosition => typeof item?.projectId === 'string'
    && item.projectId.length > 0 && typeof item.chapterId === 'string' && item.chapterId.length > 0)
    .map(({ projectId, chapterId }) => ({ projectId, chapterId }));
}

export async function writeRecentWriting(key: string, positions: WritingPosition[]) {
  const value = JSON.stringify(positions);
  if (Platform.OS === 'web') window.localStorage.setItem(key, value);
  else await storage.setItem(key, value);
}
