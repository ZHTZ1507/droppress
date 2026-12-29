import assert from 'node:assert/strict';
import test from 'node:test';
import { TRANSLATIONS, fmt, getDetectedLangDisplay, getKindDisplayLabel, matchBrowserLocale } from './i18n';
import { STUDIO_TRANSLATIONS, getLocalizedThemeDisplay } from './studioI18n';
import { UX_LOCALES } from './uxLocales';
import { VAULT_LOCALES } from './vaultLocales';

test('auto-detects all 8 supported browser languages accurately', () => {
  assert.equal(matchBrowserLocale(['tl-PH']), 'tl');
  assert.equal(matchBrowserLocale(['fil']), 'tl');
  assert.equal(matchBrowserLocale(['zh-CN', 'en-US']), 'zh');
  assert.equal(matchBrowserLocale(['es-MX']), 'es');
  assert.equal(matchBrowserLocale(['ja-JP']), 'ja');
  assert.equal(matchBrowserLocale(['ko-KR']), 'ko');
  assert.equal(matchBrowserLocale(['fr-FR']), 'fr');
  assert.equal(matchBrowserLocale(['de-DE']), 'de');
  assert.equal(matchBrowserLocale(['pt-BR']), 'en'); // fallback
});

test('all 8 translation tables define every required key with non-empty strings', () => {
  const baseKeys = Object.keys(TRANSLATIONS.en).sort();
  for (const [locale, table] of Object.entries(TRANSLATIONS)) {
    assert.deepEqual(Object.keys(table).sort(), baseKeys, `Key mismatch in locale: ${locale}`);
    for (const [k, v] of Object.entries(table)) {
      assert.equal(typeof v, 'string', `Expected string for ${locale}.${k}`);
      assert.ok(v.trim().length > 0, `Empty translation for ${locale}.${k}`);
    }
  }
});

test('all 8 studio, UX, and vault translation tables define every required key cleanly', () => {
  const baseKeys = Object.keys(STUDIO_TRANSLATIONS.en).sort();
  for (const [locale, table] of Object.entries(STUDIO_TRANSLATIONS)) {
    assert.deepEqual(Object.keys(table).sort(), baseKeys, `Studio key mismatch in locale: ${locale}`);
    for (const [k, v] of Object.entries(table)) {
      assert.equal(typeof v, 'string', `Expected string for studio ${locale}.${k}`);
      assert.ok(v.trim().length > 0, `Empty studio translation for ${locale}.${k}`);
    }
  }

  const uxKeys = Object.keys(UX_LOCALES.en).sort();
  for (const [locale, table] of Object.entries(UX_LOCALES)) {
    assert.deepEqual(Object.keys(table).sort(), uxKeys, `UX key mismatch in locale: ${locale}`);
    for (const [k, v] of Object.entries(table)) {
      assert.equal(typeof v, 'string', `Expected string for UX ${locale}.${k}`);
      assert.ok(v.trim().length > 0, `Empty UX translation for ${locale}.${k}`);
    }
  }

  const vaultKeys = Object.keys(VAULT_LOCALES.en).sort();
  for (const [locale, table] of Object.entries(VAULT_LOCALES)) {
    assert.deepEqual(Object.keys(table).sort(), vaultKeys, `Vault key mismatch in locale: ${locale}`);
    for (const [k, v] of Object.entries(table)) {
      assert.equal(typeof v, 'string', `Expected string for Vault ${locale}.${k}`);
      assert.ok(v.trim().length > 0, `Empty Vault translation for ${locale}.${k}`);
    }
  }
  assert.equal(getLocalizedThemeDisplay('daylight', STUDIO_TRANSLATIONS.zh).name, '纯净日光');
});

test('non-English locales translate core navigation, actions, UX cards, Vault, and modal labels', () => {
  const mustDiffer = [
    'navMedia',
    'navPdf',
    'navText',
    'navCode',
    'navUtils',
    'heroTitle',
    'chooseFiles',
    'save',
    'clear',
    'compare',
    'pdfSplitRangeTab',
    'caseAndWhitespace',
    'codeFormatTab',
    'qrUrlOrText',
    'proModalTitleFree',
    'shortcutsTitle',
    'presetsSaveCurrent',
    'outputFormat',
  ] as const;

  for (const [locale, table] of Object.entries(TRANSLATIONS)) {
    if (locale === 'en') continue;
    for (const key of mustDiffer) {
      assert.notEqual(
        table[key],
        TRANSLATIONS.en[key],
        `Untranslated English string left in ${locale}.${key}`
      );
    }
  }

  const studioMustDiffer = [
    'quickTourBtn',
    'tourTitle',
    'photoTitle',
    'designTitle',
    'wsTitle',
    'audioTitle',
    'mathTitle',
    'formTitle',
    'utilShortLinksTab',
  ] as const;

  for (const [locale, table] of Object.entries(STUDIO_TRANSLATIONS)) {
    if (locale === 'en') continue;
    for (const key of studioMustDiffer) {
      assert.notEqual(
        table[key],
        STUDIO_TRANSLATIONS.en[key],
        `Untranslated English studio string left in ${locale}.${key}`
      );
    }
  }

  const uxMustDiffer = [
    'homeHeroTitle',
    'cardVideoTitle',
    'cardBgTitle',
    'cardPhotosTitle',
    'cardPdfTitle',
    'cardStudioTitle',
    'cardAllTitle',
    'step1Add',
    'step2Customize',
    'step3Save',
    'advancedOptions',
    'trySample',
    'startOver',
    'downloadResult',
    'allToolsTitle',
  ] as const;

  for (const [locale, table] of Object.entries(UX_LOCALES)) {
    if (locale === 'en') continue;
    for (const key of uxMustDiffer) {
      assert.notEqual(
        table[key],
        UX_LOCALES.en[key],
        `Untranslated English UX string left in ${locale}.${key}`
      );
    }
  }

  const vaultMustDiffer = [
    'myVault',
    'vaultTitle',
    'vaultStorageBar',
    'vaultClearAll',
    'vaultDownloadZip',
    'vaultFilterAll',
    'vaultFilterEnhanced',
    'vaultBadgeEnhanced',
    'vaultEmptyTitle',
    'showcaseBgTitle',
    'showcaseVideoTitle',
    'showcaseSamplesTitle',
    'showcaseSamplePhoto',
    'showcaseSampleVideo',
    'showcaseSamplePdf',
  ] as const;

  for (const [locale, table] of Object.entries(VAULT_LOCALES)) {
    if (locale === 'en') continue;
    for (const key of vaultMustDiffer) {
      assert.notEqual(
        table[key],
        VAULT_LOCALES.en[key],
        `Untranslated English Vault string left in ${locale}.${key}`
      );
    }
  }
});

test('plain-English labels avoid developer jargon and leaked Tagalog in English', () => {
  assert.ok(!STUDIO_TRANSLATIONS.en.utilShortLinksTab.includes('Maikling'));
  for (const [locale, table] of Object.entries(TRANSLATIONS)) {
    assert.ok(!table.stripExifTitle.includes('EXIF'), `Raw EXIF jargon left in ${locale}.stripExifTitle`);
    assert.ok(!table.stripExifTitle.includes('GPS'), `Raw GPS jargon left in ${locale}.stripExifTitle`);
    assert.ok(!table.aiCutout.includes('ONNX'), `Raw ONNX jargon left in ${locale}.aiCutout`);
  }
});

test('fmt interpolates variables and localized helpers map codes accurately', () => {
  assert.equal(fmt('Process {n} files ({size})', { n: 3, size: '4 MB' }), 'Process 3 files (4 MB)');
  assert.equal(getKindDisplayLabel('image', TRANSLATIONS.zh), '图片');
  assert.equal(getDetectedLangDisplay({ code: 'ja', label: 'Japanese' }, TRANSLATIONS.es), 'Japonés');
  assert.equal(getDetectedLangDisplay({ code: '—', label: 'No text' }, TRANSLATIONS.de), 'Kein Text');
});


