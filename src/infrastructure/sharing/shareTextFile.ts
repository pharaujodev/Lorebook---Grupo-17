import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { ExportFile } from '../../domain/writing/chapterExport';

export type ShareResult = 'shared' | 'downloaded';

/**
 * Android e iOS: grava o texto num arquivo temporário do app e abre a folha de compartilhamento
 * do sistema (WhatsApp, Drive, e-mail, salvar em arquivos...).
 */
export async function shareTextFile(file: ExportFile, dialogTitle: string): Promise<ShareResult> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('O compartilhamento de arquivos não está disponível neste aparelho.');
  }
  const target = new File(Paths.cache, file.fileName);
  target.create({ overwrite: true });
  target.write(file.text);
  await Sharing.shareAsync(target.uri, { mimeType: 'text/plain', dialogTitle, UTI: 'public.plain-text' });
  return 'shared';
}
