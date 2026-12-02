import React, { useState } from 'react';
import {
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { ExploreScreen } from './src/screens/ExploreScreen';
import { ReaderScreen } from './src/screens/ReaderScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { ShelfScreen } from './src/screens/ShelfScreen';
import { StatsScreen } from './src/screens/StatsScreen';
import { StoreProvider, useStore } from './src/store/StoreContext';
import { getTheme } from './src/theme/themes';

type TabKey = 'shelf' | 'explore' | 'stats' | 'settings';

const TABS: { key: TabKey; label: string; icon: string }[] = [
  { key: 'shelf', label: 'Shelf', icon: 'local-library' },
  { key: 'explore', label: 'Explore', icon: 'explore' },
  { key: 'stats', label: 'Stats', icon: 'insights' },
  { key: 'settings', label: 'Settings', icon: 'settings' },
];

function Root() {
  const store = useStore();
  const theme = getTheme(store.state.settings.themeId);
  const [tab, setTab] = useState<TabKey>('shelf');
  const [readerBookId, setReaderBookId] = useState<string | null>(null);
  const [pendingExploreBook, setPendingExploreBook] = useState<string | null>(null);

  if (store.ready === false) {
    return (
      <View style={[styles.boot, { backgroundColor: theme.bg }]}>
        <Icon name="nights-stay" size={44} color={theme.accent} />
        <Text style={{ color: theme.heading, fontSize: 18, fontWeight: '800', marginTop: 12 }}>
          Night Reader
        </Text>
      </View>
    );
  }

  if (readerBookId) {
    return <ReaderScreen bookId={readerBookId} onClose={() => setReaderBookId(null)} />;
  }

  const openBook = (id: string) => {
    if (pendingExploreBook) {
      setPendingExploreBook(null);
    }
    setReaderBookId(id);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />
      <View style={{ flex: 1, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0 }}>
        {tab === 'shelf' ? <ShelfScreen onOpenBook={openBook} /> : null}
        {tab === 'explore' ? <ExploreScreen onImported={() => {}} /> : null}
        {tab === 'stats' ? <StatsScreen /> : null}
        {tab === 'settings' ? <SettingsScreen /> : null}
      </View>

      <View style={[styles.tabbar, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {TABS.map(t => {
          const active = tab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={styles.tabBtn}
              onPress={() => setTab(t.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Icon name={t.icon} size={22} color={active ? theme.accent : theme.border} />
              <Text
                style={{
                  color: active ? theme.accent : theme.text,
                  fontSize: 10.5,
                  marginTop: 3,
                  fontWeight: active ? '700' : '400',
                }}
              >
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Root />
    </StoreProvider>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabbar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: 6,
    paddingTop: 6,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
});
