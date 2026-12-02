/**
 * Runtime sanity tests for the pure-logic modules (parsers, paginator).
 * Run with: npx tsx scripts/test_parsers.ts
 */
import JSZip from 'jszip';
import { parseEpub } from '../src/parsers/epub';
import { parseFb2, parseHtmlDoc, parseMarkdown, parseTxt } from '../src/parsers/text';
import { paginate, pageForPosition, chapterForSegment } from '../src/reader/paginate';
import { chunkForTts, pageSpeakText } from '../src/reader/speech';

function assert(cond: boolean, msg: string) {
  if (!cond) {
    throw new Error('ASSERT FAILED: ' + msg);
  }
}

async function makeEpub(): Promise<string> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip');
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
  );
  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Night Test Book</dc:title><dc:creator>A. Author</dc:creator><dc:language>en</dc:language></metadata>
<manifest>
<item id="c1" href="chap1.xhtml" media-type="application/xhtml+xml"/>
<item id="c2" href="chap2.xhtml" media-type="application/xhtml+xml"/>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
</manifest>
<spine><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>`,
  );
  zip.file(
    'OEBPS/nav.xhtml',
    `<html xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>
<li><a href="chap1.xhtml">The Beginning</a></li>
<li><a href="chap2.xhtml">The End</a></li>
</ol></nav></body></html>`,
  );
  zip.file(
    'OEBPS/chap1.xhtml',
    `<html><body><h1>The Beginning</h1><p>First paragraph with some &amp; entities &#8212; dash.</p><p>Second paragraph, longer: ${'lorem ipsum '.repeat(30)}</p></body></html>`,
  );
  zip.file(
    'OEBPS/chap2.xhtml',
    `<html><body><h1>The End</h1><p>Final words.</p></body></html>`,
  );
  return zip.generateAsync({ type: 'base64' });
}

async function main() {
  // EPUB
  const b64 = await makeEpub();
  const epub = await parseEpub('test.epub', async () => b64);
  assert(epub.meta.title === 'Night Test Book', 'epub title');
  assert(epub.meta.author === 'A. Author', 'epub author');
  assert(epub.segments.length >= 5, 'epub segments count: ' + epub.segments.length);
  assert(epub.chapters.some(c => c.title === 'The Beginning'), 'epub toc chapter 1, got: ' + JSON.stringify(epub.chapters.map(c => c.title)));
  assert(epub.chapters.some(c => c.title === 'The End'), 'epub toc chapter 2');
  const joined = epub.segments.map(s => s.text).join(' ');
  assert(joined.includes('First paragraph with some & entities'), 'entity decode: ' + joined.slice(0, 120));
  console.log('EPUB OK  segments=%d chapters=%d', epub.segments.length, epub.chapters.length);

  // TXT chapter detection (CJK + latin)
  const longPara = ('夜读是一件安静的事情。'.repeat(60) + '\n\n') + ('Reading at night is a quiet pleasure. '.repeat(120));
  const txt = parseTxt(
    'Intro paragraph before any chapter.\n\n第一章 夜读\n\n这是第一章的内容。\n\n' +
      longPara +
      '\n\nChapter 2 The Test\n\nHello world paragraph.\nAnother line in same paragraph.\n\n最后一行。',
    'Sample',
  );
  assert(txt.chapters.length >= 2, 'txt chapters: ' + JSON.stringify(txt.chapters.map(c => c.title)));
  assert(txt.chapters[0].title.includes('第一章'), 'cjk chapter title');
  console.log('TXT OK   segments=%d chapters=%d', txt.segments.length, txt.chapters.length);

  // HTML
  const html = parseHtmlDoc('<html><head><title>T</title></head><body><h1>Head</h1><script>evil()</script><p>body text</p></body></html>', 'F');
  assert(html.segments.some(s => s.kind === 'h' && s.text === 'Head'), 'html heading');
  assert(!html.segments.some(s => s.text.includes('evil')), 'script stripped');
  console.log('HTML OK  segments=%d', html.segments.length);

  // FB2
  const fb2 = parseFb2(
    `<FictionBook><description><title-info><book-title>FB Book</book-title><author><first-name>F</first-name><last-name>L</last-name></author></title-info></description>
<body><section><title><p>Sec 1</p></title><p>Text one.</p><p>Text two.</p></section><section><title><p>Sec 2</p></title><p>More.</p></section></body></FictionBook>`,
    'fb2fallback',
  );
  assert(fb2.meta.title === 'FB Book', 'fb2 title');
  assert(fb2.chapters.length === 2, 'fb2 chapters: ' + fb2.chapters.length);
  console.log('FB2 OK   chapters=%d', fb2.chapters.length);

  // Markdown
  const md = parseMarkdown('# Title\n\npara\n\n## Sub\n\nmore text', 'md');
  assert(md.chapters.length === 2, 'md chapters');
  console.log('MD OK    chapters=%d', md.chapters.length);

  // Paginator invariants
  const layout = { width: 340, height: 520, fontSize: 18, lineHeightPx: 30, charFactor: 0.52 };
  const pages = paginate(txt.segments, layout);
  assert(pages.length > 1, 'pages: ' + pages.length);
  for (let i = 1; i < pages.length; i++) {
    const prev = pages[i - 1];
    const cur = pages[i];
    const prevEnd = prev.segEnd * 100000 + prev.charEnd;
    const curStart = cur.segStart * 100000 + cur.charStart;
    assert(curStart >= prevEnd - 100000, `page ${i} not monotonic: prevEnd=${prevEnd} curStart=${curStart}`);
  }
  assert(pages[0].segStart === 0 && pages[0].charStart === 0, 'first page starts at 0');
  const last = pages[pages.length - 1];
  assert(last.segEnd === txt.segments.length - 1, 'last page ends at final segment');
  const pos = pageForPosition(pages, pages[Math.floor(pages.length / 2)].segStart, 0);
  assert(pos > 0 && pos < pages.length, 'pageForPosition sensible: ' + pos);
  const ch = chapterForSegment(txt.chapters, txt.chapters[txt.chapters.length - 1].segStart + 1);
  assert(ch !== null, 'chapterForSegment finds tail');
  console.log('PAGINATE OK pages=%d', pages.length);

  // Speech helpers
  const speak = pageSpeakText(txt.segments, pages[0]);
  assert(typeof speak === 'string' && speak.length > 0, 'speak text');
  const chunks = chunkForTts('a. '.repeat(800));
  assert(chunks.length > 1, 'chunking long text');
  console.log('SPEECH OK');

  console.log('\nALL PARSER/PAGINATOR TESTS PASSED');
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
