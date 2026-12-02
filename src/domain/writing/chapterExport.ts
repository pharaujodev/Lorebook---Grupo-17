import { readManuscript } from './manuscriptFormat';

/** Arquivo pronto para salvar ou compartilhar. */
export type ExportFile = { fileName: string; text: string };
type ExportChapter = { number: number; title: string; content: string };

const MAX_SLUG = 50;

/** Texto corrido, sem as marcações de negrito (**) e itálico (_) do editor. */
export function plainManuscript(content: string): string {
  return readManuscript(content.replace(/\r\n/g, '\n')).map((span) => span.text).join('').trim();
}

/** Nome de arquivo seguro em qualquer sistema: sem acentos, minúsculas e hífens. */
export function exportSlug(value: string): string {
  return value.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_SLUG).replace(/-+$/g, '');
}

export function chapterHeading(chapter: Pick<ExportChapter, 'number' | 'title'>): string {
  const title = chapter.title.trim();
  return title ? `Capítulo ${chapter.number} — ${title}` : `Capítulo ${chapter.number}`;
}

/** Um capítulo: título da obra, título do capítulo e o texto. */
export function chapterExportFile(projectTitle: string, chapter: ExportChapter): ExportFile {
  const work = exportSlug(projectTitle) || 'obra';
  const title = exportSlug(chapter.title);
  return {
    fileName: `${work}-capitulo-${chapter.number}${title ? `-${title}` : ''}.txt`,
    text: `${projectTitle.trim()}\n\n${chapterHeading(chapter)}\n\n${plainManuscript(chapter.content)}\n`,
  };
}

/** A obra inteira, com os capítulos em ordem numérica. */
export function workExportFile(projectTitle: string, chapters: readonly ExportChapter[]): ExportFile {
  const body = [...chapters].sort((a, b) => a.number - b.number)
    .map((chapter) => `${chapterHeading(chapter)}\n\n${plainManuscript(chapter.content)}`)
    .join('\n\n\n');
  return {
    fileName: `${exportSlug(projectTitle) || 'obra'}.txt`,
    text: `${projectTitle.trim()}\n\n\n${body}\n`,
  };
}
