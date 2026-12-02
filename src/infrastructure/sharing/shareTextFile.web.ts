import type { ExportFile } from '../../domain/writing/chapterExport';
import type { ShareResult } from './shareTextFile';

/** Navegador: baixa o arquivo .txt, já que a folha de compartilhamento do celular não existe aqui. */
export async function shareTextFile(file: ExportFile, _dialogTitle: string): Promise<ShareResult> {
  const url = URL.createObjectURL(new Blob([file.text], { type: 'text/plain;charset=utf-8' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = file.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return 'downloaded';
}
