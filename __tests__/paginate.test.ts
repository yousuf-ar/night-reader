/**
 * Pure-logic tests for the paginator. Run with `npm test`.
 */
import { paginate, pageForPosition, chapterForSegment, estimateLines } from '../src/reader/paginate';
import { Chapter, Segment } from '../src/model/types';

describe('paginator', () => {
  const layout = { width: 340, height: 520, fontSize: 18, lineHeightPx: 30, charFactor: 0.52 };

  const makeSegments = (): Segment[] => [
    { kind: 'h', text: 'Chapter One' },
    { kind: 'p', text: 'short'.repeat(30) },
    { kind: 'p', text: 'x'.repeat(4000) },
    { kind: 'h', text: 'Chapter Two' },
    { kind: 'p', text: 'y'.repeat(900) },
  ];

  it('estimates positive line counts', () => {
    expect(estimateLines('hello world', layout)).toBeGreaterThanOrEqual(1);
    expect(estimateLines('a'.repeat(1000), layout)).toBeGreaterThan(5);
  });

  it('produces monotonic pages covering the whole book', () => {
    const pages = paginate(makeSegments(), layout);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages[0].segStart).toBe(0);
    const last = pages[pages.length - 1];
    expect(last.segEnd).toBe(4);
    for (let i = 1; i < pages.length; i++) {
      const prevEnd = pages[i - 1].segEnd * 1e6 + pages[i - 1].charEnd;
      const curStart = pages[i].segStart * 1e6 + pages[i].charStart;
      expect(curStart).toBeGreaterThanOrEqual(prevEnd - 1e6);
    }
  });

  it('splits a very long paragraph across many pages', () => {
    const pages = paginate([{ kind: 'p', text: 'z'.repeat(20000) }], layout);
    expect(pages.length).toBeGreaterThan(3);
  });

  it('maps positions and chapters', () => {
    const segments = makeSegments();
    const pages = paginate(segments, layout);
    const mid = pageForPosition(pages, 3, 0);
    expect(mid).toBeGreaterThan(0);
    const chapters: Chapter[] = [
      { id: 'a', title: 'One', segStart: 0, segEnd: 2, level: 1 },
      { id: 'b', title: 'Two', segStart: 2, segEnd: 5, level: 1 },
    ];
    expect(chapterForSegment(chapters, 1)?.title).toBe('One');
    expect(chapterForSegment(chapters, 3)?.title).toBe('Two');
  });

  it('never returns an empty page list for non-empty books', () => {
    const pages = paginate([{ kind: 'p', text: 'tiny' }], layout);
    expect(pages.length).toBe(1);
  });
});
