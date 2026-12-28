import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUILTIN_TOOLS,
  DEFAULT_STACKS,
  filterToolboxItems,
  getHostname,
  getNextStepSuggestions,
  sanitizeToolUrl,
  validateImportedToolbox,
} from './toolboxData';

test('includes all 26 built-in directory tools across the 6 categories', () => {
  assert.equal(BUILTIN_TOOLS.length, 26);
  const categories = new Set(BUILTIN_TOOLS.map((t) => t.category));
  assert.deepEqual(
    Array.from(categories).sort(),
    ['ai', 'design', 'directories', 'docs', 'files', 'ops']
  );
  for (const tool of BUILTIN_TOOLS) {
    assert.ok(sanitizeToolUrl(tool.url), `Invalid built-in URL: ${tool.url}`);
  }
  assert.ok(DEFAULT_STACKS.length >= 2);
});

test('sanitizeToolUrl allows http/https and rejects javascript/invalid protocols', () => {
  assert.equal(sanitizeToolUrl('example.com'), 'https://example.com/');
  assert.equal(sanitizeToolUrl('https://capcut.com'), 'https://capcut.com/');
  assert.equal(sanitizeToolUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeToolUrl('data:text/html,hi'), null);
  assert.equal(sanitizeToolUrl('not a domain'), null);
  assert.equal(getHostname('https://www.canva.com/design'), 'canva.com');
});

test('filterToolboxItems matches category, name, description, and tags', () => {
  const ops = filterToolboxItems(BUILTIN_TOOLS, 'ops', '');
  assert.equal(ops.length, 8);
  const heatmaps = filterToolboxItems(BUILTIN_TOOLS, 'all', 'heatmaps');
  assert.equal(heatmaps.length, 1);
  assert.equal(heatmaps[0].id, 'clarity');
  const designVideo = filterToolboxItems(BUILTIN_TOOLS, 'design', 'video');
  assert.ok(designVideo.some((t) => t.id === 'capcut'));
  assert.ok(designVideo.some((t) => t.id === 'unscreen'));
});

test('getNextStepSuggestions returns contextual follow-up tools by FileKind', () => {
  const video = getNextStepSuggestions('video');
  assert.ok(video.some((s) => s.toolId === 'capcut'));
  assert.ok(video.some((s) => s.toolId === 'wetransfer'));
  const img = getNextStepSuggestions('image');
  assert.ok(img.some((s) => s.toolId === 'canva'));
  assert.ok(img.some((s) => s.toolId === 'removebg'));
  const pdf = getNextStepSuggestions('pdf');
  assert.ok(pdf.some((s) => s.toolId === 'notion'));
});

test('validateImportedToolbox sanitizes custom tools and drops dangerous URLs', () => {
  const json = JSON.stringify({
    pinnedIds: ['canva', 'custom-1'],
    customTools: [
      {
        id: 'custom-1',
        name: 'Linear',
        url: 'linear.app',
        category: 'docs',
        description: 'Issue tracking',
        tags: ['tasks'],
      },
      {
        id: 'bad',
        name: 'Evil',
        url: 'javascript:alert(1)',
        category: 'files',
      },
    ],
    stacks: [{ id: 's1', name: 'Dev Stack', toolIds: ['custom-1', 'cloudflare'] }],
  });

  const imported = validateImportedToolbox(json);
  assert.equal(imported.customTools.length, 1);
  assert.equal(imported.customTools[0].url, 'https://linear.app/');
  assert.equal(imported.stacks.length, 1);
  assert.equal(imported.stacks[0].name, 'Dev Stack');
});
