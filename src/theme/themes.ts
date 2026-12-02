import { Settings } from '../model/types';

export interface Theme {
  id: string;
  name: string;
  /** reading surface */
  bg: string;
  text: string;
  heading: string;
  /** subtle UI surfaces */
  surface: string;
  surfaceAlt: string;
  accent: string;
  onAccent: string;
  border: string;
  isDark: boolean;
}

export const THEMES: Theme[] = [
  {
    id: 'night',
    name: 'Night (true black)',
    bg: '#000000',
    text: '#C9D6E3',
    heading: '#EAF2FA',
    surface: '#10161E',
    surfaceAlt: '#18202B',
    accent: '#4FA8E8',
    onAccent: '#04121F',
    border: '#223041',
    isDark: true,
  },
  {
    id: 'midnight-blue',
    name: 'Midnight Blue',
    bg: '#0B1220',
    text: '#BFD3E6',
    heading: '#E6F1FC',
    surface: '#131E31',
    surfaceAlt: '#1B2A42',
    accent: '#6FB6F2',
    onAccent: '#061424',
    border: '#25395B',
    isDark: true,
  },
  {
    id: 'slate',
    name: 'Slate Dim',
    bg: '#15181C',
    text: '#C7CCD2',
    heading: '#ECEFF2',
    surface: '#1D2126',
    surfaceAlt: '#262B31',
    accent: '#5CA8DC',
    onAccent: '#0A1218',
    border: '#343A42',
    isDark: true,
  },
  {
    id: 'paper',
    name: 'Paper White',
    bg: '#FAFAF7',
    text: '#2A2C2F',
    heading: '#101418',
    surface: '#F0F0EC',
    surfaceAlt: '#E6E6E1',
    accent: '#1E6BB8',
    onAccent: '#FFFFFF',
    border: '#D8D8D2',
    isDark: false,
  },
  {
    id: 'sepia',
    name: 'Sepia',
    bg: '#F4ECD8',
    text: '#4A4034',
    heading: '#33291D',
    surface: '#EBE0C6',
    surfaceAlt: '#E0D3B2',
    accent: '#A2662B',
    onAccent: '#FFF7E8',
    border: '#D6C79E',
    isDark: false,
  },
  {
    id: 'forest',
    name: 'Forest Green',
    bg: '#0E1512',
    text: '#C4D4CB',
    heading: '#E4EFE8',
    surface: '#16211C',
    surfaceAlt: '#1F2D25',
    accent: '#57B98A',
    onAccent: '#06130D',
    border: '#284033',
    isDark: true,
  },
];

export const DEFAULT_SETTINGS: Settings = {
  themeId: 'night',
  fontSize: 18,
  lineHeight: 1.65,
  fontFamily: 'serif',
  marginH: 22,
  marginV: 20,
  pageMode: 'page',
  pageAnim: 'slide',
  paginationByChar: false,
  autoBookmark: true,
  showMiniBar: true,
  ttsRate: 0.5,
  ttsPitch: 1.0,
};

export const HIGHLIGHT_COLORS = ['#4FA8E8', '#E8B84F', '#7BC96F', '#E87B9B', '#B08BE8'];

export function getTheme(id: string): Theme {
  return THEMES.find(t => t.id === id) ?? THEMES[0];
}
