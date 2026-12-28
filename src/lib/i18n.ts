import {
  LOCALE_META,
  LOCALE_STORAGE_KEY,
  fmt,
  type LocalePreference,
  type SupportedLocale,
  type Translations,
} from './i18nTypes';
import { LOCALE_EN, LOCALE_ES, LOCALE_TL, LOCALE_ZH } from './locales/a';
import { LOCALE_DE, LOCALE_FR, LOCALE_JA, LOCALE_KO } from './locales/b';
import type { FileKind, Preset } from './types';

export { LOCALE_META, LOCALE_STORAGE_KEY, fmt };
export type { LocalePreference, SupportedLocale, Translations };

export const TRANSLATIONS: Record<SupportedLocale, Translations> = {
  en: LOCALE_EN,
  tl: LOCALE_TL,
  zh: LOCALE_ZH,
  es: LOCALE_ES,
  ja: LOCALE_JA,
  ko: LOCALE_KO,
  fr: LOCALE_FR,
  de: LOCALE_DE,
};

export function getPresetDisplay(preset: Preset, t: Translations): { name: string; description: string } {
  switch (preset.id) {
    case 'discord-10':
      return { name: preset.name, description: t.presetDiscord10Desc };
    case 'discord-25':
      return { name: preset.name, description: t.presetDiscord25Desc };
    case 'email-20':
      return { name: preset.name, description: t.presetEmail20Desc };
    case 'webp-80':
      return { name: preset.name, description: t.presetWebp80Desc };
    case 'avif-65':
      return { name: preset.name, description: t.presetAvif65Desc };
    case 'privacy-jpeg':
      return { name: t.presetCleanJpegName, description: t.presetCleanJpegDesc };
    default:
      return { name: preset.name, description: preset.description };
  }
}

export function getKindDisplayLabel(kind: FileKind, t: Translations): string {
  switch (kind) {
    case 'image':
      return t.kindImage;
    case 'pdf':
      return t.kindPdf;
    case 'video':
      return t.kindVideo;
    case 'gif':
      return t.kindGif;
    default:
      return t.kindUnsupported;
  }
}

export function getDetectedLangDisplay(detected: { code: string; label: string }, t: Translations): string {
  if (detected.code === '—') return t.langNoText;
  if (detected.label === 'English (default)') return t.langEnglishDefault;
  switch (detected.code) {
    case 'en':
      return t.langEnglish;
    case 'tl':
      return t.langTagalog;
    case 'zh':
      return t.langChinese;
    case 'es':
      return t.langSpanish;
    case 'ja':
      return t.langJapanese;
    case 'ko':
      return t.langKorean;
    case 'fr':
      return t.langFrench;
    case 'de':
      return t.langGerman;
    default:
      return detected.label;
  }
}

export function matchBrowserLocale(candidates: readonly string[]): SupportedLocale {
  for (const raw of candidates) {
    const code = (raw || '').toLowerCase().trim();
    if (!code) continue;
    const prefix = code.split(/[-_]/)[0];
    if (prefix === 'en') return 'en';
    if (prefix === 'tl' || prefix === 'fil') return 'tl';
    if (prefix === 'zh') return 'zh';
    if (prefix === 'es') return 'es';
    if (prefix === 'ja') return 'ja';
    if (prefix === 'ko') return 'ko';
    if (prefix === 'fr') return 'fr';
    if (prefix === 'de') return 'de';
  }
  return 'en';
}

export function detectSystemLocale(): SupportedLocale {
  if (typeof navigator === 'undefined') return 'en';
  const list =
    Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages
      : [navigator.language];
  return matchBrowserLocale(list);
}

export function resolveLocale(pref: LocalePreference): SupportedLocale {
  return pref === 'auto' ? detectSystemLocale() : pref;
}

export function loadLocalePreference(): LocalePreference {
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (
      saved === 'auto' ||
      saved === 'en' ||
      saved === 'tl' ||
      saved === 'zh' ||
      saved === 'es' ||
      saved === 'ja' ||
      saved === 'ko' ||
      saved === 'fr' ||
      saved === 'de'
    ) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function saveLocalePreference(pref: LocalePreference): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, pref);
  } catch {
    // ignore storage errors
  }
}
