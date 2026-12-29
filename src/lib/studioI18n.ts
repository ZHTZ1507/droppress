import type { SupportedLocale } from './i18nTypes';
import type { StudioTranslations } from './studioI18nTypes';
import { STUDIO_EN, STUDIO_ES, STUDIO_TL, STUDIO_ZH } from './studioLocalesA';
import { STUDIO_DE, STUDIO_FR, STUDIO_JA, STUDIO_KO } from './studioLocalesB';
import type { ThemeId } from './themes';

export type { StudioTranslations };

export const STUDIO_TRANSLATIONS: Record<SupportedLocale, StudioTranslations> = {
  en: STUDIO_EN,
  tl: STUDIO_TL,
  zh: STUDIO_ZH,
  es: STUDIO_ES,
  ja: STUDIO_JA,
  ko: STUDIO_KO,
  fr: STUDIO_FR,
  de: STUDIO_DE,
};

export function getLocalizedThemeDisplay(
  id: ThemeId,
  s: StudioTranslations
): { name: string; subtitle: string } {
  switch (id) {
    case 'obsidian':
      return { name: s.themeObsidianName, subtitle: s.themeObsidianSub };
    case 'cyber':
      return { name: s.themeCyberName, subtitle: s.themeCyberSub };
    case 'emerald':
      return { name: s.themeEmeraldName, subtitle: s.themeEmeraldSub };
    case 'amber':
      return { name: s.themeAmberName, subtitle: s.themeAmberSub };
    case 'daylight':
      return { name: s.themeDaylightName, subtitle: s.themeDaylightSub };
  }
}

