import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { BookCover } from '../components/BookCover';
import { Sheet } from '../components/Sheet';
import RNFS from 'react-native-fs';
import { Book } from '../model/types';
import { useStore } from '../store/StoreContext';
import { getTheme } from '../theme/themes';
import { formatBytes, formatDuration, formatPercent } from '../utils/format';
import { pickAndImportBook, libraryDirectory } from '../utils/importer';

type SortKey = 'recent' | 'title' | 'author' | 'progress';
type FilterKey = 'all' | 'reading' | 'finished' | string;

export function ShelfScreen({ onOpenBook }: { onOpenBook: (id: string) => void }) {
  const store = useStore();
  const theme = getTheme(store.state.settings.themeId);
  const { width } = useWindowDimensions();
  const [sort, setSort] = useState<SortKey>('recent');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [grid, setGrid] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [menuBook, setMenuBook] = useState<Book | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupDraft, setGroupDraft] = useState('');

  const cols = width > 720 ? 3 : 2;
  const coverW = Math.floor((width - 24 * 2 - 14 * (cols - 1)) / cols);
  const coverH = Math.round(coverW * 1.5);

  const groups = useMemo(() => {
    const set = new Set<string>();
    store.state.books.forEach(b => {
      if (b.group) {
        set.add(b.group);
      }
    });
    return Array.from(set);
  }, [store.state.books]);

  const visible = useMemo(() => {
    let list = [...store.state.books];
    if (filter === 'reading') {
      list = list.filter(b => !b.finished);
    } else if (filter === 'finished') {
      list = list.filter(b => b.finished);
    } else if (filter !== 'all') {
      list = list.filter(b => b.group === filter);
    }
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        b => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q),
      );
    }
    const prog = (id: string) => store.state.progresses[id]?.percent ?? 0;
    switch (sort) {
      case 'title':
        list.sort((a, b) => a.title.localeCompare(b.title));
        break;
      case 'author':
        list.sort((a, b) => a.author.localeCompare(b.author));
        break;
      case 'progress':
        list.sort((a, b) => prog(b.id) - prog(a.id));
        break;
      default:
        list.sort((a, b) => b.importedAt - a.importedAt);
    }
    return list;
  }, [store.state.books, store.state.progresses, sort, filter, search]);

  const lastBook = useMemo(() => {
    const id = store.state.lastBookId;
    return id ? store.state.books.find(b => b.id === id && !b.finished) : undefined;
  }, [store.state.lastBookId, store.state.books]);

  const onImport = async () => {
    setBusy(true);
    try {
      const result = await pickAndImportBook(
        libraryDirectory(),
        id => store.state.books.some(b => b.id === id),
      );
      if (result) {
        store.addBook(result.book);
        if (result.warning) {
          Alert.alert('Imported with a note', result.warning);
        }
      }
    } catch (e: any) {
      Alert.alert('Import failed', e?.message || 'Unknown error');
    } finally {
      setBusy(false);
    }
  };

  const filters: { key: FilterKey; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'reading', label: 'Reading' },
    { key: 'finished', label: 'Finished' },
    ...groups.map(g => ({ key: g, label: g })),
  ];

  const renderBook = ({ item }: { item: Book }) => {
    const progress = store.state.progresses[item.id];
    if (grid) {
      return (
        <TouchableOpacity
          style={styles.gridCell}
          onPress={() => onOpenBook(item.id)}
          onLongPress={() => setMenuBook(item)}
        >
          <BookCover
            book={item}
            width={coverW}
            height={coverH}
            showProgress
            progress={progress?.percent}
            finished={item.finished}
          />
          <Text numberOfLines={2} style={[styles.cellTitle, { color: theme.heading }]}>
            {item.title}
          </Text>
          <Text style={[styles.cellProgress, { color: theme.text }]}>
            {item.finished ? 'Finished' : formatPercent(progress?.percent || 0)}
          </Text>
        </TouchableOpacity>
      );
    }
    return (
      <TouchableOpacity
        style={[styles.listRow, { backgroundColor: theme.surface, borderColor: theme.border }]}
        onPress={() => onOpenBook(item.id)}
        onLongPress={() => setMenuBook(item)}
      >
        <BookCover book={item} width={52} height={78} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text numberOfLines={1} style={[styles.listTitle, { color: theme.heading }]}>
            {item.title}
          </Text>
          <Text numberOfLines={1} style={[styles.listAuthor, { color: theme.accent }]}>
            {item.author}
          </Text>
          <View style={[styles.listTrack, { backgroundColor: theme.surfaceAlt }]}>
            <View
              style={[
                styles.listFill,
                { width: `${Math.round((progress?.percent || 0) * 100)}%`, backgroundColor: theme.accent },
              ]}
            />
          </View>
          <Text style={[styles.listMeta, { color: theme.text }]}>
            {item.finished ? 'Finished' : formatPercent(progress?.percent || 0)} ·{' '}
            {formatBytes(item.sizeBytes)}
          </Text>
        </View>
        <Icon name="chevron-right" size={22} color={theme.border} />
      </TouchableOpacity>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />
      <View style={[styles.header, { paddingTop: 8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Icon name="nights-stay" size={22} color={theme.accent} />
          <Text style={[styles.wordmark, { color: theme.heading }]}>Night Reader</Text>
        </View>
        <View style={styles.headerBtns}>
          <TouchableOpacity onPress={() => setGrid(v => !v)} style={styles.iconBtn}>
            <Icon name={grid ? 'view-list' : 'grid-view'} size={22} color={theme.text} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setSortOpen(true)} style={styles.iconBtn}>
            <Icon name="sort" size={22} color={theme.text} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchRow}>
        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Icon name="search" size={18} color={theme.border} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search title or author"
            placeholderTextColor={theme.border}
            style={[styles.searchInput, { color: theme.text }]}
          />
        </View>
      </View>

      <View style={styles.chips}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={filters}
          keyExtractor={f => String(f.key)}
          renderItem={({ item }) => {
            const active = filter === item.key;
            return (
              <TouchableOpacity
                onPress={() => setFilter(item.key)}
                style={[
                  styles.chip,
                  { backgroundColor: active ? theme.accent : theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={{ color: active ? theme.onAccent : theme.text, fontSize: 12.5, fontWeight: '600' }}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {lastBook ? (
        <TouchableOpacity
          style={[styles.hero, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={() => onOpenBook(lastBook.id)}
        >
          <BookCover book={lastBook} width={54} height={80} />
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={{ color: theme.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>
              CONTINUE READING
            </Text>
            <Text numberOfLines={1} style={{ color: theme.heading, fontWeight: '700', fontSize: 16, marginTop: 3 }}>
              {lastBook.title}
            </Text>
            <Text style={{ color: theme.text, fontSize: 12.5, marginTop: 3 }}>
              {formatPercent(store.state.progresses[lastBook.id]?.percent || 0)} ·{' '}
              {formatDuration(store.state.progresses[lastBook.id]?.secondsRead || 0)} so far
            </Text>
          </View>
          <Icon name="play-circle-outline" size={30} color={theme.accent} />
        </TouchableOpacity>
      ) : null}

      {visible.length === 0 ? (
        <View style={styles.empty}>
          <Icon name="auto-stories" size={52} color={theme.border} />
          <Text style={{ color: theme.text, marginTop: 12, textAlign: 'center' }}>
            Your shelf is empty.{'\n'}Import a TXT, EPUB, HTML, FB2 or Markdown file to begin.
          </Text>
          <TouchableOpacity style={[styles.emptyBtn, { backgroundColor: theme.accent }]} onPress={onImport}>
            <Text style={{ color: theme.onAccent, fontWeight: '700' }}>Import a book</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={b => b.id}
          numColumns={grid ? cols : 1}
          key={grid ? `grid-${cols}` : 'list'}
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 96 }}
          renderItem={renderBook}
        />
      )}

      {busy && visible.length > 0 ? (
        <View style={styles.busyOverlay} pointerEvents="none">
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : null}

      <TouchableOpacity style={[styles.fab, { backgroundColor: theme.accent }]} onPress={onImport}>
        <Icon name="library-add" size={26} color={theme.onAccent} />
      </TouchableOpacity>

      {/* Sort sheet */}
      <Sheet visible={sortOpen} onClose={() => setSortOpen(false)} title="Sort shelf" theme={theme} height="42%">
        {(
          [
            ['recent', 'Recently imported'],
            ['title', 'Book title'],
            ['author', 'Author'],
            ['progress', 'Reading progress'],
          ] as [SortKey, string][]
        ).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={styles.optionRow}
            onPress={() => {
              setSort(key);
              setSortOpen(false);
            }}
          >
            <Text style={{ color: theme.text, flex: 1 }}>{label}</Text>
            {sort === key ? <Icon name="check" size={20} color={theme.accent} /> : null}
          </TouchableOpacity>
        ))}
      </Sheet>

      {/* Book context menu */}
      <Sheet
        visible={menuBook !== null}
        onClose={() => setMenuBook(null)}
        title={menuBook?.title || ''}
        theme={theme}
        height="50%"
      >
        <TouchableOpacity
          style={styles.optionRow}
          onPress={() => {
            if (menuBook) {
              store.updateBook(menuBook.id, { finished: !menuBook.finished });
            }
            setMenuBook(null);
          }}
        >
          <Icon name={menuBook?.finished ? 'undo' : 'check-circle'} size={20} color={theme.accent} />
          <Text style={{ color: theme.text, marginLeft: 10 }}>
            {menuBook?.finished ? 'Mark as unread' : 'Mark as finished'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.optionRow}
          onPress={() => {
            setGroupDraft(menuBook?.group || '');
            setGroupOpen(true);
          }}
        >
          <Icon name="folder" size={20} color={theme.accent} />
          <Text style={{ color: theme.text, marginLeft: 10 }}>Move to collection</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.optionRow}
          onPress={() => {
            setInfoOpen(true);
          }}
        >
          <Icon name="info-outline" size={20} color={theme.accent} />
          <Text style={{ color: theme.text, marginLeft: 10 }}>Details</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.optionRow}
          onPress={() => {
            if (menuBook) {
              Alert.alert('Remove book', `Remove “${menuBook.title}” from your shelf?`, [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Remove',
                  style: 'destructive',
                  onPress: () => {
                    store.removeBook(menuBook.id);
                    RNFSUnlinkSafe(menuBook.path);
                    setMenuBook(null);
                  },
                },
              ]);
            }
          }}
        >
          <Icon name="delete-outline" size={20} color="#E06C5B" />
          <Text style={{ color: '#E06C5B', marginLeft: 10 }}>Remove from shelf</Text>
        </TouchableOpacity>
      </Sheet>

      {/* Group sheet */}
      <Sheet visible={groupOpen} onClose={() => setGroupOpen(false)} title="Collection" theme={theme} height="34%">
        <Text style={{ color: theme.text, marginBottom: 10 }}>
          Type a collection name (leave empty to remove from any collection).
        </Text>
        <TextInput
          value={groupDraft}
          onChangeText={setGroupDraft}
          placeholder="e.g. Fiction, Work, Study"
          placeholderTextColor={theme.border}
          style={[styles.groupInput, { color: theme.text, backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
        />
        <TouchableOpacity
          style={[styles.groupSave, { backgroundColor: theme.accent }]}
          onPress={() => {
            if (menuBook) {
              store.updateBook(menuBook.id, { group: groupDraft.trim() || undefined });
            }
            setGroupOpen(false);
            setMenuBook(null);
          }}
        >
          <Text style={{ color: theme.onAccent, fontWeight: '700' }}>Save</Text>
        </TouchableOpacity>
      </Sheet>

      {/* Details sheet */}
      <Sheet visible={infoOpen} onClose={() => { setInfoOpen(false); setMenuBook(null); }} title="Details" theme={theme} height="55%">
        {menuBook ? (
          <View>
            {[
              ['Title', menuBook.title],
              ['Author', menuBook.author],
              ['Format', menuBook.format.toUpperCase()],
              ['Size', formatBytes(menuBook.sizeBytes)],
              ['Characters', menuBook.chars ? menuBook.chars.toLocaleString() : '—'],
              ['Language', menuBook.language || '—'],
              ['Collection', menuBook.group || '—'],
              [
                'Progress',
                menuBook.finished
                  ? 'Finished'
                  : formatPercent(store.state.progresses[menuBook.id]?.percent || 0),
              ],
              ['Imported', new Date(menuBook.importedAt).toLocaleString()],
            ].map(([k, v]) => (
              <View key={k} style={styles.detailRow}>
                <Text style={{ color: theme.text, width: 110, fontSize: 13 }}>{k}</Text>
                <Text style={{ color: theme.heading, flex: 1, fontWeight: '600', fontSize: 13 }}>{v}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

function RNFSUnlinkSafe(path: string) {
  RNFS.unlink(path).catch(() => {});
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 10,
  },
  wordmark: {
    fontSize: 19,
    fontWeight: '800',
    marginLeft: 8,
    letterSpacing: 0.3,
  },
  headerBtns: {
    flexDirection: 'row',
  },
  iconBtn: {
    padding: 8,
    marginLeft: 4,
  },
  searchRow: {
    paddingHorizontal: 24,
    paddingBottom: 6,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    paddingVertical: 0,
  },
  chips: {
    paddingHorizontal: 24,
    paddingVertical: 8,
    maxHeight: 44,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginRight: 8,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 24,
    marginTop: 8,
    marginBottom: 4,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingBottom: 60,
  },
  emptyBtn: {
    marginTop: 18,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
  },
  busyOverlay: {
    position: 'absolute',
    top: 120,
    alignSelf: 'center',
  },
  fab: {
    position: 'absolute',
    right: 22,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  gridCell: {
    marginRight: 14,
    marginBottom: 18,
  },
  cellTitle: {
    marginTop: 8,
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 17,
  },
  cellProgress: {
    fontSize: 11.5,
    marginTop: 2,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    marginBottom: 10,
  },
  listTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  listAuthor: {
    fontSize: 12.5,
    marginTop: 1,
  },
  listTrack: {
    height: 3,
    borderRadius: 2,
    marginTop: 8,
    overflow: 'hidden',
  },
  listFill: {
    height: 3,
    borderRadius: 2,
  },
  listMeta: {
    fontSize: 11.5,
    marginTop: 4,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
  },
  detailRow: {
    flexDirection: 'row',
    paddingVertical: 7,
  },
  groupInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  groupSave: {
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 14,
  },
});
