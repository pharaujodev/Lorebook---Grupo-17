import { useCallback, useRef, useState } from 'react';
import { chapterExportFile, workExportFile, type ExportFile } from '../../domain/writing/chapterExport';
import { shareTextFile } from '../../infrastructure/sharing/shareTextFile';
import { useFeedback } from '../contexts/FeedbackContext';

type ExportChapter = { number: number; title: string; content: string };

/** Exporta um capítulo ou a obra inteira como .txt e abre o compartilhamento do aparelho. */
export function useTextExport() {
  const { notify } = useFeedback();
  const [exporting, setExporting] = useState(false);
  const running = useRef(false);

  const share = useCallback(async (file: ExportFile, dialogTitle: string) => {
    if (running.current) return;
    running.current = true;
    setExporting(true);
    try {
      const result = await shareTextFile(file, dialogTitle);
      if (result === 'downloaded') notify(`Arquivo ${file.fileName} baixado.`);
    } catch (failure) {
      notify(failure instanceof Error && failure.message ? failure.message : 'Não foi possível exportar o texto.');
    } finally {
      running.current = false;
      setExporting(false);
    }
  }, [notify]);

  const shareChapter = useCallback((projectTitle: string, chapter: ExportChapter) =>
    share(chapterExportFile(projectTitle, chapter), 'Compartilhar capítulo'), [share]);

  const shareWork = useCallback((projectTitle: string, chapters: readonly ExportChapter[]) => {
    if (chapters.length === 0) {
      notify('A obra ainda não tem capítulos para exportar.');
      return Promise.resolve();
    }
    return share(workExportFile(projectTitle, chapters), 'Compartilhar obra');
  }, [share, notify]);

  return { exporting, shareChapter, shareWork };
}
