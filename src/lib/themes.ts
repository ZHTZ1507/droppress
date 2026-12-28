export type ThemeId = 'obsidian' | 'cyber' | 'emerald' | 'amber' | 'daylight';

export const THEME_STORAGE_KEY = 'droppress.theme.v1';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  subtitle: string;
  mode: 'dark' | 'light';
  swatchPrimary: string;
  swatchSecondary: string;
  canvasBg: string;
  glowCss: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'obsidian',
    name: 'Obsidian Cyan',
    subtitle: 'Default Dark',
    mode: 'dark',
    swatchPrimary: '#06B6D4',
    swatchSecondary: '#6366F1',
    canvasBg: '#090D16',
    glowCss: 'rgba(6, 182, 212, 0.18)',
  },
  {
    id: 'cyber',
    name: 'Cyber Neon',
    subtitle: 'Midnight Violet',
    mode: 'dark',
    swatchPrimary: '#D946EF',
    swatchSecondary: '#8B5CF6',
    canvasBg: '#0A0614',
    glowCss: 'rgba(217, 70, 239, 0.2)',
  },
  {
    id: 'emerald',
    name: 'Emerald Matrix',
    subtitle: 'Hacker Dark',
    mode: 'dark',
    swatchPrimary: '#10B981',
    swatchSecondary: '#34D399',
    canvasBg: '#05110D',
    glowCss: 'rgba(16, 185, 129, 0.18)',
  },
  {
    id: 'amber',
    name: 'Solar Amber',
    subtitle: 'Studio Warm Dark',
    mode: 'dark',
    swatchPrimary: '#F59E0B',
    swatchSecondary: '#EA580C',
    canvasBg: '#120D08',
    glowCss: 'rgba(245, 158, 11, 0.18)',
  },
  {
    id: 'daylight',
    name: 'Pure Daylight',
    subtitle: 'Crisp Light Mode',
    mode: 'light',
    swatchPrimary: '#0284C7',
    swatchSecondary: '#6366F1',
    canvasBg: '#F8FAFC',
    glowCss: 'rgba(56, 189, 248, 0.22)',
  },
];

const THEME_ID_SET = new Set<string>(THEMES.map((t) => t.id));

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_ID_SET.has(value);
}

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function loadThemePreference(): ThemeId {
  if (typeof window === 'undefined') return 'obsidian';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeId(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'obsidian';
}

export function saveThemePreference(id: ThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, id);
  } catch {
    // Ignore storage quota errors
  }
}

export function applyTheme(id: ThemeId): void {
  if (typeof document === 'undefined') return;
  const meta = getThemeMeta(id);
  const root = document.documentElement;
  root.dataset.theme = meta.id;
  if (meta.mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', meta.canvasBg);
  }
}
