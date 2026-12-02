export type BookFormat = 'txt' | 'epub' | 'html' | 'fb2' | 'md';

export interface Segment {
  /** 'h' = heading, 'p' = paragraph */
  kind: 'h' | 'p';
  text: string;
}

export interface Chapter {
  id: string;
  title: string;
  segStart: number;
  segEnd: number;
  level: number;
}

export interface BookMeta {
  title: string;
  author: string;
  language?: string;
}

export interface ParsedBook {
  segments: Segment[];
  chapters: Chapter[];
  meta: BookMeta;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  format: BookFormat;
  path: string;
  sizeBytes: number;
  importedAt: number;
  group?: string;
  finished?: boolean;
  language?: string;
  chars: number;
}

export interface ReadProgress {
  bookId: string;
  segIndex: number;
  charIndex: number;
  /** 0..1 within the whole book */
  percent: number;
  updatedAt: number;
  secondsRead: number;
  /** measured reading rate, chars per minute */
  rate: number;
  /** scroll offset when in scroll mode */
  scrollY?: number;
}

export interface Bookmark {
  id: string;
  bookId: string;
  segIndex: number;
  charIndex: number;
  label: string;
  createdAt: number;
}

export interface Highlight {
  id: string;
  bookId: string;
  segIndex: number;
  color: string;
  note?: string;
  createdAt: number;
}

export type PageMode = 'page' | 'scroll';
export type PageAnim = 'slide' | 'fade' | 'none';
export type FontFamilyPref = 'system' | 'serif' | 'monospace';

export interface Settings {
  themeId: string;
  fontSize: number;
  lineHeight: number;
  fontFamily: FontFamilyPref;
  marginH: number;
  marginV: number;
  pageMode: PageMode;
  pageAnim: PageAnim;
  paginationByChar: boolean;
  autoBookmark: boolean;
  showMiniBar: boolean;
  ttsRate: number;
  ttsPitch: number;
}

export interface DayStat {
  /** yyyy-mm-dd -> seconds read */
  [date: string]: number;
}

export interface StoreState {
  books: Book[];
  progresses: Record<string, ReadProgress>;
  bookmarks: Bookmark[];
  highlights: Highlight[];
  settings: Settings;
  stats: DayStat;
  lastBookId?: string;
}
