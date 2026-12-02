import DocumentPicker, { DocumentPickerResponse } from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import { Book, BookFormat } from '../model/types';
import { formatFromPath, parseBook } from '../parsers';
import { makeId } from './format';

export interface ImportResult {
  book: Book;
  warning?: string;
}

const ACCEPTED_MIME: string[] = [
  'application/epub+zip',
  'text/plain',
  'text/html',
  'application/xhtml+xml',
  'text/xml',
  'application/xml',
  'text/markdown',
];

function titleFromFilename(name: string): string {
  return name
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function pickAndImportBook(
  libraryDir: string,
  exists: (id: string) => boolean,
): Promise<ImportResult | null> {
  let picked: DocumentPickerResponse;
  try {
    picked = await DocumentPicker.pickSingle({
      type: ([...ACCEPTED_MIME, DocumentPicker.types.plainText] as any[]),
      copyTo: 'cachesDirectory',
    });
  } catch (e: any) {
    if (DocumentPicker.isCancel(e)) {
      return null;
    }
    throw new Error('Could not open the document picker.');
  }

  const path = picked.fileCopyUri ? picked.fileCopyUri.replace('file://', '') : picked.uri.replace('file://', '');
  const name = picked.name || path.split('/').pop() || 'book';
  let format = formatFromPath(name);
  if (!format) {
    // infer from mime as a last resort
    const mime = picked.type || '';
    if (mime.includes('epub')) {
      format = 'epub';
    } else if (mime.includes('html')) {
      format = 'html';
    } else if (mime.includes('xml')) {
      format = 'fb2';
    } else {
      format = 'txt';
    }
  }

  await RNFS.mkdir(libraryDir);
  const id = makeId('bk');
  const dest = `${libraryDir}/${id}.${format}`;
  if (path !== dest) {
    await RNFS.copyFile(path, dest);
  }
  const stat = await RNFS.stat(dest);

  const book: Book = {
    id,
    title: titleFromFilename(name) || name,
    author: 'Unknown author',
    format,
    path: dest,
    sizeBytes: Number(stat.size) || 0,
    importedAt: Date.now(),
    chars: 0,
  };

  // Try to read metadata for a nicer title/author; failures are non-fatal.
  let warning: string | undefined;
  try {
    const readFile = (p: string) => RNFS.readFile(p, format === 'epub' ? 'base64' : 'utf8');
    const parsed = await parseBook(dest, format, readFile, book.title);
    book.title = parsed.meta.title || book.title;
    book.author = parsed.meta.author || book.author;
    if (parsed.meta.language) {
      book.language = parsed.meta.language;
    }
    book.chars = parsed.segments.reduce((n, s) => n + s.text.length, 0);
    if (parsed.segments.length === 0) {
      warning = 'Imported, but no readable text was found in the file.';
    }
  } catch (e: any) {
    warning = `Imported, but the file could not be parsed yet (${e?.message || 'unknown error'}). You can retry opening it later.`;
  }

  if (exists(id)) {
    warning = 'A book with the same identifier already exists on the shelf.';
  }
  return { book, warning };
}

export async function importDownloadedFile(
  filePath: string,
  libraryDir: string,
  format: BookFormat,
  suggestedTitle: string,
): Promise<Book> {
  await RNFS.mkdir(libraryDir);
  const id = makeId('bk');
  const dest = `${libraryDir}/${id}.${format}`;
  await RNFS.copyFile(filePath, dest);
  const stat = await RNFS.stat(dest);
  const book: Book = {
    id,
    title: suggestedTitle || titleFromFilename(dest),
    author: 'Unknown author',
    format,
    path: dest,
    sizeBytes: Number(stat.size) || 0,
    importedAt: Date.now(),
    chars: 0,
  };
  try {
    const readFile = (p: string) => RNFS.readFile(p, format === 'epub' ? 'base64' : 'utf8');
    const parsed = await parseBook(dest, format, readFile, book.title);
    book.title = parsed.meta.title || book.title;
    book.author = parsed.meta.author || book.author;
    book.chars = parsed.segments.reduce((n, s) => n + s.text.length, 0);
  } catch (e) {
    // keep fallback title
  }
  return book;
}

export function libraryDirectory(): string {
  return `${RNFS.DocumentDirectoryPath}/library`;
}
