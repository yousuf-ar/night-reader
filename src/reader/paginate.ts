import { Segment } from '../model/types';

export interface PageLayout {
  /** available text width in px */
  width: number;
  /** available text height in px */
  height: number;
  fontSize: number;
  /** px per line */
  lineHeightPx: number;
  /** avg char width factor relative to fontSize */
  charFactor: number;
}

export interface PageInfo {
  segStart: number;
  charStart: number;
  segEnd: number;
  charEnd: number;
}

export function charFactorFor(tight: boolean): number {
  // Latin proportional text averages ~0.5em per char; CJK is 1em.
  // The "tight" toggle shrinks the estimate so more text fits per page.
  return tight ? 0.46 : 0.52;
}

export function estimateLines(text: string, layout: PageLayout): number {
  const charsPerLine = Math.max(8, Math.floor(layout.width / (layout.fontSize * layout.charFactor)));
  // Treat explicit newlines as hard breaks; otherwise pure wrapping.
  let lines = 0;
  for (const part of text.split('\n')) {
    lines += Math.max(1, Math.ceil(part.length / charsPerLine));
  }
  return lines;
}

/**
 * Heuristic paginator: splits segments into pages by estimated line counts.
 * Paragraphs longer than a full page are split across pages with char ranges.
 */
export function paginate(segments: Segment[], layout: PageLayout): PageInfo[] {
  const linesPerPage = Math.max(4, Math.floor(layout.height / layout.lineHeightPx));
  const pages: PageInfo[] = [];
  let cur: PageInfo | null = null;
  let usedLines = 0;

  const pushPage = () => {
    if (cur) {
      pages.push(cur);
    }
    cur = null;
    usedLines = 0;
  };

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const isHeading = seg.kind === 'h';
    const blockCost = estimateLines(seg.text, layout) + (isHeading ? 1.5 : 0.55);

    if (blockCost <= linesPerPage) {
      if (cur && usedLines + blockCost > linesPerPage) {
        pushPage();
      }
      if (!cur) {
        cur = { segStart: i, charStart: 0, segEnd: i, charEnd: 0 };
      }
      cur.segEnd = i;
      cur.charEnd = seg.text.length;
      usedLines += blockCost;
    } else {
      // split long block across pages
      const charsPerLine = Math.max(8, Math.floor(layout.width / (layout.fontSize * layout.charFactor)));
      const blockLines = estimateLines(seg.text, layout);
      let charCursor = 0;
      let remainingLines = blockLines;
      // continue current page if it has room
      if (cur && usedLines < linesPerPage * 0.7) {
        const room = linesPerPage - usedLines;
        const takeLines = Math.min(room, remainingLines);
        const takeChars = takeLines * charsPerLine;
        cur.segEnd = i;
        cur.charEnd = charCursor + takeChars;
        usedLines += takeLines;
        charCursor += takeChars;
        remainingLines -= takeLines;
        pushPage();
      } else {
        pushPage();
      }
      while (remainingLines > 0) {
        const takeLines = Math.min(linesPerPage, remainingLines);
        const takeChars = takeLines * charsPerLine;
        const segEndChar = Math.min(seg.text.length, charCursor + takeChars);
        const page: PageInfo = {
          segStart: i,
          charStart: charCursor,
          segEnd: i,
          charEnd: segEndChar,
        };
        pages.push(page);
        charCursor = segEndChar;
        remainingLines -= takeLines;
        if (segEndChar >= seg.text.length) {
          remainingLines = 0;
        }
        cur = null;
        usedLines = 0;
        if (segEndChar >= seg.text.length) {
          break;
        }
      }
    }
  }
  pushPage();

  if (pages.length === 0 && segments.length > 0) {
    pages.push({ segStart: 0, charStart: 0, segEnd: 0, charEnd: segments[0].text.length });
  }
  return pages;
}

export function pageForPosition(pages: PageInfo[], segIndex: number, charIndex: number): number {
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    if (segIndex < p.segStart || (segIndex === p.segStart && charIndex < p.charStart)) {
      return Math.max(0, i - 1 < 0 ? 0 : i - 1);
    }
    if (segIndex <= p.segEnd && charIndex <= p.charEnd) {
      return i;
    }
  }
  return Math.max(0, pages.length - 1);
}

export function chapterForSegment(chapters: { segStart: number; segEnd: number; title: string }[], segIndex: number): { title: string; index: number } | null {
  for (let i = 0; i < chapters.length; i++) {
    const c = chapters[i];
    if (segIndex >= c.segStart && segIndex < c.segEnd) {
      return { title: c.title, index: i };
    }
  }
  return chapters.length > 0 ? { title: chapters[chapters.length - 1].title, index: chapters.length - 1 } : null;
}
