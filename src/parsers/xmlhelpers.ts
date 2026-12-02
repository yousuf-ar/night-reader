import { XMLParser } from 'fast-xml-parser';

export function parseXml(text: string, options: Record<string, unknown> = {}): any {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@',
    removeNSPrefix: true,
    parseTagValue: false,
    parseAttributeValue: false,
    trimValues: true,
    ...options,
  });
  try {
    return parser.parse(text);
  } catch (e) {
    return {};
  }
}

/** Normalize fast-xml-parser values that may be scalar or array. */
export function asArray<T>(v: T | T[] | undefined | null): T[] {
  if (v === undefined || v === null) {
    return [];
  }
  return Array.isArray(v) ? v : [v];
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  mdash: '\u2014',
  ndash: '\u2013',
  hellip: '\u2026',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
};

export function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-zA-Z]+);/g, (m, name) => ENTITIES[name] ?? m);
}

/**
 * Convert XHTML/HTML into plain reading segments.
 * Headings are kept so pagination and TOC alignment can use them.
 */
export function htmlToSegments(html: string, maxHeadingLevel = 6): { title?: string; segments: { kind: 'h' | 'p'; text: string }[] } {
  let s = html;
  let docTitle: string | undefined;

  const titleMatch = s.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch) {
    docTitle = decodeEntities(stripTags(titleMatch[1])).trim() || undefined;
  }

  s = s.replace(/<(script|style|head|svg)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  s = s.replace(/<!--[\s\S]*?-->/g, ' ');

  const segments: { kind: 'h' | 'p'; text: string }[] = [];
  // Walk block-level elements in order.
  const blockRe = /<(h[1-6]|p|div|li|blockquote|br|tr)[^>]*>/gi;
  // Split into blocks: use a simple tokenizer that walks <tag> boundaries.
  const tokens = s.split(/(<[^>]+>)/g);
  let currentKind: 'h' | 'p' | null = null;
  let buf = '';

  const flush = () => {
    const text = decodeEntities(stripTags(buf)).replace(/\s+/g, ' ').trim();
    if (text) {
      segments.push({ kind: currentKind === 'h' ? 'h' : 'p', text });
    }
    buf = '';
  };

  for (const tok of tokens) {
    if (/^<[^>]+>$/.test(tok)) {
      const tagMatch = tok.match(/^<\s*(\/?)\s*(h[1-6]|p|div|li|blockquote|tr|br)\b/i);
      if (tagMatch) {
        const closing = tagMatch[1] === '/';
        const tag = tagMatch[2].toLowerCase();
        if (tag === 'br') {
          if (buf.trim()) {
            buf += '\n';
          }
          continue;
        }
        if (!closing) {
          if (currentKind) {
            flush();
            currentKind = null;
          }
          currentKind = tag.startsWith('h') && parseInt(tag[1], 10) <= maxHeadingLevel ? 'h' : 'p';
        } else if (currentKind) {
          flush();
          currentKind = null;
        }
      }
      // ignore other tags entirely
    } else {
      buf += tok;
    }
  }
  if (currentKind) {
    flush();
  }

  return { title: docTitle, segments };
}

export function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ');
}
