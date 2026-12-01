import { useCallback, useEffect, useRef, useState } from 'react';
import { readRecentWriting, recentWritingKey, writeRecentWriting, type WritingPosition } from '../../infrastructure/preferences/recentWriting';

export function useRecentWriting(userId: string, online: boolean) {
  const key = recentWritingKey(userId, online);
  const [positions, setPositions] = useState<WritingPosition[]>([]);
  const current = useRef<WritingPosition[]>([]);
  const activeKey = useRef<string | null>(null);
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    activeKey.current = key;
    current.current = [];
    setPositions([]);
    queue.current = readRecentWriting(key).catch(() => []).then((saved) => {
      if (!cancelled) {
        current.current = saved;
        setPositions(saved);
      }
    });
    return () => { cancelled = true; activeKey.current = null; };
  }, [key]);

  const update = useCallback((revise: (saved: WritingPosition[]) => WritingPosition[]) => {
    queue.current = queue.current.then(async () => {
      if (activeKey.current !== key) return;
      const next = revise(current.current);
      if (next === current.current) return;
      current.current = next;
      setPositions(next);
      await writeRecentWriting(key, next);
    }).catch(() => {});
  }, [key]);

  const remember = useCallback((projectId: string, chapterId: string) => {
    update((saved) => {
      const first = saved[0];
      if (first?.projectId === projectId && first.chapterId === chapterId) return saved;
      return [{ projectId, chapterId }, ...saved.filter((item) => item.projectId !== projectId)];
    });
  }, [update]);

  const forget = useCallback((projectId: string, chapterId?: string) => {
    update((saved) => saved.filter((item) => item.projectId !== projectId || (chapterId !== undefined && item.chapterId !== chapterId)));
  }, [update]);

  return { positions, remember, forget };
}
