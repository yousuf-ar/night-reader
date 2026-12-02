import { Segment } from '../model/types';

export interface SpeakUnit {
  text: string;
  key: string;
}

export function pageSpeakText(segments: Segment[], page: { segStart: number; charStart: number; segEnd: number; charEnd: number }): string {
  const parts: string[] = [];
  for (let i = page.segStart; i <= page.segEnd && i < segments.length; i++) {
    const seg = segments[i];
    let text = seg.text;
    if (page.segStart === page.segEnd) {
      text = text.slice(page.charStart, page.charEnd);
    } else if (i === page.segStart) {
      text = text.slice(page.charStart);
    } else if (i === page.segEnd) {
      text = text.slice(0, page.charEnd);
    }
    parts.push(text);
  }
  return parts.join(' ').trim();
}

export function chunkForTts(text: string, max = 900): string[] {
  const sentences = text.split(/(?<=[.!?。！？；;:])\s+/);
  const chunks: string[] = [];
  let buf = '';
  for (const s of sentences) {
    if ((buf + ' ' + s).length > max && buf) {
      chunks.push(buf.trim());
      buf = '';
    }
    if (s.length > max) {
      for (let i = 0; i < s.length; i += max) {
        chunks.push(s.slice(i, i + max));
      }
    } else {
      buf += (buf ? ' ' : '') + s;
    }
  }
  if (buf.trim()) {
    chunks.push(buf.trim());
  }
  return chunks.length > 0 ? chunks : [text];
}
