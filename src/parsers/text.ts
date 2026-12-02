import { Chapter, ParsedBook, Segment } from '../model/types';
import { decodeEntities, htmlToSegments, parseXml, asArray } from './xmlhelpers';

const CHAPTER_PATTERNS: RegExp[] = [
  /^\s{0,8}第\s*[0-9一二三四五六七八九十百千零〇两]+\s*[章节卷回部篇集][^\n]{0,60}$/,
  /^\s{0,8}(chapter|chap\.?)\s+[\divxlc]+\b[^\n]{0,60}$/i,
  /^\s{0,8}(part|book|volume)\s+[\divxlc]+\b[^\n]{0,60}$/i,
  /^\s{0,8}(prologue|epilogue|foreword|preface|afterword|postscript)\b[^\n]{0,60}$/i,
  /^\s{0,8}\d{1,4}\s*[.、:：]\s*\S[^\n]{0,50}$/,
];

export function detectChapterLine(line: string): boolean {
  const t = line.trim();
  if (t.length === 0 || t.length > 80) {
    return false;
  }
  return CHAPTER_PATTERNS.some(re => re.test(t));
}

export function parseTxt(raw: string, fallbackTitle: string): ParsedBook {
  const text = raw.replace(/\r\n?/g, '\n').replace(/\uFEFF/g, '');
  const lines = text.split('\n');
  const segments: Segment[] = [];
  const chapterStarts: { segIndex: number; title: string }[] = [];

  let buf: string[] = [];
  const flushBuf = () => {
    const joined = buf.join(' ').trim();
    if (joined) {
      segments.push({ kind: 'p', text: joined });
    }
    buf = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushBuf();
      continue;
    }
    if (detectChapterLine(trimmed)) {
      flushBuf();
      segments.push({ kind: 'h', text: trimmed });
      chapterStarts.push({ segIndex: segments.length - 1, title: trimmed });
      continue;
    }
    buf.push(trimmed);
  }
  flushBuf();

  const chapters: Chapter[] =
    chapterStarts.length > 0
      ? chapterStarts.map((c, i) => ({
          id: `ch-${i}`,
          title: c.title,
          segStart: c.segIndex,
          segEnd: i + 1 < chapterStarts.length ? chapterStarts[i + 1].segIndex : segments.length,
          level: 1,
        }))
      : [
          {
            id: 'ch-0',
            title: fallbackTitle,
            segStart: 0,
            segEnd: segments.length,
            level: 1,
          },
        ];

  return {
    segments,
    chapters,
    meta: { title: fallbackTitle, author: 'Unknown author' },
  };
}

export function parseHtmlDoc(raw: string, fallbackTitle: string): ParsedBook {
  const { title, segments } = htmlToSegments(raw);
  const chapters: Chapter[] = [];
  segments.forEach((s, i) => {
    if (s.kind === 'h') {
      chapters.push({
        id: `h-${i}`,
        title: s.text,
        segStart: i,
        segEnd: segments.length,
        level: 1,
      });
    }
  });
  const fixed = chapters.map((c, i) => ({
    ...c,
    segEnd: i + 1 < chapters.length ? chapters[i + 1].segStart : segments.length,
  }));

  return {
    segments,
    chapters: fixed.length > 0 ? fixed : [{ id: 'ch-0', title: title || fallbackTitle, segStart: 0, segEnd: segments.length, level: 1 }],
    meta: { title: title || fallbackTitle, author: 'Unknown author' },
  };
}

export function parseFb2(raw: string, fallbackTitle: string): ParsedBook {
  const xml = parseXml(raw, { removeNSPrefix: true });
  const fb2 = xml?.FictionBook ?? xml?.fictionbook ?? xml;
  const descTitle = str(fb2?.description?.['title-info']?.['book-title']);
  const author =
    [str(fb2?.description?.['title-info']?.author?.['first-name']), str(fb2?.description?.['title-info']?.author?.['last-name'])]
      .filter(Boolean)
      .join(' ') || 'Unknown author';
  const lang = str(fb2?.description?.['title-info']?.lang);

  const segments: Segment[] = [];
  const chapters: Chapter[] = [];
  const bodies = asArray<any>(fb2?.body);
  const body = bodies[0];
  const sections = asArray<any>(body?.section);

  const pushSection = (section: any, level: number) => {
    const titlePs = asArray<any>(section?.title?.p);
    const titleText = titlePs
      .map(p => decodeEntities(String(typeof p === 'object' ? p['#text'] ?? '' : p)).replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join(' · ');
    const start = segments.length;
    if (titleText) {
      segments.push({ kind: 'h', text: titleText });
    }
    const paras = asArray<any>(section?.p);
    for (const p of paras) {
      const t = decodeEntities(String(typeof p === 'object' ? p['#text'] ?? '' : p)).replace(/\s+/g, ' ').trim();
      if (t) {
        segments.push({ kind: 'p', text: t });
      }
    }
    if (segments.length > start) {
      chapters.push({
        id: `s-${chapters.length}`,
        title: titleText || `Section ${chapters.length + 1}`,
        segStart: start,
        segEnd: segments.length,
        level,
      });
    }
    const subs = asArray<any>(section?.section);
    for (const sub of subs) {
      pushSection(sub, level + 1);
    }
  };

  if (sections.length > 0) {
    for (const s of sections) {
      pushSection(s, 1);
    }
  } else {
    const paras = asArray<any>(body?.p);
    for (const p of paras) {
      const t = decodeEntities(String(typeof p === 'object' ? p['#text'] ?? '' : p)).replace(/\s+/g, ' ').trim();
      if (t) {
        segments.push({ kind: 'p', text: t });
      }
    }
    chapters.push({ id: 'ch-0', title: fallbackTitle, segStart: 0, segEnd: segments.length, level: 1 });
  }

  return {
    segments,
    chapters: chapters.length > 0 ? chapters : [{ id: 'ch-0', title: fallbackTitle, segStart: 0, segEnd: segments.length, level: 1 }],
    meta: { title: descTitle || fallbackTitle, author, language: lang },
  };
}

export function parseMarkdown(raw: string, fallbackTitle: string): ParsedBook {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const segments: Segment[] = [];
  const chapterStarts: { segIndex: number; title: string }[] = [];
  let buf: string[] = [];

  const flush = () => {
    const joined = buf.join(' ').trim();
    if (joined) {
      segments.push({ kind: 'p', text: joined });
    }
    buf = [];
  };

  for (const line of lines) {
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flush();
      segments.push({ kind: 'h', text: heading[2].replace(/#+\s*$/, '').trim() });
      chapterStarts.push({ segIndex: segments.length - 1, title: heading[2].trim() });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    buf.push(line.replace(/[*_`~]/g, '').trim());
  }
  flush();

  const chapters: Chapter[] = chapterStarts.map((c, i) => ({
    id: `md-${i}`,
    title: c.title,
    segStart: c.segIndex,
    segEnd: i + 1 < chapterStarts.length ? chapterStarts[i + 1].segIndex : segments.length,
    level: 1,
  }));

  return {
    segments,
    chapters: chapters.length > 0 ? chapters : [{ id: 'ch-0', title: fallbackTitle, segStart: 0, segEnd: segments.length, level: 1 }],
    meta: { title: fallbackTitle, author: 'Unknown author' },
  };
}

function str(v: any): string | undefined {
  if (v === undefined || v === null) {
    return undefined;
  }
  if (typeof v === 'string') {
    return v.trim() || undefined;
  }
  if (typeof v === 'number') {
    return String(v);
  }
  if (Array.isArray(v)) {
    return str(v[0]);
  }
  if (typeof v === 'object' && '#text' in v) {
    return String(v['#text']).trim() || undefined;
  }
  return undefined;
}
