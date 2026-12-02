import { BookFormat, ParsedBook } from '../model/types';
import { parseEpub } from './epub';
import { parseFb2, parseHtmlDoc, parseMarkdown, parseTxt } from './text';

export function formatFromPath(path: string): BookFormat | null {
  const m = path.toLowerCase().match(/\.(txt|epub|html?|fb2|md|markdown)$/);
  if (!m) {
    return null;
  }
  const ext = m[1];
  if (ext === 'html' || ext === 'htm') {
    return 'html';
  }
  if (ext === 'markdown') {
    return 'md';
  }
  return ext as BookFormat;
}

const FORMAT_MIME: Record<BookFormat, string[]> = {
  epub: ['application/epub+zip'],
  txt: ['text/plain'],
  html: ['text/html', 'application/xhtml+xml'],
  fb2: ['text/xml', 'application/xml', 'application/x-fictionbook+xml'],
  md: ['text/markdown', 'text/plain'],
};

export function mimeMatchesFormat(mime: string, format: BookFormat): boolean {
  const list = FORMAT_MIME[format] || [];
  return list.some(t => mime.toLowerCase().includes(t.split('/')[1]));
}

export async function parseBook(
  path: string,
  format: BookFormat,
  readFile: (p: string) => Promise<string>,
  fallbackTitle: string,
): Promise<ParsedBook> {
  switch (format) {
    case 'epub':
      return parseEpub(path, readFile);
    case 'html':
      return parseHtmlDoc(await readFile(path), fallbackTitle);
    case 'fb2':
      return parseFb2(await readFile(path), fallbackTitle);
    case 'md':
      return parseMarkdown(await readFile(path), fallbackTitle);
    case 'txt':
    default:
      return parseTxt(await readFile(path), fallbackTitle);
  }
}
