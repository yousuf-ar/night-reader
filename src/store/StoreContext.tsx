import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AsyncStorage } from '../utils/storage';
import {
  Book,
  Bookmark,
  Highlight,
  ReadProgress,
  Settings,
  StoreState,
} from '../model/types';
import { DEFAULT_SETTINGS } from '../theme/themes';

const STORAGE_KEY = 'nightreader.store.v1';

const initialState: StoreState = {
  books: [],
  progresses: {},
  bookmarks: [],
  highlights: [],
  settings: { ...DEFAULT_SETTINGS },
  stats: {},
};

interface StoreApi {
  ready: boolean;
  state: StoreState;
  addBook: (b: Book) => void;
  removeBook: (id: string) => void;
  updateBook: (id: string, patch: Partial<Book>) => void;
  updateProgress: (p: ReadProgress) => void;
  addReadingTime: (bookId: string, seconds: number, charsRead: number) => void;
  addBookmark: (b: Bookmark) => void;
  removeBookmark: (id: string) => void;
  addHighlight: (h: Highlight) => void;
  updateHighlight: (id: string, patch: Partial<Highlight>) => void;
  removeHighlight: (id: string) => void;
  setSettings: (patch: Partial<Settings>) => void;
  clearStats: () => void;
  importState: (s: StoreState) => void;
  bookById: (id: string) => Book | undefined;
}

const StoreContext = createContext<StoreApi | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StoreState>(initialState);
  const [ready, setReady] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as StoreState;
          setState({
            ...initialState,
            ...parsed,
            settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
          });
        }
      } catch (e) {
        // corrupted store: start fresh rather than crash
      }
      setReady(true);
    })();
  }, []);

  const scheduleSave = useCallback((next: StoreState) => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
    }
    saveTimer.current = setTimeout(() => {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    }, 400);
  }, []);

  const mutate = useCallback(
    (fn: (prev: StoreState) => StoreState) => {
      setState(prev => {
        const next = fn(prev);
        scheduleSave(next);
        return next;
      });
    },
    [scheduleSave],
  );

  const api = useMemo<StoreApi>(
    () => ({
      ready,
      state,
      bookById: (id: string) => state.books.find(b => b.id === id),
      addBook: b =>
        mutate(prev =>
          prev.books.some(x => x.id === b.id)
            ? prev
            : { ...prev, books: [b, ...prev.books] },
        ),
      removeBook: id =>
        mutate(prev => ({
          ...prev,
          books: prev.books.filter(b => b.id !== id),
          bookmarks: prev.bookmarks.filter(b => b.bookId !== id),
          highlights: prev.highlights.filter(h => h.bookId !== id),
          progresses: Object.fromEntries(
            Object.entries(prev.progresses).filter(([k]) => k !== id),
          ),
          lastBookId: prev.lastBookId === id ? undefined : prev.lastBookId,
        })),
      updateBook: (id, patch) =>
        mutate(prev => ({
          ...prev,
          books: prev.books.map(b => (b.id === id ? { ...b, ...patch } : b)),
        })),
      updateProgress: p =>
        mutate(prev => ({
          ...prev,
          progresses: { ...prev.progresses, [p.bookId]: p },
          lastBookId: p.bookId,
        })),
      addReadingTime: (bookId, seconds, charsRead) =>
        mutate(prev => {
          const day = localDateString(new Date());
          const stats = { ...prev.stats, [day]: (prev.stats[day] || 0) + seconds };
          const old = prev.progresses[bookId];
          const progresses: Record<string, ReadProgress> = { ...prev.progresses };
          if (old) {
            const totalSeconds = (old.secondsRead || 0) + seconds;
            const oldChars = (old.rate || 200) * ((old.secondsRead || 0) / 60);
            const newChars = oldChars + charsRead;
            progresses[bookId] = {
              ...old,
              secondsRead: totalSeconds,
              rate: totalSeconds > 30 ? Math.max(30, Math.round(newChars / (totalSeconds / 60))) : old.rate || 200,
            };
          }
          return { ...prev, stats, progresses };
        }),
      addBookmark: b =>
        mutate(prev =>
          prev.bookmarks.some(x => x.bookId === b.bookId && x.segIndex === b.segIndex)
            ? prev
            : { ...prev, bookmarks: [b, ...prev.bookmarks] },
        ),
      removeBookmark: id =>
        mutate(prev => ({ ...prev, bookmarks: prev.bookmarks.filter(b => b.id !== id) })),
      addHighlight: h =>
        mutate(prev => ({
          ...prev,
          highlights: [
            ...prev.highlights.filter(
              x => !(x.bookId === h.bookId && x.segIndex === h.segIndex),
            ),
            h,
          ],
        })),
      updateHighlight: (id, patch) =>
        mutate(prev => ({
          ...prev,
          highlights: prev.highlights.map(h => (h.id === id ? { ...h, ...patch } : h)),
        })),
      removeHighlight: id =>
        mutate(prev => ({ ...prev, highlights: prev.highlights.filter(h => h.id !== id) })),
      setSettings: patch =>
        mutate(prev => ({ ...prev, settings: { ...prev.settings, ...patch } })),
      clearStats: () => mutate(prev => ({ ...prev, stats: {} })),
      importState: s =>
        mutate(prev => ({
          ...initialState,
          ...s,
          settings: { ...DEFAULT_SETTINGS, ...(s.settings || {}) },
        })),
    }),
    [ready, state, mutate],
  );

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreApi {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used within StoreProvider');
  }
  return ctx;
}

export function localDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
