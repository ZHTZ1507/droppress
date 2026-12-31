import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_PAGE_TITLE,
  SITEMAP_TOOL_SLUGS,
  buildToolShareUrl,
  getCanonicalToolSlug,
  getToolPageTitle,
  parseToolDeepLink,
} from './toolDeepLink';

test('parseToolDeepLink resolves requested canonical slugs and legacy aliases', () => {
  assert.equal(parseToolDeepLink('?tool=bg-remove')?.tool, 'media');
  assert.equal(parseToolDeepLink('?tool=bg-remove')?.inspectorTab, 'image');
  assert.equal(parseToolDeepLink('?tool=video-shrink')?.tool, 'video');
  assert.equal(parseToolDeepLink('?tool=pdf-tools')?.tool, 'pdf');
  assert.equal(parseToolDeepLink('?tool=3d-studio')?.tool, 'studio3d');
  assert.equal(parseToolDeepLink('?tool=ai-hub')?.tool, 'ai-studio');
  assert.equal(parseToolDeepLink('?tool=AI-STUDIO')?.tool, 'ai-studio');
  assert.equal(parseToolDeepLink('?tool=studio3d')?.tool, 'studio3d');
  assert.equal(parseToolDeepLink('?tool=unknown-tool'), null);
  assert.equal(parseToolDeepLink(''), null);
});

test('getCanonicalToolSlug and buildToolShareUrl generate clean shareable links', () => {
  assert.equal(getCanonicalToolSlug('media'), 'bg-remove');
  assert.equal(getCanonicalToolSlug('video'), 'video-shrink');
  assert.equal(getCanonicalToolSlug('pdf'), 'pdf-tools');
  assert.equal(getCanonicalToolSlug('studio3d'), '3d-studio');
  assert.equal(getCanonicalToolSlug('ai-studio'), 'ai-hub');
  assert.equal(
    buildToolShareUrl('studio3d', 'https://droppress.vercel.app/'),
    'https://droppress.vercel.app/?tool=3d-studio'
  );
  assert.equal(
    buildToolShareUrl('ai-hub', 'https://droppress.vercel.app/'),
    'https://droppress.vercel.app/?tool=ai-hub'
  );
});

test('getToolPageTitle returns branded SEO titles and preserves default home title', () => {
  assert.equal(getToolPageTitle('media', false), DEFAULT_PAGE_TITLE);
  assert.match(getToolPageTitle('studio3d', true), /3D Studio/i);
  assert.match(getToolPageTitle('ai-studio', true), /AI Studio/i);
  assert.match(getToolPageTitle('pdf', true), /PDF/i);
  assert.ok(SITEMAP_TOOL_SLUGS.includes('bg-remove'));
  assert.ok(SITEMAP_TOOL_SLUGS.includes('video-shrink'));
  assert.ok(SITEMAP_TOOL_SLUGS.includes('pdf-tools'));
  assert.ok(SITEMAP_TOOL_SLUGS.includes('3d-studio'));
  assert.ok(SITEMAP_TOOL_SLUGS.includes('ai-hub'));
});
