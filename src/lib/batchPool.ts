import type { SupportedLocale } from './i18nTypes';

export interface ImageTargetPreset {
  id: 'discord' | 'email' | 'web-hero';
  targetMb: number;
  sizeLabel: string;
}

export const IMAGE_TARGET_PRESETS: readonly ImageTargetPreset[] = [
  { id: 'discord', targetMb: 9.8, sizeLabel: '< 10 MB' },
  { id: 'email', targetMb: 24.5, sizeLabel: '< 25 MB' },
  { id: 'web-hero', targetMb: 0.49, sizeLabel: '< 500 KB' },
] as const;

export interface EngineLocaleCopy {
  targetPresetsTitle: string;
  presetDiscord: string;
  presetEmail: string;
  presetWebHero: string;
  customTargetLabel: string;
  customTargetClear: string;
  processingOf: (current: number, total: number) => string;
  downloadAllZip: (count: number) => string;
  offlineReadyToast: string;
  unitKb: string;
  unitMb: string;
}

const ENGINE_COPY: Record<SupportedLocale, EngineLocaleCopy> = {
  en: {
    targetPresetsTitle: 'Target-Size Presets',
    presetDiscord: 'Discord',
    presetEmail: 'Email',
    presetWebHero: 'Web Hero',
    customTargetLabel: 'Custom Target Size',
    customTargetClear: 'Auto',
    processingOf: (current, total) => `Processing ${current} of ${total}…`,
    downloadAllZip: (count) => `Download All (.zip) · ${count}`,
    offlineReadyToast: 'App ready for offline use',
    unitKb: 'KB',
    unitMb: 'MB',
  },
  tl: {
    targetPresetsTitle: 'Mga Target na Laki',
    presetDiscord: 'Discord',
    presetEmail: 'Email',
    presetWebHero: 'Web Hero',
    customTargetLabel: 'Custom na Target na Laki',
    customTargetClear: 'Auto',
    processingOf: (current, total) => `Pinoproseso ang ${current} sa ${total}…`,
    downloadAllZip: (count) => `I-download Lahat (.zip) · ${count}`,
    offlineReadyToast: 'Handa na ang app para sa offline na gamit',
    unitKb: 'KB',
    unitMb: 'MB',
  },
  zh: {
    targetPresetsTitle: '目标体积预设',
    presetDiscord: 'Discord',
    presetEmail: '邮件附件',
    presetWebHero: '网页头图',
    customTargetLabel: '自定义目标大小',
    customTargetClear: '自动',
    processingOf: (current, total) => `正在处理 ${current} / ${total}…`,
    downloadAllZip: (count) => `全部打包下载 (.zip) · ${count}`,
    offlineReadyToast: '应用已就绪，可离线使用',
    unitKb: 'KB',
    unitMb: 'MB',
  },
  es: {
    targetPresetsTitle: 'Tamaño Objetivo',
    presetDiscord: 'Discord',
    presetEmail: 'Email',
    presetWebHero: 'Web Hero',
    customTargetLabel: 'Tamaño Personalizado',
    customTargetClear: 'Auto',
    processingOf: (current, total) => `Procesando ${current} de ${total}…`,
    downloadAllZip: (count) => `Descargar Todo (.zip) · ${count}`,
    offlineReadyToast: 'App lista para usar sin conexión',
    unitKb: 'KB',
    unitMb: 'MB',
  },
  ja: {
    targetPresetsTitle: '目標サイズプリセット',
    presetDiscord: 'Discord',
    presetEmail: 'メール用',
    presetWebHero: 'Web用',
    customTargetLabel: 'カスタム目標サイズ',
    customTargetClear: '自動',
    processingOf: (current, total) => `${total} 件中 ${current} 件目を処理中…`,
    downloadAllZip: (count) => `すべてダウンロード (.zip) · ${count}`,
    offlineReadyToast: 'オフライン使用の準備ができました',
    unitKb: 'KB',
    unitMb: 'MB',
  },
  ko: {
    targetPresetsTitle: '목표 용량 프리셋',
    presetDiscord: 'Discord',
    presetEmail: '이메일용',
    presetWebHero: '웹 히어로',
    customTargetLabel: '사용자 지정 목표 용량',
    customTargetClear: '자동',
    processingOf: (current, total) => `${total}개 중 ${current}번째 처리 중…`,
    downloadAllZip: (count) => `전체 다운로드 (.zip) · ${count}`,
    offlineReadyToast: '오프라인 사용 준비 완료',
    unitKb: 'KB',
    unitMb: 'MB',
  },
  fr: {
    targetPresetsTitle: 'Cibles de Poids',
    presetDiscord: 'Discord',
    presetEmail: 'Email',
    presetWebHero: 'Web Hero',
    customTargetLabel: 'Taille Personnalisée',
    customTargetClear: 'Auto',
    processingOf: (current, total) => `Traitement ${current} sur ${total}…`,
    downloadAllZip: (count) => `Tout télécharger (.zip) · ${count}`,
    offlineReadyToast: 'Application prête hors ligne',
    unitKb: 'Ko',
    unitMb: 'Mo',
  },
  de: {
    targetPresetsTitle: 'Zielgrößen-Vorlagen',
    presetDiscord: 'Discord',
    presetEmail: 'E-Mail',
    presetWebHero: 'Web-Hero',
    customTargetLabel: 'Eigene Zielgröße',
    customTargetClear: 'Auto',
    processingOf: (current, total) => `Verarbeite ${current} von ${total}…`,
    downloadAllZip: (count) => `Alle herunterladen (.zip) · ${count}`,
    offlineReadyToast: 'App ist offline einsatzbereit',
    unitKb: 'KB',
    unitMb: 'MB',
  },
};

export function getEngineCopy(locale: SupportedLocale): EngineLocaleCopy {
  return ENGINE_COPY[locale] || ENGINE_COPY.en;
}

/**
 * Adaptive concurrency for batch file processing:
 * - Mobile / iOS / low-memory devices run strictly 1 file at a time to avoid tab crashes.
 * - Desktop devices run 2–3 files concurrently depending on logical CPU cores.
 */
export function resolveBatchConcurrency(
  userAgent = '',
  maxTouchPoints = 0,
  viewportWidth = 1280,
  hardwareConcurrency = 4
): number {
  const isMobileUa = /iphone|ipad|ipod|android|mobile|silk/i.test(userAgent);
  const isIpadDesktopUa = /macintosh/i.test(userAgent) && maxTouchPoints > 1;
  if (isMobileUa || isIpadDesktopUa || viewportWidth < 768) {
    return 1;
  }
  if (hardwareConcurrency >= 8) {
    return 3;
  }
  return 2;
}

/**
 * Converts a user-entered target size in KB or MB into a positive MB float (or null if invalid).
 */
export function parseCustomTargetMb(value: string, unit: 'kb' | 'mb'): number | null {
  const parsed = Number(value.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  const mb = unit === 'kb' ? parsed / 1024 : parsed;
  return Math.max(0.02, Math.min(200, Math.round(mb * 1000) / 1000));
}

/**
 * Runs an async task over items with bounded concurrency while respecting AbortSignal.
 */
export async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
  signal?: AbortSignal
): Promise<void> {
  const limit = Math.max(1, Math.min(Math.floor(concurrency), items.length || 1));
  let nextIndex = 0;

  const runner = async () => {
    while (nextIndex < items.length) {
      if (signal?.aborted) return;
      const idx = nextIndex++;
      await worker(items[idx], idx);
    }
  };

  await Promise.all(Array.from({ length: limit }, () => runner()));
}
