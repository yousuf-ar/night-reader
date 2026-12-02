import React, { useCallback, useMemo, useState } from 'react';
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
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import RNFS from 'react-native-fs';
import { Sheet } from '../components/Sheet';
import { useStore } from '../store/StoreContext';
import { getTheme } from '../theme/themes';
import { asArray, parseXml } from '../parsers/xmlhelpers';
import { BookFormat } from '../model/types';
import { importDownloadedFile, libraryDirectory } from '../utils/importer';

interface CatalogPreset {
  name: string;
  url: string;
  note: string;
}

const PRESETS: CatalogPreset[] = [
  {
    name: 'Project Gutenberg',
    url: 'https://m.gutenberg.org/ebooks.opds/',
    note: '70,000+ public domain classics',
  },
  {
    name: 'Feedbooks Public Domain',
    url: 'https://catalog.feedbooks.com/search.atom?lang=en&public=true',
    note: 'Public domain offers from Feedbooks',
  },
  {
    name: 'Standard Ebooks',
    url: 'https://standardebooks.org/feeds/opds/new-releases',
    note: 'Carefully formatted public domain books',
  },
];

interface OpdsEntry {
  id: string;
  title: string;
  author: string;
  summary: string;
  cover?: string;
  downloadUrl?: string;
  format?: BookFormat;
}

function formatFromMimeAndUrl(mime: string, url: string): BookFormat {
  const m = (mime || '').toLowerCase();
  if (m.includes('epub')) {
    return 'epub';
  }
  const u = (url || '').toLowerCase();
  if (u.includes('.epub')) {
    return 'epub';
  }
  if (u.includes('.fb2') || m.includes('fictionbook')) {
    return 'fb2';
  }
  if (u.includes('.htm')) {
    return 'html';
  }
  if (u.includes('.md')) {
    return 'md';
  }
  return 'txt';
}

export function ExploreScreen({ onImported }: { onImported: (bookId: string) => void }) {
  const store = useStore();
  const theme = getTheme(store.state.settings.themeId);
  const [catalog, setCatalog] = useState<CatalogPreset | null>(null);
  const [entries, setEntries] = useState<OpdsEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const openCatalog = useCallback(
    async (preset: CatalogPreset) => {
      setCatalog(preset);
      setLoading(true);
      setError(null);
      setEntries([]);
      try {
        const res = await fetch(preset.url, {
          headers: { Accept: 'application/atom+xml' },
        });
        if (!res.ok) {
          throw new Error(`Catalog responded with HTTP ${res.status}`);
        }
        const xml = await res.text();
        const doc = parseXml(xml);
        const rawEntries = asArray<any>(doc?.feed?.entry ?? doc?.entry);
        const mapped: OpdsEntry[] = rawEntries.map((e, i) => {
          const links = asArray<any>(e.link);
          const acquisition =
            links.find(l => String(l?.['@type'] ?? '').includes('epub')) ||
            links.find(l => String(l?.['@rel'] ?? '').includes('acquisition') && String(l?.['@type'] ?? '').match(/epub|text|xml/)) ||
            links.find(l => String(l?.['@rel'] ?? '').includes('acquisition'));
          const thumb = links.find(l => String(l?.['@rel'] ?? '').includes('thumbnail') || String(l?.['@rel'] ?? '').includes('image'));
          const authors = asArray<any>(e.author)
            .map((a: any) => String(a?.name ?? ''))
            .filter(Boolean);
          const url = String(acquisition?.['@href'] ?? '');
          return {
            id: String(e.id ?? `entry-${i}`),
            title: String(e.title ?? 'Untitled'),
            author: authors.join(', ') || 'Unknown',
            summary:
              typeof e.summary === 'object' ? String(e.summary?.['#text'] ?? '') : String(e.summary ?? e.content ?? ''),
            cover: thumb ? String(thumb?.['@href'] ?? '') : undefined,
            downloadUrl: url || undefined,
            format: url ? formatFromMimeAndUrl(String(acquisition?.['@type'] ?? ''), url) : undefined,
          };
        });
        setEntries(mapped);
        if (mapped.length === 0) {
          setError('The catalog returned no entries (it may require an account or a different URL).');
        }
      } catch (e: any) {
        setError(`Could not load catalog: ${e?.message || 'network error'}`);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const downloadEntry = async (entry: OpdsEntry) => {
    if (!entry.downloadUrl || !entry.format) {
      return;
    }
    setDownloading(entry.id);
    try {
      const dir = `${RNFS.CachesDirectoryPath}/downloads`;
      await RNFS.mkdir(dir);
      const dest = `${dir}/opds-${Date.now()}.${entry.format}`;
      const res = await RNFS.downloadFile({
        fromUrl: entry.downloadUrl,
        toFile: dest,
        headers: { Accept: entry.format === 'epub' ? 'application/epub+zip' : '*/*' },
      }).promise;
      if (res.statusCode && res.statusCode >= 400) {
        throw new Error(`Download failed with HTTP ${res.statusCode}`);
      }
      const book = await importDownloadedFile(dest, libraryDirectory(), entry.format, entry.title);
      store.addBook(book);
      Alert.alert('Added to shelf', `“${book.title}” is ready to read.`);
      onImported(book.id);
    } catch (e: any) {
      Alert.alert('Download failed', e?.message || 'Unknown error');
    } finally {
      setDownloading(null);
    }
  };

  const catalogList = useMemo(
    () => (
      <View style={{ flex: 1 }}>
        <Text style={[styles.sectionTitle, { color: theme.heading }]}>Net library (OPDS)</Text>
        <Text style={[styles.hint, { color: theme.text }]}>
          Browse free e-book catalogs over OPDS/Atom. Downloaded books land on your shelf. Catalogs that
          require an account are not supported in this version.
        </Text>
        {PRESETS.map(p => (
          <TouchableOpacity
            key={p.name}
            style={[styles.catalogCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
            onPress={() => openCatalog(p)}
          >
            <Icon name="public" size={30} color={theme.accent} />
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={{ color: theme.heading, fontWeight: '700', fontSize: 15.5 }}>{p.name}</Text>
              <Text style={{ color: theme.text, fontSize: 12.5, marginTop: 2 }}>{p.note}</Text>
            </View>
            <Icon name="chevron-right" size={22} color={theme.border} />
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[styles.catalogCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={() => setAddOpen(true)}
        >
          <Icon name="add-link" size={30} color={theme.accent} />
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={{ color: theme.heading, fontWeight: '700', fontSize: 15.5 }}>Add custom catalog</Text>
            <Text style={{ color: theme.text, fontSize: 12.5, marginTop: 2 }}>
              Any OPDS/Atom feed URL (experimental)
            </Text>
          </View>
        </TouchableOpacity>
      </View>
    ),
    [theme, openCatalog],
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />
      <View style={styles.header}>
        {catalog ? (
          <TouchableOpacity onPress={() => { setCatalog(null); setEntries([]); }} style={styles.iconBtn}>
            <Icon name="arrow-back" size={22} color={theme.text} />
          </TouchableOpacity>
        ) : null}
        <Text style={[styles.title, { color: theme.heading }]}>{catalog ? catalog.name : 'Explore'}</Text>
      </View>

      {!catalog ? (
        catalogList
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.accent} size="large" />
          <Text style={{ color: theme.text, marginTop: 10 }}>Loading catalog…</Text>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {error ? (
            <Text style={[styles.errorText, { color: '#E06C5B' }]}>{error}</Text>
          ) : null}
          <FlatList
            data={entries}
            keyExtractor={e => e.id}
            contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
            renderItem={({ item }) => (
              <View style={[styles.entryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={[styles.entryCover, { backgroundColor: theme.surfaceAlt }]}>
                  <Icon name="menu-book" size={26} color={theme.accent} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text numberOfLines={2} style={{ color: theme.heading, fontWeight: '700', fontSize: 14.5 }}>
                    {item.title}
                  </Text>
                  <Text numberOfLines={1} style={{ color: theme.accent, fontSize: 12, marginTop: 2 }}>
                    {item.author}
                  </Text>
                  <Text numberOfLines={2} style={{ color: theme.text, fontSize: 11.5, marginTop: 4 }}>
                    {item.summary}
                  </Text>
                  {item.downloadUrl ? (
                    <TouchableOpacity
                      style={[styles.dlBtn, { backgroundColor: theme.accent }]}
                      onPress={() => downloadEntry(item)}
                      disabled={downloading !== null}
                    >
                      {downloading === item.id ? (
                        <ActivityIndicator size="small" color={theme.onAccent} />
                      ) : (
                        <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 12.5 }}>
                          Download {(item.format || '').toUpperCase()}
                        </Text>
                      )}
                    </TouchableOpacity>
                  ) : (
                    <Text style={{ color: theme.border, fontSize: 11.5, marginTop: 6 }}>
                      No direct download link
                    </Text>
                  )}
                </View>
              </View>
            )}
          />
        </View>
      )}

      <Sheet visible={addOpen} onClose={() => setAddOpen(false)} title="Add OPDS catalog" theme={theme} height="38%">
        <Text style={{ color: theme.text, marginBottom: 10 }}>
          Paste the full URL of an OPDS (Atom) catalog feed. Authentication is not supported yet.
        </Text>
        <TextInput
          value={customUrl}
          onChangeText={setCustomUrl}
          placeholder="https://example.org/ebooks.opds/"
          placeholderTextColor={theme.border}
          autoCapitalize="none"
          keyboardType="url"
          style={[styles.urlInput, { color: theme.text, backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
        />
        <TouchableOpacity
          style={[styles.dlBtnFull, { backgroundColor: theme.accent }]}
          onPress={() => {
            const url = customUrl.trim();
            if (!url.startsWith('http')) {
              Alert.alert('Invalid URL', 'Please enter a full http(s) URL.');
              return;
            }
            setAddOpen(false);
            openCatalog({ name: url, url, note: 'Custom catalog' });
            setCustomUrl('');
          }}
        >
          <Text style={{ color: theme.onAccent, fontWeight: '700' }}>Browse catalog</Text>
        </TouchableOpacity>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  iconBtn: {
    padding: 6,
    marginRight: 6,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 6,
  },
  hint: {
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: 14,
  },
  catalogCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    paddingHorizontal: 24,
    paddingBottom: 10,
    fontSize: 13,
  },
  entryCard: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  entryCover: {
    width: 62,
    height: 88,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dlBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    marginTop: 8,
  },
  dlBtnFull: {
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 10,
  },
  urlInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
});

