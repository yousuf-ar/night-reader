import JSZip from 'jszip';
import { Chapter, ParsedBook, Segment } from '../model/types';
import { asArray, htmlToSegments, parseXml } from './xmlhelpers';

function basename(p: string): string {
  return p.split('/').pop() || p;
}

function resolvePath(baseDir: string, href: string): string {
  if (href.startsWith('/')) {
    return href.slice(1);
  }
  const parts = (baseDir ? baseDir.split('/') : []).concat(href.split('/'));
  const out: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') {
      continue;
    }
    if (part === '..') {
      out.pop();
    } else {
      out.push(part);
    }
  }
  return out.join('/');
}

function decodeIfEncoded(href: string): string {
  try {
    if (/%[0-9a-fA-F]{2}/.test(href)) {
      return decodeURIComponent(href);
    }
  } catch (e) {
    // keep raw
  }
  return href;
}

export async function parseEpub(path: string, readFile: (p: string) => Promise<string>): Promise<ParsedBook> {
  const b64 = await readFile(path);
  const zip = await JSZip.loadAsync(b64, { base64: true });

  const containerFile = zip.file('META-INF/container.xml');
  let opfPath = '';
  if (containerFile) {
    const container = parseXml(await containerFile.async('string'));
    const rootfiles = asArray<any>(container?.container?.rootfiles?.rootfile);
    opfPath = rootfiles[0]?.['@full-path'] || '';
  }
  if (!opfPath) {
    // fall back: locate first .opf file
    const candidate = Object.keys(zip.files).find(f => f.toLowerCase().endsWith('.opf'));
    opfPath = candidate || '';
  }
  if (!opfPath) {
    throw new Error('Invalid EPUB: OPF package document not found.');
  }

  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';
  const opfXml = await zip.file(opfPath)!.async('string');
  const opf = parseXml(opfXml);

  const metadata = opf?.package?.metadata || {};
  const dcTitle =
    metadata?.['dc:title'] ?? metadata?.title ?? opf?.package?.['dc:title'];
  const dcAuthor =
    metadata?.['dc:creator'] ?? metadata?.creator ?? opf?.package?.['dc:creator'];
  const dcLang =
    metadata?.['dc:language'] ?? metadata?.language ?? undefined;

  const manifestItems = asArray<any>(opf?.package?.manifest?.item).map(item => ({
    id: String(item?.['@id'] ?? ''),
    href: String(item?.['@href'] ?? ''),
    mediaType: String(item?.['@media-type'] ?? ''),
    properties: String(item?.['@properties'] ?? ''),
  }));
  const manifestById = new Map(manifestItems.map(i => [i.id, i]));

  const spine = opf?.package?.spine;
  const itemRefs = asArray<any>(spine?.itemref).map(r => String(r?.['@idref'] ?? ''));
  const orderedPaths = itemRefs
    .map(id => manifestById.get(id))
    .filter((i): i is { id: string; href: string; mediaType: string; properties: string } =>
      Boolean(i) && /xhtml|html|xml/i.test(i!.mediaType),
    )
    .map(i => resolvePath(opfDir, decodeIfEncoded(i.href)));

  if (orderedPaths.length === 0) {
    throw new Error('Invalid EPUB: readable spine documents not found.');
  }

  // Table of contents: prefer EPUB3 nav, fall back to NCX.
  const toc: { title: string; href: string; level: number }[] = [];
  const navItem = manifestItems.find(i => i.properties.includes('nav'));
  if (navItem) {
    try {
      const navXml = await zip.file(resolvePath(opfDir, decodeIfEncoded(navItem.href)))!.async('string');
      collectNav(navXml, toc, 0);
    } catch (e) {
      // ignore missing nav
    }
  }
  if (toc.length === 0) {
    const ncxId = spine?.['@toc'];
    const ncxItem =
      (ncxId && manifestById.get(String(ncxId))) ||
      manifestItems.find(i => i.href.toLowerCase().endsWith('.ncx'));
    if (ncxItem) {
      try {
        const ncxXml = await zip.file(resolvePath(opfDir, decodeIfEncoded(ncxItem.href)))!.async('string');
        collectNcx(ncxXml, toc);
      } catch (e) {
        // ignore missing ncx
      }
    }
  }

  const segments: Segment[] = [];
  const chapters: Chapter[] = [];
  // Map normalized doc path -> start segment index.
  const docStart = new Map<string, number>();

  for (const p of orderedPaths) {
    const file = zip.file(p) || zip.file(p.replace(/^\//, ''));
    if (!file) {
      continue;
    }
    const docStart0 = segments.length;
    const normalizedKey = p.toLowerCase();
    if (!docStart.has(normalizedKey)) {
      docStart.set(normalizedKey, docStart0);
    }
    try {
      const html = await file.async('string');
      const { segments: segs } = htmlToSegments(html);
      segments.push(...segs);
    } catch (e) {
      // skip unreadable document
    }
    const docEnd0 = segments.length;
    // Title for unnamed docs: first heading inside.
    const firstHeading = segments.slice(docStart0, docEnd0).find(s => s.kind === 'h');
    chapters.push({
      id: `doc-${docStart0}`,
      title:
        firstHeading?.text ||
        basename(p).replace(/\.[a-z]+$/i, '') ||
        `Section ${chapters.length + 1}`,
      segStart: docStart0,
      segEnd: docEnd0,
      level: 1,
    });
  }

  // Refine chapter titles/starts using the TOC when it points into our docs.
  const refined: Chapter[] = [];
  for (const t of toc) {
    const key = resolvePath(opfDir, decodeIfEncoded(t.href)).split('#')[0].toLowerCase();
    const start = docStart.get(key);
    if (start === undefined) {
      continue;
    }
    const owner = chapters.find(c => start >= c.segStart && start < c.segEnd);
    if (owner) {
      refined.push({
        id: `toc-${refined.length}`,
        title: t.title || owner.title,
        segStart: Math.max(owner.segStart, start === owner.segStart ? owner.segStart : start),
        segEnd: owner.segEnd,
        level: t.level,
      });
    }
  }
  const finalChapters = dedupeChapters(refined.length > 0 ? refined : chapters);

  const chars = segments.reduce((n, s) => n + s.text.length, 0);
  const title = strVal(dcTitle) || basename(opfPath).replace(/\.opf$/i, '');
  return {
    segments,
    chapters: finalChapters,
    meta: {
      title,
      author: strVal(dcAuthor) || 'Unknown author',
      language: strVal(dcLang),
    },
    ...(chars >= 0 ? {} : {}),
  };
}

function strVal(v: any): string | undefined {
  if (v === undefined || v === null) {
    return undefined;
  }
  if (typeof v === 'string') {
    return v.trim() || undefined;
  }
  if (typeof v === 'number') {
    return String(v);
  }
  if (typeof v === 'object' && '#text' in v) {
    return String(v['#text']).trim() || undefined;
  }
  if (Array.isArray(v)) {
    return strVal(v[0]);
  }
  return undefined;
}

function dedupeChapters(chapters: Chapter[]): Chapter[] {
  const out: Chapter[] = [];
  let lastEnd = -1;
  for (const c of chapters.sort((a, b) => a.segStart - b.segStart)) {
    if (c.segEnd <= lastEnd) {
      continue;
    }
    const start = Math.max(c.segStart, lastEnd);
    if (start >= c.segEnd) {
      continue;
    }
    out.push({ ...c, segStart: start });
    lastEnd = c.segEnd;
  }
  return out;
}

function collectNav(navXml: string, out: { title: string; href: string; level: number }[], _level: number) {
  const nav = parseXml(navXml);
  const navElement =
    asArray<any>(nav?.html?.body?.nav).find((n: any) => String(n?.['@epub:type'] ?? n?.['@type'] ?? '').includes('toc')) ||
    asArray<any>(nav?.html?.body?.nav)[0];
  if (!navElement) {
    return;
  }
  walkNavList(navElement.ol, out, 1);
}

function walkNavList(ol: any, out: { title: string; href: string; level: number }[], level: number) {
  const lis = asArray<any>(ol?.li);
  for (const li of lis) {
    const a = li?.a;
    if (a) {
      out.push({
        title: String(a['#text'] ?? stripInner(a) ?? '').trim(),
        href: String(a?.['@href'] ?? ''),
        level,
      });
    }
    if (li?.ol) {
      walkNavList(li.ol, out, level + 1);
    }
  }
}

function stripInner(obj: any): string {
  if (obj === undefined || obj === null) {
    return '';
  }
  if (typeof obj === 'string') {
    return obj;
  }
  if (typeof obj === 'number') {
    return String(obj);
  }
  if (Array.isArray(obj)) {
    return obj.map(stripInner).join(' ');
  }
  if (typeof obj === 'object') {
    if ('#text' in obj) {
      return String(obj['#text']);
    }
    return Object.values(obj).map(stripInner).join(' ');
  }
  return '';
}

function collectNcx(ncxXml: string, out: { title: string; href: string; level: number }[]) {
  const ncx = parseXml(ncxXml);
  const points = asArray<any>(ncx?.ncx?.navMap?.navPoint);
  for (const np of points) {
    walkNavPoint(np, out, 1);
  }
}

function walkNavPoint(np: any, out: { title: string; href: string; level: number }[], level: number) {
  const label = strVal(np?.navLabel?.text) || '';
  const href = strVal(np?.content?.['@src']) || strVal(np?.content?.src) || '';
  if (label && href) {
    out.push({ title: label, href, level });
  }
  const children = asArray<any>(np?.navPoint);
  for (const child of children) {
    walkNavPoint(child, out, level + 1);
  }
}
