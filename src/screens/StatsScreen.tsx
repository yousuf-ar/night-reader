import React, { useMemo } from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { localDateString, useStore } from '../store/StoreContext';
import { getTheme } from '../theme/themes';
import { formatDuration, formatPercent } from '../utils/format';

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function StatsScreen() {
  const store = useStore();
  const theme = getTheme(store.state.settings.themeId);
  const days = store.state.stats;

  const last14 = useMemo(() => {
    const out: { date: string; label: string; seconds: number }[] = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = localDateString(d);
      out.push({ date: key, label: WEEKDAY_LABELS[d.getDay()], seconds: days[key] || 0 });
    }
    return out;
  }, [days]);

  const totals = useMemo(() => {
    const totalSeconds = Object.values(days).reduce((a, b) => a + b, 0);
    const finished = store.state.books.filter(b => b.finished).length;
    let streak = 0;
    for (let i = 0; ; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = localDateString(d);
      if ((days[key] || 0) > 60) {
        streak += 1;
      } else if (i > 0 || (days[key] || 0) <= 60) {
        break;
      }
    }
    const inProgress = store.state.books.filter(b => !b.finished).length;
    return { totalSeconds, finished, streak, inProgress };
  }, [days, store.state.books]);

  const maxSeconds = Math.max(60, ...last14.map(d => d.seconds));

  const perBook = useMemo(() => {
    return store.state.books
      .map(b => ({ book: b, progress: store.state.progresses[b.id] }))
      .sort((a, b) => (b.progress?.percent ?? 0) - (a.progress?.percent ?? 0))
      .slice(0, 12);
  }, [store.state.books, store.state.progresses]);

  const clearAll = () => {
    store.clearStats();
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ paddingBottom: 90 }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.heading }]}>Statistics</Text>
        <TouchableOpacity onPress={clearAll}>
          <Icon name="delete-sweep" size={22} color={theme.text} />
        </TouchableOpacity>
      </View>

      <View style={styles.statCards}>
        {[
          { icon: 'schedule', label: 'Total time', value: formatDuration(totals.totalSeconds) },
          { icon: 'local-fire-department', label: 'Day streak', value: `${totals.streak}` },
          { icon: 'auto-stories', label: 'Reading now', value: `${totals.inProgress}` },
          { icon: 'check-circle', label: 'Finished', value: `${totals.finished}` },
        ].map(card => (
          <View key={card.label} style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Icon name={card.icon} size={20} color={theme.accent} />
            <Text style={[styles.statValue, { color: theme.heading }]} numberOfLines={1}>
              {card.value}
            </Text>
            <Text style={[styles.statLabel, { color: theme.text }]}>{card.label}</Text>
          </View>
        ))}
      </View>

      <Text style={[styles.sectionTitle, { color: theme.heading }]}>Last 14 days</Text>
      <View style={[styles.chart, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {last14.map(d => (
          <View key={d.date} style={styles.barCol}>
            <View style={styles.barArea}>
              <View
                style={[
                  styles.bar,
                  {
                    height: `${Math.max(2, Math.round((d.seconds / maxSeconds) * 100))}%`,
                    backgroundColor: d.seconds > 0 ? theme.accent : theme.surfaceAlt,
                  },
                ]}
              />
            </View>
            <Text style={[styles.barLabel, { color: theme.text }]}>{d.label}</Text>
          </View>
        ))}
      </View>

      <Text style={[styles.sectionTitle, { color: theme.heading }]}>Books</Text>
      {perBook.length === 0 ? (
        <Text style={[styles.emptyText, { color: theme.text }]}>
          Import books and start reading to see your progress here.
        </Text>
      ) : (
        perBook.map(({ book, progress }) => (
          <View key={book.id} style={[styles.bookRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: theme.heading, fontWeight: '700', fontSize: 14 }}>
                {book.title}
              </Text>
              <View style={[styles.track, { backgroundColor: theme.surfaceAlt }]}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.round((progress?.percent || 0) * 100)}%`,
                      backgroundColor: book.finished ? '#7BC96F' : theme.accent,
                    },
                  ]}
                />
              </View>
              <Text style={{ color: theme.text, fontSize: 11.5, marginTop: 4 }}>
                {book.finished ? 'Finished' : formatPercent(progress?.percent || 0)} ·{' '}
                {formatDuration(progress?.secondsRead || 0)} · {Math.round(progress?.rate || 0)} chars/min
              </Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  statCards: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 18,
    gap: 10,
  },
  statCard: {
    flexGrow: 1,
    flexBasis: '46%',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    paddingHorizontal: 24,
    marginTop: 20,
    marginBottom: 8,
  },
  chart: {
    flexDirection: 'row',
    marginHorizontal: 24,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 16,
    paddingHorizontal: 10,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
  },
  barArea: {
    height: 90,
    justifyContent: 'flex-end',
    width: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  bar: {
    width: 10,
    borderRadius: 5,
  },
  barLabel: {
    fontSize: 10,
    marginTop: 6,
  },
  emptyText: {
    paddingHorizontal: 24,
    fontSize: 13,
    lineHeight: 19,
  },
  bookRow: {
    marginHorizontal: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    marginBottom: 10,
  },
  track: {
    height: 4,
    borderRadius: 2,
    marginTop: 8,
    overflow: 'hidden',
  },
  fill: {
    height: 4,
    borderRadius: 2,
  },
});
