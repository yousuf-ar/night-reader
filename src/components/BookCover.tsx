import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Book } from '../model/types';
import { formatPercent } from '../utils/format';
import { hashString, initialsOf } from '../utils/format';

const PALETTES: Array<[string, string, string]> = [
  ['#0E2A47', '#123B66', '#4FA8E8'],
  ['#132F4C', '#0B2038', '#6FB6F2'],
  ['#0F3D3A', '#0A2A28', '#57B98A'],
  ['#3A2A0E', '#2A1D08', '#E8B84F'],
  ['#2E1040', '#1F0A2E', '#B08BE8'],
  ['#401018', '#2E0A10', '#E87B9B'],
  ['#102A0E', '#0A1E08', '#7BC96F'],
  ['#232323', '#161616', '#9AA7B4'],
  ['#0E2440', '#081A30', '#8CCBF7'],
  ['#301B0A', '#241206', '#E89B4F'],
];

interface Props {
  book: Book;
  width: number;
  height: number;
  showProgress?: boolean;
  progress?: number;
  finished?: boolean;
}

export function BookCover({ book, width, height, showProgress, progress, finished }: Props) {
  const [bg, bgAlt, accent] = PALETTES[hashString(book.id + book.title) % PALETTES.length];
  const initials = initialsOf(book.title || 'Untitled');
  const words = (book.title || 'Untitled').split(/\s+/);

  return (
    <View
      style={[
        styles.cover,
        {
          width,
          height,
          backgroundColor: bg,
          borderRadius: Math.max(6, width * 0.06),
        },
      ]}
    >
      <View style={[styles.band, { backgroundColor: bgAlt }]} />
      <Text style={[styles.initials, { color: accent, fontSize: width * 0.3 }]}>
        {initials}
      </Text>
      <View style={styles.titleBlock}>
        <Text numberOfLines={3} style={[styles.title, { fontSize: Math.max(9, width * 0.085) }]}>
          {words.slice(0, 6).join(' ')}
        </Text>
        <Text numberOfLines={1} style={[styles.author, { fontSize: Math.max(7, width * 0.062), color: accent }]}>
          {book.author}
        </Text>
      </View>
      {finished ? (
        <View style={[styles.flag, { backgroundColor: accent }]}>
          <Text style={styles.flagText}>READ</Text>
        </View>
      ) : showProgress && progress !== undefined && progress > 0 ? (
        <View style={styles.progressWrap}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%`, backgroundColor: accent }]} />
          </View>
          <Text style={styles.progressText}>{formatPercent(progress)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  band: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '28%',
  },
  initials: {
    fontWeight: '800',
    letterSpacing: 2,
  },
  titleBlock: {
    position: 'absolute',
    bottom: 10,
    left: 8,
    right: 8,
    alignItems: 'center',
  },
  title: {
    color: '#E8F0F8',
    fontWeight: '700',
    textAlign: 'center',
  },
  author: {
    marginTop: 3,
    fontWeight: '500',
    textAlign: 'center',
  },
  flag: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  flagText: {
    color: '#04121F',
    fontSize: 9,
    fontWeight: '800',
  },
  progressWrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  progressTrack: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  progressFill: {
    height: 3,
    borderRadius: 2,
  },
  progressText: {
    color: '#DCE8F2',
    fontSize: 9,
    marginLeft: 6,
    fontWeight: '600',
  },
});
