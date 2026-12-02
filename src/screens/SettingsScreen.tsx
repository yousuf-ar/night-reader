import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import Slider from '@react-native-community/slider';
import DocumentPicker from 'react-native-document-picker';
import { Sheet } from '../components/Sheet';
import { useStore } from '../store/StoreContext';
import { FontFamilyPref, PageAnim, PageMode, Settings } from '../model/types';
import { getTheme, THEMES } from '../theme/themes';
import { exportBackup, readBackupFile } from '../utils/backup';

const VERSION = '0.1.0';

export function SettingsScreen() {
  const store = useStore();
  const theme = getTheme(store.state.settings.themeId);
  const s = store.state.settings;
  const [fontsOpen, setFontsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [licenseOpen, setLicenseOpen] = useState(false);
  const [gestureOpen, setGestureOpen] = useState(false);

  const set = (patch: Partial<Settings>) => store.setSettings(patch);

  const doExport = async () => {
    try {
      const path = await exportBackup(store.state);
      Alert.alert('Backup saved', `Your library was exported to:\n${path}`);
    } catch (e: any) {
      Alert.alert('Backup failed', e?.message || 'Unknown error');
    }
  };

  const doImport = async () => {
    try {
      const picked = await DocumentPicker.pickSingle({ type: [DocumentPicker.types.plainText] });
      const path = (picked.fileCopyUri || picked.uri).replace('file://', '');
      const state = await readBackupFile(path);
      Alert.alert('Restore backup', 'This will replace your current shelf, progress and settings.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: () => {
            store.importState(state);
            Alert.alert('Restored', 'Your backup was restored.');
          },
        },
      ]);
    } catch (e: any) {
      if (!DocumentPicker.isCancel(e)) {
        Alert.alert('Restore failed', e?.message || 'Unknown error');
      }
    }
  };

  const Row = ({
    icon,
    label,
    value,
    onPress,
    last,
  }: {
    icon: string;
    label: string;
    value?: string;
    onPress: () => void;
    last?: boolean;
  }) => (
    <TouchableOpacity onPress={onPress} style={[styles.row, !last && styles.rowBorder]}>
      <Icon name={icon} size={20} color={theme.accent} />
      <Text style={[styles.rowLabel, { color: theme.heading }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: theme.text }]}>{value}</Text>
      <Icon name="chevron-right" size={18} color={theme.border} />
    </TouchableOpacity>
  );

  const SwitchRow = ({
    label,
    value,
    onChange,
  }: {
    label: string;
    value: boolean;
    onChange: (v: boolean) => void;
  }) => (
    <View style={[styles.row, styles.rowBorder]}>
      <Text style={[styles.rowLabel, { color: theme.heading, flex: 1 }]}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: theme.accent }} />
    </View>
  );

  const SliderRow = ({
    label,
    value,
    min,
    max,
    step,
    display,
    onChange,
  }: {
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    display: string;
    onChange: (v: number) => void;
  }) => (
    <View style={[styles.sliderRow, styles.rowBorder]}>
      <View style={styles.sliderHead}>
        <Text style={[styles.rowLabel, { color: theme.heading }]}>{label}</Text>
        <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 13 }}>{display}</Text>
      </View>
      <Slider
        minimumValue={min}
        maximumValue={max}
        step={step}
        value={value}
        minimumTrackTintColor={theme.accent}
        maximumTrackTintColor={theme.border}
        thumbTintColor={theme.accent}
        onSlidingComplete={onChange}
      />
    </View>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ paddingBottom: 90 }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.heading }]}>Settings</Text>
      </View>

      <Text style={[styles.section, { color: theme.accent }]}>Appearance</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={[styles.row, styles.rowBorder]}>
          <Icon name="palette" size={20} color={theme.accent} />
          <Text style={[styles.rowLabel, { color: theme.heading }]}>Theme</Text>
        </View>
        <View style={styles.themeGrid}>
          {THEMES.map(t => {
            const active = t.id === s.themeId;
            return (
              <TouchableOpacity
                key={t.id}
                onPress={() => set({ themeId: t.id })}
                style={[styles.themeCard, { backgroundColor: t.bg, borderColor: active ? t.accent : t.border, borderWidth: active ? 2 : 1 }]}
              >
                <Text style={{ color: t.heading, fontSize: 12, fontWeight: '700' }}>Aa</Text>
                <Text style={{ color: t.text, fontSize: 10.5, marginTop: 4 }} numberOfLines={1}>
                  {t.name}
                </Text>
                {active ? <Icon name="check-circle" size={14} color={t.accent} style={styles.themeCheck} /> : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <Text style={[styles.section, { color: theme.accent }]}>Typography</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Row icon="text-fields" label="Font family" value={s.fontFamily === 'serif' ? 'Serif' : s.fontFamily === 'monospace' ? 'Monospace' : 'System'} onPress={() => setFontsOpen(true)} />
        <SliderRow label="Font size" value={s.fontSize} min={12} max={32} step={1} display={`${s.fontSize} pt`} onChange={v => set({ fontSize: Math.round(v) })} />
        <SliderRow label="Line spacing" value={s.lineHeight} min={1.2} max={2.4} step={0.05} display={`${s.lineHeight.toFixed(2)}×`} onChange={v => set({ lineHeight: Math.round(v * 20) / 20 })} />
      </View>

      <Text style={[styles.section, { color: theme.accent }]}>Reading</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={[styles.row, styles.rowBorder]}>
          <Icon name="menu-book" size={20} color={theme.accent} />
          <Text style={[styles.rowLabel, { color: theme.heading }]}>Page mode</Text>
        </View>
        <View style={styles.segRow}>
          {(['page', 'scroll'] as PageMode[]).map(m => (
            <TouchableOpacity
              key={m}
              onPress={() => set({ pageMode: m })}
              style={[styles.segBtn, { backgroundColor: s.pageMode === m ? theme.accent : theme.surfaceAlt }]}
            >
              <Text style={{ color: s.pageMode === m ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12.5 }}>
                {m === 'page' ? 'Paged' : 'Scrolling'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={[styles.row, styles.rowBorder, styles.rowTop]}>
          <Icon name="animation" size={20} color={theme.accent} />
          <Text style={[styles.rowLabel, { color: theme.heading }]}>Page animation</Text>
        </View>
        <View style={styles.segRow}>
          {(['slide', 'fade', 'none'] as PageAnim[]).map(m => (
            <TouchableOpacity
              key={m}
              onPress={() => set({ pageAnim: m })}
              style={[styles.segBtn, { backgroundColor: s.pageAnim === m ? theme.accent : theme.surfaceAlt }]}
            >
              <Text style={{ color: s.pageAnim === m ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12.5 }}>
                {m === 'slide' ? 'Slide' : m === 'fade' ? 'Fade' : 'None'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={{ height: 12 }} />
        <SwitchRow label="Character-density pagination" value={s.paginationByChar} onChange={v => set({ paginationByChar: v })} />
        <SwitchRow label="Auto-bookmark on exit" value={s.autoBookmark} onChange={v => set({ autoBookmark: v })} />
        <SwitchRow label="Mini progress line" value={s.showMiniBar} onChange={v => set({ showMiniBar: v })} />
        <SliderRow label="Page margins (horizontal)" value={s.marginH} min={8} max={48} step={2} display={`${s.marginH} px`} onChange={v => set({ marginH: Math.round(v) })} />
      </View>

      <Text style={[styles.section, { color: theme.accent }]}>Read aloud (TTS)</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <SliderRow label="Speech rate" value={s.ttsRate} min={0.1} max={1} step={0.05} display={`${s.ttsRate.toFixed(2)}×`} onChange={v => set({ ttsRate: Math.round(v * 20) / 20 })} />
        <SliderRow label="Pitch" value={s.ttsPitch} min={0.5} max={2} step={0.1} display={`${s.ttsPitch.toFixed(1)}`} onChange={v => set({ ttsPitch: Math.round(v * 10) / 10 })} />
      </View>

      <Text style={[styles.section, { color: theme.accent }]}>Library</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Row icon="backup" label="Export backup (JSON)" onPress={doExport} />
        <Row icon="restore" label="Restore from backup" onPress={doImport} last />
      </View>

      <Text style={[styles.section, { color: theme.accent }]}>Help</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Row icon="touch-app" label="Touch gestures" onPress={() => setGestureOpen(true)} />
        <Row icon="info" label={`About Night Reader ${VERSION}`} onPress={() => setAboutOpen(true)} />
        <Row icon="gavel" label="Open-source licenses" onPress={() => setLicenseOpen(true)} last />
      </View>
      <View style={styles.foossNote}>
        <Text style={{ color: theme.text, fontSize: 11.5, textAlign: 'center' }}>
          Night Reader is free and open-source software (MIT). No tracking, no ads, works offline.
        </Text>
      </View>

      {/* font family sheet */}
      <Sheet visible={fontsOpen} onClose={() => setFontsOpen(false)} title="Font family" theme={theme} height="36%">
        {(
          [
            ['system', 'System default'],
            ['serif', 'Serif'],
            ['monospace', 'Monospace'],
          ] as [FontFamilyPref, string][]
        ).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={styles.optionRow}
            onPress={() => {
              set({ fontFamily: key });
              setFontsOpen(false);
            }}
          >
            <Text style={{ color: theme.text, flex: 1 }}>{label}</Text>
            {s.fontFamily === key ? <Icon name="check" size={20} color={theme.accent} /> : null}
          </TouchableOpacity>
        ))}
      </Sheet>

      {/* gestures sheet */}
      <Sheet visible={gestureOpen} onClose={() => setGestureOpen(false)} title="Touch gestures" theme={theme} height="52%">
        {[
          ['Tap left zone', 'Previous page'],
          ['Tap center', 'Show / hide menu'],
          ['Tap right zone', 'Next page'],
          ['Long-press paragraph', 'Highlight & note options'],
          ['Drag bottom slider', 'Jump to any page'],
          ['Pull shelf down (empty)', 'Import a book'],
        ].map(([g, d]) => (
          <View key={g} style={styles.gestureRow}>
            <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 13.5, width: 150 }}>{g}</Text>
            <Text style={{ color: theme.text, flex: 1, fontSize: 13.5 }}>{d}</Text>
          </View>
        ))}
      </Sheet>

      {/* about sheet */}
      <Sheet visible={aboutOpen} onClose={() => setAboutOpen(false)} title="About" theme={theme} height="70%">
        <Text style={{ color: theme.heading, fontWeight: '800', fontSize: 18 }}>Night Reader {VERSION}</Text>
        <Text style={{ color: theme.text, lineHeight: 21, marginTop: 10, fontSize: 13.5 }}>
          A free, open-source, night-first e-book reader for Android, built with React Native. It reads TXT,
          EPUB, HTML, FB2 and Markdown files, tracks your reading, and gets out of your way in the dark.
        </Text>
        <Text style={{ color: theme.text, lineHeight: 21, marginTop: 12, fontSize: 13.5 }}>
          Night Reader is an independent clean-room project. It is not affiliated with, derived from, or
          endorsed by Moon+ Reader or Flyersoft. All code and artwork are original, released under the MIT
          license.
        </Text>
        <View style={{ marginTop: 16 }}>
          <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 13 }}>Roadmap highlights</Text>
          {[
            'True page-curl animation & volume-key page turning',
            'PDF / DjVu / MOBI & comic book formats',
            'Precise text-selection highlights & inline notes',
            'OPDS authentication, WebDAV & cloud sync',
            'Hyphenation, custom font import, app widgets',
          ].map(r => (
            <Text key={r} style={{ color: theme.text, fontSize: 13, marginTop: 6 }}>
              • {r}
            </Text>
          ))}
        </View>
      </Sheet>

      {/* license sheet */}
      <Sheet visible={licenseOpen} onClose={() => setLicenseOpen(false)} title="Open-source licenses" theme={theme} height="76%">
        {[
          ['React Native', 'MIT License — Meta Platforms'],
          ['JSZip', 'MIT — Julien Bouquetré & contributors'],
          ['fast-xml-parser', 'MIT — Amit Gupta & contributors'],
          ['react-native-fs', 'MIT — Johannes Lumpe & contributors'],
          ['react-native-document-picker', 'MIT — Ely Alvaro Reimer & contributors'],
          ['@react-native-async-storage/async-storage', 'MIT — React Native Community'],
          ['@react-native-community/slider', 'MIT — React Native Community'],
          ['react-native-tts', 'MIT — Anton Krasov & contributors'],
          ['react-native-vector-icons', 'MIT — Joel Arvidsson & contributors'],
          ['Material Design Icons', 'Apache 2.0 — Google'],
        ].map(([lib, lic]) => (
          <View key={lib} style={{ marginBottom: 12 }}>
            <Text style={{ color: theme.heading, fontWeight: '700', fontSize: 13.5 }}>{lib}</Text>
            <Text style={{ color: theme.text, fontSize: 12.5 }}>{lic}</Text>
          </View>
        ))}
        <Text style={{ color: theme.text, fontSize: 12, marginTop: 6 }}>
          Full license texts are included in the source repository (NOTICE.md).
        </Text>
      </Sheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 6,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  section: {
    paddingHorizontal: 24,
    marginTop: 18,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  card: {
    marginHorizontal: 24,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128,128,128,0.18)',
  },
  rowTop: {
    marginTop: 6,
  },
  rowLabel: {
    marginLeft: 12,
    fontSize: 14.5,
  },
  rowValue: {
    fontSize: 13,
    marginLeft: 'auto',
    marginRight: 8,
  },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 14,
  },
  themeCard: {
    flexGrow: 1,
    flexBasis: '30%',
    borderRadius: 10,
    padding: 10,
    minHeight: 58,
  },
  themeCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  segRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 12,
  },
  segBtn: {
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 9,
  },
  sliderRow: {
    paddingVertical: 6,
  },
  sliderHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
  },
  gestureRow: {
    flexDirection: 'row',
    paddingVertical: 10,
  },
  foossNote: {
    marginTop: 18,
    paddingHorizontal: 30,
  },
});
