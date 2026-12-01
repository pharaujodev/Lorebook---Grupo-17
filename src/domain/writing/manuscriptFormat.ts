export type ManuscriptSelection = { start: number; end: number };
export type ManuscriptCommand = 'bold' | 'italic' | 'paragraph';

type FormattedText = { text: string; bold?: boolean; italic?: boolean };

const markers = { bold: '**', italic: '_' };

export function formatManuscript(text: string, selection: ManuscriptSelection, command: ManuscriptCommand) {
  let start = Math.min(selection.start, text.length);
  let end = Math.min(selection.end, text.length);
  const replace = (from: number, to: number, withText: string, selectedFrom: number, selectedTo = selectedFrom) => ({
    content: text.slice(0, from) + withText + text.slice(to),
    selection: { start: selectedFrom, end: selectedTo },
  });

  if (command === 'paragraph') {
    const at = end;
    const before = text.slice(0, at).match(/\n(?:[\t ]*\r?\n)*$/)?.[0] ?? '';
    const after = text.slice(at).match(/^(?:\r?\n[\t ]*)+/)?.[0] ?? '';
    const breaks = (before + after).split('\n').length - 1;
    const lineBreak = text.includes('\r\n') ? '\r\n' : '\n';
    const separator = lineBreak.repeat(Math.max(0, 2 - breaks));
    return replace(at, at, separator, at + separator.length + after.length);
  }

  const marker = markers[command];
  const alternate = command === 'bold' ? markers.italic : markers.bold;
  if (start === end) return replace(start, end, marker + marker, start + marker.length);

  const selected = text.slice(start, end);
  const leadingSpace = selected.match(/^\s*/)?.[0].length ?? 0;
  const trailingSpace = selected.match(/\s*$/)?.[0].length ?? 0;
  if (leadingSpace === selected.length) return { content: text, selection };
  start += leadingSpace;
  end -= trailingSpace;
  const range = text.slice(start, end);

  if (!range.includes('\n')) {
    for (const inner of ['', alternate]) {
      const before = marker + inner;
      const after = inner + marker;
      if (text.slice(0, start).endsWith(before) && text.slice(end).startsWith(after)) {
        return replace(start - before.length, end + after.length, inner + range + inner,
          start - marker.length, end - marker.length);
      }
    }
    if (range.startsWith(marker) && range.endsWith(marker) && range.length > marker.length * 2) {
      const unwrapped = range.slice(marker.length, -marker.length);
      return replace(start, end, unwrapped, start, start + unwrapped.length);
    }
    return replace(start, end, marker + range + marker, start + marker.length, end + marker.length);
  }

  const wrappedLine = (value: string) =>
    value.startsWith(marker) && value.endsWith(marker) && value.length > marker.length * 2;
  const parts = range.split(/(\r?\n)/);
  const allWrapped = parts.filter((part) => part.trim()).every((part) => wrappedLine(part.trim()));
  const formatted = parts.map((part) => {
    const line = part.trim();
    if (!line || wrappedLine(line) && !allWrapped) return part;
    const value = allWrapped ? line.slice(marker.length, -marker.length) : marker + line + marker;
    return part.replace(line, () => value);
  }).join('');
  return replace(start, end, formatted, start, start + formatted.length);
}

export function readManuscript(content: string): FormattedText[] {
  function parse(text: string, style: Omit<FormattedText, 'text'> = {}): FormattedText[] {
    const pattern = style.bold ? /(?<![\p{L}\p{N}_])_(?=\S)([^_\n]+?)(?<=\S)_(?![\p{L}\p{N}_])/gu
      : style.italic ? /\*\*(?=\S)([^\n]+?)(?<=\S)\*\*/g
      : /\*\*(?=\S)([^\n]+?)(?<=\S)\*\*|(?<![\p{L}\p{N}_])_(?=\S)([^_\n]+?)(?<=\S)_(?![\p{L}\p{N}_])/gu;
    if (style.bold && style.italic) return [{ text, ...style }];
    const spans: FormattedText[] = [];
    let cursor = 0;

    for (const match of text.matchAll(pattern)) {
      const start = match.index;
      if (start > cursor) spans.push({ text: text.slice(cursor, start), ...style });
      const bold = match[0].startsWith('**');
      const inner = match[1] ?? match[2] ?? '';
      spans.push(...parse(inner, { ...style, ...(bold ? { bold: true } : { italic: true }) }));
      cursor = start + match[0].length;
    }

    if (cursor < text.length) spans.push({ text: text.slice(cursor), ...style });
    return spans;
  }

  return parse(content);
}
