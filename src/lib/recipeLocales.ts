import type { SupportedLocale } from './i18nTypes';
import type { QuickRecipe } from './shareCard';

export interface LocalizedRecipesBundle {
  heading: string;
  recipes: readonly QuickRecipe[];
  samplePdfMeta: string;
}

const RECIPE_LOCALES: Record<SupportedLocale, LocalizedRecipesBundle> = {
  en: {
    heading: 'Quick Recipes',
    samplePdfMeta: '3-Page PDF',
    recipes: [
      {
        id: 'discord-clean',
        title: 'Discord 10MB + Strip Meta',
        subtitle: '9.6 MB cap · 720p · clean metadata',
        badge: 'Video',
      },
      {
        id: 'social-photo',
        title: 'Clean Social Photo + BG + GPS',
        subtitle: 'EXIF/GPS scrub · 1920px · WebP cutout',
        badge: 'Photo',
      },
      {
        id: 'safe-pdf',
        title: 'Safe Merged PDF + Watermark',
        subtitle: 'Combine PDFs · strip meta · stamp ready',
        badge: 'PDF',
      },
      {
        id: 'webp-favicon',
        title: 'WebP 80% + Favicon Pack',
        subtitle: 'Quality 80% · 1280px max · ICO ready',
        badge: 'Web',
      },
    ],
  },
  tl: {
    heading: 'Mabilisang Recipe',
    samplePdfMeta: '3-Pahinang PDF',
    recipes: [
      {
        id: 'discord-clean',
        title: 'Discord 10MB + Linis Meta',
        subtitle: '9.6 MB limit · 720p · walang metadata',
        badge: 'Video',
      },
      {
        id: 'social-photo',
        title: 'Malinis na Larawan + Alis-BG + GPS',
        subtitle: 'Burahin EXIF/GPS · 1920px · WebP cutout',
        badge: 'Larawan',
      },
      {
        id: 'safe-pdf',
        title: 'Ligtas na PDF Merge + Watermark',
        subtitle: 'Pagsamahin · linis meta · handa sa selyo',
        badge: 'PDF',
      },
      {
        id: 'webp-favicon',
        title: 'WebP 80% + Favicon Pack',
        subtitle: 'Kalidad 80% · 1280px max · handang ICO',
        badge: 'Web',
      },
    ],
  },
  zh: {
    heading: '快捷配方',
    samplePdfMeta: '3 页 PDF',
    recipes: [
      {
        id: 'discord-clean',
        title: 'Discord 10MB + 清除元数据',
        subtitle: '上限 9.6 MB · 720p · 隐私净化',
        badge: '视频',
      },
      {
        id: 'social-photo',
        title: '社交照片 + 抠图 + 去 GPS',
        subtitle: '擦除 EXIF/GPS · 1920px · WebP 抠图',
        badge: '照片',
      },
      {
        id: 'safe-pdf',
        title: '安全合并 PDF + 水印',
        subtitle: '多文件合并 · 去元数据 · 随时盖章',
        badge: 'PDF',
      },
      {
        id: 'webp-favicon',
        title: 'WebP 80% + 网站图标包',
        subtitle: '质量 80% · 1280px 上限 · ICO 就绪',
        badge: '网页',
      },
    ],
  },
  es: {
    heading: 'Recetas Rápidas',
    samplePdfMeta: 'PDF de 3 págs.',
    recipes: [
      {
        id: 'discord-clean',
        title: 'Discord 10MB + Limpiar Meta',
        subtitle: 'Tope 9.6 MB · 720p · sin metadatos',
        badge: 'Video',
      },
      {
        id: 'social-photo',
        title: 'Foto Social + Fondo + Sin GPS',
        subtitle: 'Borra EXIF/GPS · 1920px · recorte WebP',
        badge: 'Foto',
      },
      {
        id: 'safe-pdf',
        title: 'PDF Unido Seguro + Marca',
        subtitle: 'Une PDFs · quita meta · listo para sello',
        badge: 'PDF',
      },
      {
        id: 'webp-favicon',
        title: 'WebP 80% + Pack Favicon',
        subtitle: 'Calidad 80% · máx. 1280px · ICO listo',
        badge: 'Web',
      },
    ],
  },
  ja: {
    heading: 'クイックレシピ',
    samplePdfMeta: '3ページ PDF',
    recipes: [
      {
        id: 'discord-clean',
        title: 'Discord 10MB + メタ情報削除',
        subtitle: '9.6 MB 上限 · 720p · 情報消去',
        badge: '動画',
      },
      {
        id: 'social-photo',
        title: 'SNS写真 + 背景透過 + GPS消去',
        subtitle: 'EXIF/GPS 削除 · 1920px · WebP',
        badge: '写真',
      },
      {
        id: 'safe-pdf',
        title: '安全 PDF 結合 + 透かし',
        subtitle: 'PDF結合 · メタ消去 · スタンプ準備',
        badge: 'PDF',
      },
      {
        id: 'webp-favicon',
        title: 'WebP 80% + Favicon 生成',
        subtitle: '品質 80% · 最大 1280px · ICO対応',
        badge: 'Web',
      },
    ],
  },
  ko: {
    heading: '빠른 레시피',
    samplePdfMeta: '3페이지 PDF',
    recipes: [
      {
        id: 'discord-clean',
        title: 'Discord 10MB + 메타 제거',
        subtitle: '9.6 MB 제한 · 720p · 정보 정리',
        badge: '동영상',
      },
      {
        id: 'social-photo',
        title: 'SNS 사진 + 배경 제거 + GPS 삭제',
        subtitle: 'EXIF/GPS 삭제 · 1920px · WebP',
        badge: '사진',
      },
      {
        id: 'safe-pdf',
        title: '안전 PDF 병합 + 워터마크',
        subtitle: '병합 · 메타 제거 · 도장 준비',
        badge: 'PDF',
      },
      {
        id: 'webp-favicon',
        title: 'WebP 80% + 파비콘 팩',
        subtitle: '품질 80% · 최대 1280px · ICO 지원',
        badge: '웹',
      },
    ],
  },
  fr: {
    heading: 'Recettes Rapides',
    samplePdfMeta: 'PDF · 3 pages',
    recipes: [
      {
        id: 'discord-clean',
        title: 'Discord 10 Mo + Sans Méta',
        subtitle: 'Plafond 9,6 Mo · 720p · métadonnées nettoyées',
        badge: 'Vidéo',
      },
      {
        id: 'social-photo',
        title: 'Photo Sociale + Fond + Sans GPS',
        subtitle: 'EXIF/GPS purgés · 1920px · détourage WebP',
        badge: 'Photo',
      },
      {
        id: 'safe-pdf',
        title: 'PDF Fusionné Sûr + Filigrane',
        subtitle: 'Fusion PDF · sans méta · prêt à signer',
        badge: 'PDF',
      },
      {
        id: 'webp-favicon',
        title: 'WebP 80 % + Pack Favicon',
        subtitle: 'Qualité 80 % · max 1280px · ICO prêt',
        badge: 'Web',
      },
    ],
  },
  de: {
    heading: 'Schnell-Rezepte',
    samplePdfMeta: '3-Seiten-PDF',
    recipes: [
      {
        id: 'discord-clean',
        title: 'Discord 10 MB + Meta entfernen',
        subtitle: '9,6 MB Limit · 720p · bereinigte Metadaten',
        badge: 'Video',
      },
      {
        id: 'social-photo',
        title: 'Social-Foto + Freisteller + GPS',
        subtitle: 'EXIF/GPS weg · 1920px · WebP-Freistellung',
        badge: 'Foto',
      },
      {
        id: 'safe-pdf',
        title: 'Sicheres PDF + Wasserzeichen',
        subtitle: 'PDFs vereinen · Meta weg · stempelbereit',
        badge: 'PDF',
      },
      {
        id: 'webp-favicon',
        title: 'WebP 80 % + Favicon-Paket',
        subtitle: 'Qualität 80 % · max. 1280px · ICO bereit',
        badge: 'Web',
      },
    ],
  },
};

export function getLocalizedRecipes(locale: SupportedLocale): LocalizedRecipesBundle {
  return RECIPE_LOCALES[locale] || RECIPE_LOCALES.en;
}
