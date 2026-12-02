import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Clipboard,
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import RNFS from 'react-native-fs';
import Tts from 'react-native-tts';
import Icon from 'react-native-vector-icons/MaterialIcons';
import Slider from '@react-native-community/slider';
import { Sheet } from '../components/Sheet';
import { ParsedBook } from '../model/types';
import { parseBook } from '../parsers';
import { charFactorFor, chapterForSegment, pageForPosition, paginate, PageInfo } from '../reader/paginate';
import { chunkForTts, pageSpeakText } from '../reader/speech';
import { estimateMinutesLeft, formatPercent, makeId } from '../utils/format';
import { useStore } from '../store/StoreContext';
import { getTheme, HIGHLIGHT_COLORS } from '../theme/themes';

interface Props {
  bookId: string;
  onClose: () => void;
}

export function ReaderScreen({ bookId, onClose }: Props) {
  const store = useStore();
  const { width, height } = useWindowDimensions();
  const theme = getTheme(store.state.settings.themeId);
  const s = store.state.settings;

  const book = store.bookById(bookId);
  const progress = store.state.progresses[bookId];
  const highlights = useMemo(
    () => store.state.highlights.filter(h => h.bookId === bookId),
    [store.state.highlights, bookId],
  );
  const bookmarks = useMemo(
    () => store.state.bookmarks.filter(b => b.bookId === bookId).sort((a, b) => a.segIndex - b.segIndex),
    [store.state.bookmarks, bookId],
  );

  const [parsed, setParsed] = useState<ParsedBook | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [marksOpen, setMarksOpen] = useState(false);
  const [hlSheet, setHlSheet] = useState<{ segIndex: number } | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [ttsActive, setTtsActive] = useState(false);
  const [scrollPercent, setScrollPercent] = useState<number>(0.25);

  const listRef = useRef<FlatList<any>>(null);
  const scrollRef = useRef<ScrollView>(null);
  const lastTickRef = useRef<number>(Date.now());
  const charsSinceTickRef = useRef<number>(0);
  const restoreRef = useRef<boolean>(true);
  const ttsIndexRef = useRef<number>(0);
  const ttsChunksRef = useRef<string[]>([]);

  // ---- load & parse the book -------------------------------------------------
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!book) {
        setError('Book record not found.');
        setLoading(false);
        return;
      }
      try {
        const readFile = (p: string) => RNFS.readFile(p, 'base64');
        const parsedBook = await parseBook(book.path, book.format, readFile, book.title);
        if (!alive) {
          return;
        }
        setParsed(parsedBook);
        if (parsedBook.segments.length > 0) {
          const layout = buildLayout(width, height, s, 'page');
          const pages = paginate(parsedBook.segments, layout);
          const startSeg = progress?.segIndex ?? 0;
          const startChar = progress?.charIndex ?? 0;
          setPage(pageForPosition(pages, startSeg, startChar));
        }
      } catch (e: any) {
        if (alive) {
          setError(e?.message || 'Failed to open this book.');
        }
      } finally {
        if (alive) {
          setLoading(false);
        }
      }
    })();
    return () => {
      alive = false;
      stopTts();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  const layout = useMemo(
    () => buildLayout(width, height, s, s.pageMode),
    [width, height, s.fontSize, s.lineHeight, s.marginH, s.marginV, s.pageMode, s.paginationByChar],
  );

  const pages = useMemo(
    () => (parsed ? paginate(parsed.segments, layout) : []),
    [parsed, layout],
  );

  // jump the FlatList to the restored page once pages are ready
  useEffect(() => {
    if (pages.length > 0 && page > 0) {
      const t = setTimeout(() => {
        try {
          listRef.current?.scrollToIndex({ index: Math.min(page, pages.length - 1), animated: false });
        } catch (e) {
          // list not mounted yet
        }
      }, 120);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages.length]);

  const currentChapter = useMemo(() => {
    if (!parsed) {
      return null;
    }
    const info = pages[Math.min(page, Math.max(0, pages.length - 1))];
    if (!info) {
      return null;
    }
    return chapterForSegment(parsed.chapters, info.segStart);
  }, [parsed, pages, page]);

  // persist progress on page change
  useEffect(() => {
    if (!parsed || pages.length === 0) {
      return;
    }
    const info = pages[Math.min(page, pages.length - 1)];
    if (!info) {
      return;
    }
    const totalChars = parsed.segments.reduce((n, seg) => n + seg.text.length, 0);
    let charAt = 0;
    for (let i = 0; i < info.segStart; i++) {
      charAt += parsed.segments[i].text.length;
    }
    charAt += info.charStart;
    const percent = totalChars > 0 ? Math.min(1, charAt / totalChars) : 0;
    store.updateProgress({
      bookId,
      segIndex: info.segStart,
      charIndex: info.charStart,
      percent,
      updatedAt: Date.now(),
      secondsRead: progress?.secondsRead || 0,
      rate: progress?.rate || 200,
    });
    charsSinceTickRef.current += Math.max(
      0,
      info.charEnd - info.charStart + countCharsBetween(parsed.segments, info.segStart + 1, info.segEnd),
    );
    if (percent >= 0.995 && book && !book.finished) {
      store.updateBook(bookId, { finished: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pages, parsed]);

  // reading-time ticker
  useEffect(() => {
    const t = setInterval(() => {
      const elapsed = (Date.now() - lastTickRef.current) / 1000;
      if (elapsed >= 14) {
        lastTickRef.current = Date.now();
        store.addReadingTime(bookId, Math.round(elapsed), charsSinceTickRef.current);
        charsSinceTickRef.current = 0;
      }
    }, 5000);
    return () => {
      clearInterval(t);
      const elapsed = (Date.now() - lastTickRef.current) / 1000;
      if (elapsed >= 5) {
        store.addReadingTime(bookId, Math.round(elapsed), charsSinceTickRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  // ---- navigation helpers ----------------------------------------------------
  const goToPage = useCallback(
    (index: number, animated = true) => {
      const clamped = Math.max(0, Math.min(pages.length - 1, index));
      setPage(clamped);
      if (s.pageMode === 'page' && s.pageAnim !== 'none') {
        listRef.current?.scrollToIndex({ index: clamped, animated });
      }
    },
    [pages.length, s.pageMode, s.pageAnim],
  );

  const handleTap = (x: number) => {
    const w = width;
    if (x < w * 0.32) {
      goToPage(page - 1);
    } else if (x > w * 0.68) {
      goToPage(page + 1);
    } else {
      setMenuOpen(v => !v);
    }
  };

  const jumpToSegment = useCallback(
    (segIndex: number) => {
      if (!parsed || pages.length === 0) {
        return;
      }
      const idx = pageForPosition(pages, segIndex, 0);
      restoreRef.current = true;
      goToPage(idx, true);
      setScrollPercent(idx / Math.max(1, pages.length - 1));
      setTocOpen(false);
      setMarksOpen(false);
    },
    [parsed, pages, goToPage],
  );

  // ---- highlights / bookmarks ------------------------------------------------
  const segText = (segIndex: number): string =>
    parsed?.segments[segIndex]?.text?.slice(0, 90) || '';

  const addBookmarkHere = () => {
    const info = pages[Math.min(page, Math.max(0, pages.length - 1))];
    if (!info) {
      return;
    }
    store.addBookmark({
      id: makeId('bm'),
      bookId,
      segIndex: info.segStart,
      charIndex: info.charStart,
      label: currentChapter ? `${currentChapter.title} · p${page + 1}` : `Page ${page + 1}`,
      createdAt: Date.now(),
    });
    setMenuOpen(false);
  };

  const autoBookmarkOnExit = () => {
    if (!s.autoBookmark || !parsed || pages.length === 0) {
      return;
    }
    const percent = (page + 1) / pages.length;
    if (percent > 0.02 && percent < 0.98) {
      const info = pages[Math.min(page, pages.length - 1)];
      const close = bookmarks.some(b => Math.abs(b.segIndex - info.segStart) <= 2);
      if (!close) {
        store.addBookmark({
          id: makeId('bm'),
          bookId,
          segIndex: info.segStart,
          charIndex: info.charStart,
          label: `Auto · ${currentChapter?.title || 'Page ' + (page + 1)}`,
          createdAt: Date.now(),
        });
      }
    }
  };

  const applyHighlight = (segIndex: number, color: string | null, note?: string) => {
    if (color === null) {
      const existing = highlights.find(h => h.segIndex === segIndex);
      if (existing) {
        store.removeHighlight(existing.id);
      }
    } else {
      const existing = highlights.find(h => h.segIndex === segIndex);
      if (existing) {
        store.updateHighlight(existing.id, { color, note });
      } else {
        store.addHighlight({
          id: makeId('hl'),
          bookId,
          segIndex,
          color,
          note,
          createdAt: Date.now(),
        });
      }
    }
    setHlSheet(null);
  };

  // ---- TTS --------------------------------------------------------------------
  const stopTts = () => {
    ttsChunksRef.current = [];
    try {
      Tts.stop();
    } catch (e) {
      // engine unavailable
    }
    setTtsActive(false);
  };

  const speakFrom = (startPage: number) => {
    if (!parsed || pages.length === 0) {
      return;
    }
    (async () => {
      try {
        await Tts.getInitStatus();
      } catch (e) {
        Alert.alert('TTS unavailable', 'No text-to-speech engine is available on this device.');
        return;
      }
      try {
        Tts.setDefaultRate(Math.min(1, Math.max(0.1, s.ttsRate)));
        Tts.setDefaultPitch(s.ttsPitch);
        await Tts.stop();
        ttsIndexRef.current = startPage;
        const advance = () => {
          const next = ttsIndexRef.current + 1;
          if (next < pages.length) {
            ttsIndexRef.current = next;
            setPage(next);
            speakPageChunks(next);
          } else {
            setTtsActive(false);
          }
        };
        ttsDoneHandlerRef.current = advance;
        speakPageChunks(startPage);
        setTtsActive(true);
      } catch (e) {
        Alert.alert('TTS unavailable', 'Text-to-speech could not start on this device.');
      }
    })();
  };

  const ttsDoneHandlerRef = useRef<(() => void) | null>(null);
  const ttsListenerRef = useRef<any>(null);

  const speakPageChunks = (pageIndex: number) => {
    const info = pages[Math.min(pageIndex, pages.length - 1)];
    if (!info || !parsed) {
      setTtsActive(false);
      return;
    }
    const text = pageSpeakText(parsed.segments, info);
    const chunks = chunkForTts(text);
    if (ttsListenerRef.current) {
      Tts.removeEventListener('tts-finish', ttsListenerRef.current);
    }
    ttsListenerRef.current = Tts.addEventListener('tts-finish', () => {
      ttsDoneHandlerRef.current?.();
    });
    (async () => {
      for (const c of chunks) {
        await Tts.speak(c);
      }
    })();
  };

  // ---- render -----------------------------------------------------------------
  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <ActivityIndicator color={theme.accent} size="large" />
        <Text style={{ color: theme.text, marginTop: 12 }}>Opening book…</Text>
      </View>
    );
  }

  if (error || !parsed || !book) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <Icon name="error-outline" size={44} color={theme.accent} />
        <Text style={{ color: theme.text, marginTop: 12, textAlign: 'center', paddingHorizontal: 32 }}>
          {error || 'This book could not be opened.'}
        </Text>
        <TouchableOpacity onPress={onClose} style={[styles.errorBtn, { backgroundColor: theme.surface }]}>
          <Text style={{ color: theme.accent, fontWeight: '600' }}>Back to shelf</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (parsed.segments.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <Text style={{ color: theme.text }}>This file contains no readable text.</Text>
        <TouchableOpacity onPress={onClose} style={[styles.errorBtn, { backgroundColor: theme.surface }]}>
          <Text style={{ color: theme.accent, fontWeight: '600' }}>Back to shelf</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const fontFile =
    s.fontFamily === 'serif' ? 'serif' : s.fontFamily === 'monospace' ? 'monospace' : undefined;

  const renderSegment = ({ seg, index }: { seg: { kind: 'h' | 'p'; text: string }; index: number }) => {
    const hl = highlights.find(h => h.segIndex === index);
    return (
      <Pressable
        key={`${index}-seg`}
        onLongPress={() => {
          setNoteDraft(hl?.note || '');
          setHlSheet({ segIndex: index });
        }}
        delayLongPress={350}
      >
        <Text
          selectable
          style={[
            seg.kind === 'h' ? styles.heading : styles.paragraph,
            {
              color: seg.kind === 'h' ? theme.heading : theme.text,
              backgroundColor: hl ? `${hl.color}33` : 'transparent',
              borderRadius: hl ? 4 : 0,
            },
          ]}
        >
          {seg.text}
        </Text>
      </Pressable>
    );
  };

  const pageContent = (info: PageInfo) => {
    const nodes: React.ReactNode[] = [];
    for (let i = info.segStart; i <= info.segEnd && i < parsed.segments.length; i++) {
      const seg = parsed.segments[i];
      let text = seg.text;
      if (info.segStart === info.segEnd) {
        text = text.slice(info.charStart, info.charEnd);
      } else if (i === info.segStart) {
        text = text.slice(info.charStart);
      } else if (i === info.segEnd) {
        text = text.slice(0, info.charEnd);
      }
      if (!text.trim()) {
        continue;
      }
      nodes.push(renderSegment({ seg: { kind: seg.kind, text }, index: i }));
    }
    return nodes;
  };

  const isBookmarked =
    currentChapter !== null &&
    bookmarks.some(b => Math.abs(b.segIndex - (pages[page]?.segStart ?? 0)) <= 1);

  const totalPages = pages.length;
  const percent = s.pageMode === 'page' ? (page + 1) / totalPages : scrollPercent;
  const totalChars = parsed.segments.reduce((n, seg) => n + seg.text.length, 0);
  let charsBeforePage = 0;
  const pinfo = pages[Math.min(page, totalPages - 1)];
  if (pinfo) {
    for (let i = 0; i < pinfo.segStart; i++) {
      charsBeforePage += parsed.segments[i].text.length;
    }
    charsBeforePage += pinfo.charStart;
  }
  const minsLeft = estimateMinutesLeft(totalChars - charsBeforePage, progress?.rate || 200);

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar
        barStyle={theme.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={theme.bg}
      />

      {s.pageMode === 'page' && s.pageAnim !== 'none' ? (
        <FlatList
          ref={listRef}
          data={pages}
          keyExtractor={(_, i) => `page-${i}`}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialNumToRender={2}
          getItemLayout={(_, index) => ({
            length: width,
            offset: width * index,
            index,
          })}
          renderItem={({ item, index }) => (
            <Pressable
              style={{ width, height }}
              onPress={(e) => handleTap(e.nativeEvent.locationX)}
            >
              <View style={[styles.pageInner, { paddingHorizontal: s.marginH, paddingVertical: s.marginV }]}>
                {index === 0 ? (
                  <View style={styles.titleHeader}>
                    <Text style={[styles.bookTitle, { color: theme.heading }]} numberOfLines={1}>
                      {book.title}
                    </Text>
                    <Text style={[styles.bookAuthor, { color: theme.accent }]}>{book.author}</Text>
                  </View>
                ) : null}
                {pageContent(item)}
                <Text style={[styles.pageFooter, { color: theme.border }]}>
                  {index + 1} / {totalPages}
                </Text>
              </View>
            </Pressable>
          )}
          onMomentumScrollEnd={e => {
            const idx = Math.round(e.nativeEvent.contentOffset.x / width);
            if (idx !== page) {
              setPage(idx);
            }
          }}
        />
      ) : s.pageMode === 'page' && s.pageAnim === 'none' ? (
        <Pressable style={{ flex: 1 }} onPress={e => handleTap(e.nativeEvent.locationX)}>
          <View style={[styles.pageInner, { paddingHorizontal: s.marginH, paddingVertical: s.marginV }]}>
            {pinfo ? pageContent(pinfo) : null}
            <Text style={[styles.pageFooter, { color: theme.border }]}>
              {page + 1} / {totalPages}
            </Text>
          </View>
        </Pressable>
      ) : (
        <Pressable onPress={e => handleTap(e.nativeEvent.locationX)}>
          <ScrollView
            ref={scrollRef}
            onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
              const y = e.nativeEvent.contentOffset.y;
              const contentSize = e.nativeEvent.contentSize;
              const layoutMeasurement = e.nativeEvent.layoutMeasurement;
              const denom = Math.max(1, contentSize.height - layoutMeasurement.height);
              setScrollPercent(Math.min(1, Math.max(0, y / denom)));
              if (parsed) {
                const targetChar = (y / Math.max(1, denom)) * totalChars;
                let acc = 0;
                let segIdx = 0;
                for (let i = 0; i < parsed.segments.length; i++) {
                  acc += parsed.segments[i].text.length;
                  if (acc >= targetChar) {
                    segIdx = i;
                    break;
                  }
                  segIdx = i;
                }
                store.updateProgress({
                  bookId,
                  segIndex: segIdx,
                  charIndex: 0,
                  percent: Math.min(1, Math.max(0, y / denom)),
                  updatedAt: Date.now(),
                  secondsRead: progress?.secondsRead || 0,
                  rate: progress?.rate || 200,
                  scrollY: y,
                });
              }
            }}
            scrollEventThrottle={200}
            onContentSizeChange={contentW => {
              void contentW;
            }}
            onLayout={() => {
              if (restoreRef.current && progress?.scrollY && scrollRef.current) {
                restoreRef.current = false;
                setTimeout(() => scrollRef.current?.scrollTo({ y: progress.scrollY!, animated: false }), 250);
              }
            }}
          >
            <View style={{ paddingHorizontal: s.marginH, paddingVertical: s.marginV + 8, minHeight: height * 0.82 }}>
              {parsed.segments.map((seg, i) => renderSegment({ seg, index: i }))}
              <View style={{ height: 80 }} />
            </View>
          </ScrollView>
        </Pressable>
      )}

      {/* mini progress line */}
      {s.showMiniBar && !menuOpen ? (
        <View style={[styles.miniBarWrap, { backgroundColor: 'transparent' }]} pointerEvents="none">
          <View style={[styles.miniBar, { width: `${Math.round(percent * 100)}%`, backgroundColor: theme.accent }]} />
        </View>
      ) : null}

      {/* overlay menu */}
      {menuOpen ? (
        <View style={styles.overlay} pointerEvents="box-none">
          <View style={[styles.topBar, { backgroundColor: 'rgba(10,14,20,0.88)' }]}>
            <TouchableOpacity onPress={() => { autoBookmarkOnExit(); onClose(); }} style={styles.barBtn}>
              <Icon name="arrow-back" size={24} color="#DDE8F2" />
            </TouchableOpacity>
            <View style={styles.titleCenter}>
              <Text style={styles.topTitle} numberOfLines={1}>
                {book.title}
              </Text>
              <Text style={styles.topChapter} numberOfLines={1}>
                {currentChapter?.title || ''}
              </Text>
            </View>
            <TouchableOpacity onPress={addBookmarkHere} style={styles.barBtn}>
              <Icon name={isBookmarked ? 'bookmark' : 'bookmark-border'} size={24} color={isBookmarked ? '#4FA8E8' : '#DDE8F2'} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setTocOpen(true)} style={styles.barBtn}>
              <Icon name="toc" size={24} color="#DDE8F2" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                if (ttsActive) {
                  stopTts();
                } else {
                  speakFrom(page);
                }
              }}
              style={styles.barBtn}
            >
              <Icon name={ttsActive ? 'pause-circle-outline' : 'volume-up'} size={24} color={ttsActive ? '#4FA8E8' : '#DDE8F2'} />
            </TouchableOpacity>
          </View>

          <View style={styles.flex1} />

          <View style={[styles.bottomBar, { backgroundColor: 'rgba(10,14,20,0.88)' }]}>
            <Text style={styles.rangeText}>
              {formatPercent(percent)} · {page + 1}/{totalPages} · ~{minsLeft} min left
            </Text>
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={Math.max(1, totalPages - 1)}
              step={1}
              value={page}
              minimumTrackTintColor="#4FA8E8"
              maximumTrackTintColor="#3A4A5C"
              thumbTintColor="#4FA8E8"
              onSlidingComplete={v => goToPage(Math.round(v), true)}
            />
            <View style={styles.bottomRow}>
              <TouchableOpacity
                onPress={() => jumpToSegment(parsed.chapters[Math.max(0, (currentChapter?.index ?? 1) - 1)].segStart)}
                style={styles.bottomBtn}
              >
                <Icon name="skip-previous" size={22} color="#DDE8F2" />
                <Text style={styles.bottomBtnText}>Prev chapter</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setMarksOpen(true)} style={styles.bottomBtn}>
                <Icon name="bookmarks" size={22} color="#DDE8F2" />
                <Text style={styles.bottomBtnText}>Bookmarks ({bookmarks.length})</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  const next = parsed.chapters[(currentChapter?.index ?? -1) + 1];
                  if (next) {
                    jumpToSegment(next.segStart);
                  }
                }}
                style={styles.bottomBtn}
              >
                <Icon name="skip-next" size={22} color="#DDE8F2" />
                <Text style={styles.bottomBtnText}>Next chapter</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : null}

      {/* TOC sheet */}
      <Sheet visible={tocOpen} onClose={() => setTocOpen(false)} title="Contents" theme={theme}>
        <ScrollView style={{ flex: 1 }}>
          {parsed.chapters.map((c, i) => (
            <TouchableOpacity
              key={`${c.id}-${i}`}
              onPress={() => jumpToSegment(c.segStart)}
              style={[styles.tocRow, { paddingLeft: 8 + (c.level - 1) * 16 }]}
            >
              <Text
                numberOfLines={2}
                style={{
                  color: i === currentChapter?.index ? theme.accent : theme.text,
                  fontWeight: c.level === 1 ? '600' : '400',
                  fontSize: c.level === 1 ? 15 : 13.5,
                }}
              >
                {c.title}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </Sheet>

      {/* Bookmarks sheet */}
      <Sheet visible={marksOpen} onClose={() => setMarksOpen(false)} title="Bookmarks" theme={theme}>
        {bookmarks.length === 0 ? (
          <Text style={{ color: theme.text, marginTop: 8 }}>
            No bookmarks yet. Tap the bookmark icon in the reader menu to add one.
          </Text>
        ) : (
          <ScrollView style={{ flex: 1 }}>
            {bookmarks.map(b => (
              <View key={b.id} style={[styles.markRow, { borderBottomColor: theme.border }]}>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => jumpToSegment(b.segIndex)}>
                  <Text style={{ color: theme.heading, fontWeight: '600' }} numberOfLines={1}>
                    {b.label}
                  </Text>
                  <Text style={{ color: theme.text, fontSize: 12, marginTop: 2 }} numberOfLines={2}>
                    {segText(b.segIndex)}…
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => store.removeBookmark(b.id)} style={styles.barBtn}>
                  <Icon name="delete-outline" size={20} color={theme.text} />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}
      </Sheet>

      {/* Highlight sheet */}
      <Sheet
        visible={hlSheet !== null}
        onClose={() => setHlSheet(null)}
        title="Selection"
        theme={theme}
        height="52%"
      >
        {hlSheet ? (
          <View>
            <Text style={{ color: theme.text, fontStyle: 'italic', marginBottom: 14 }} numberOfLines={4}>
              “{segText(hlSheet.segIndex)}…”
            </Text>
            <Text style={{ color: theme.heading, fontWeight: '700', marginBottom: 8 }}>Highlight color</Text>
            <View style={styles.colorRow}>
              {HIGHLIGHT_COLORS.map(c => {
                const active = highlights.some(h => h.segIndex === hlSheet.segIndex && h.color === c);
                return (
                  <TouchableOpacity
                    key={c}
                    onPress={() => applyHighlight(hlSheet.segIndex, c, noteDraft || undefined)}
                    style={[styles.colorDot, { backgroundColor: c, borderWidth: active ? 2 : 0, borderColor: theme.heading }]}
                  />
                );
              })}
              <TouchableOpacity
                onPress={() => applyHighlight(hlSheet.segIndex, null)}
                style={[styles.colorDot, { backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center' }]}
              >
                <Icon name="close" size={16} color={theme.text} />
              </TouchableOpacity>
            </View>
            <Text style={{ color: theme.heading, fontWeight: '700', marginVertical: 8 }}>Note</Text>
            <TextInput
              value={noteDraft}
              onChangeText={setNoteDraft}
              placeholder="Optional note for this highlight"
              placeholderTextColor={theme.border}
              multiline
              style={[styles.noteInput, { color: theme.text, backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
            />
            <View style={styles.noteActions}>
              <TouchableOpacity
                style={[styles.noteBtn, { backgroundColor: theme.surfaceAlt }]}
                onPress={() => {
                  const text = parsed.segments[hlSheet.segIndex]?.text || '';
                  Clipboard.setString(text);
                  setHlSheet(null);
                }}
              >
                <Text style={{ color: theme.text }}>Copy paragraph</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.noteBtn, { backgroundColor: theme.accent }]}
                onPress={() => {
                  const existing = highlights.find(h => h.segIndex === hlSheet.segIndex);
                  if (existing) {
                    store.updateHighlight(existing.id, { note: noteDraft || undefined });
                    if (!existing) {
                      applyHighlight(hlSheet.segIndex, HIGHLIGHT_COLORS[0], noteDraft || undefined);
                    }
                  } else {
                    applyHighlight(hlSheet.segIndex, HIGHLIGHT_COLORS[0], noteDraft || undefined);
                  }
                  setHlSheet(null);
                }}
              >
                <Text style={{ color: theme.onAccent, fontWeight: '700' }}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

function countCharsBetween(segments: { text: string }[], from: number, to: number): number {
  let n = 0;
  for (let i = from; i < to; i++) {
    n += segments[i]?.text.length || 0;
  }
  return n;
}

function buildLayout(
  width: number,
  height: number,
  s: { fontSize: number; lineHeight: number; marginH: number; marginV: number; paginationByChar: boolean; pageMode: string },
  mode: string,
) {
  const usableH = mode === 'page' ? height - s.marginV * 2 - 28 : height * 1;
  return {
    width: width - s.marginH * 2,
    height: Math.max(200, usableH),
    fontSize: s.fontSize,
    lineHeightPx: s.fontSize * s.lineHeight,
    charFactor: charFactorFor(s.paginationByChar),
  };
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex1: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBtn: {
    marginTop: 18,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  pageInner: {
    flex: 1,
  },
  titleHeader: {
    marginBottom: 18,
    alignItems: 'center',
  },
  bookTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  bookAuthor: {
    fontSize: 12,
    marginTop: 2,
  },
  paragraph: {
    fontSize: 18,
    lineHeight: 30,
    marginBottom: 12,
  },
  heading: {
    fontSize: 22,
    lineHeight: 32,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 10,
  },
  pageFooter: {
    position: 'absolute',
    bottom: 6,
    alignSelf: 'center',
    fontSize: 11,
  },
  miniBarWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
  },
  miniBar: {
    height: 2,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 6,
    paddingHorizontal: 4,
  },
  barBtn: {
    padding: 10,
  },
  titleCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  topTitle: {
    color: '#EAF2FA',
    fontWeight: '700',
    fontSize: 15,
  },
  topChapter: {
    color: '#8FA6BC',
    fontSize: 12,
    marginTop: 1,
  },
  bottomBar: {
    paddingBottom: 18,
    paddingTop: 10,
    paddingHorizontal: 16,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  rangeText: {
    color: '#9FB4C8',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 4,
  },
  slider: {
    width: '100%',
    height: 34,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  bottomBtn: {
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  bottomBtnText: {
    color: '#9FB4C8',
    fontSize: 11,
    marginTop: 2,
  },
  tocRow: {
    paddingVertical: 11,
    paddingRight: 8,
  },
  markRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  colorRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  colorDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  noteInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 70,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  noteActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    gap: 12,
  },
  noteBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 10,
  },
});
