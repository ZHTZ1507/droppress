import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePromptToBlueprint, QUICK_OBJECT_PROMPTS } from './proceduralAssembler';

test('parsePromptToBlueprint detects all 10 hero object categories', () => {
  assert.equal(parsePromptToBlueprint('cyberpunk fighter jet').kind, 'jet');
  assert.equal(parsePromptToBlueprint('ancient glowing sword').kind, 'sword');
  assert.equal(parsePromptToBlueprint('red sports car').kind, 'car');
  assert.equal(parsePromptToBlueprint('cute mecha robot').kind, 'robot');
  assert.equal(parsePromptToBlueprint('cozy wooden house').kind, 'house');
  assert.equal(parsePromptToBlueprint('tall pine tree').kind, 'tree');
  assert.equal(parsePromptToBlueprint('ringed saturn planet').kind, 'planet');
  assert.equal(parsePromptToBlueprint('emerald crystal cluster').kind, 'crystal');
  assert.equal(parsePromptToBlueprint('black wireless headphones').kind, 'headphones');
  assert.equal(parsePromptToBlueprint('golden champion trophy').kind, 'trophy');
});

test('parsePromptToBlueprint applies color & surface finish modifiers', () => {
  const goldSword = parsePromptToBlueprint('gold matte sword');
  assert.equal(goldSword.kind, 'sword');
  assert.equal(goldSword.palette.primary, '#F59E0B');
  assert.ok(goldSword.palette.roughness > 0.7);

  const neonCar = parsePromptToBlueprint('neon pink car');
  assert.equal(neonCar.kind, 'car');
  assert.equal(neonCar.palette.primary, '#EC4899');
  assert.ok(neonCar.palette.emissiveIntensity >= 1.0);
});

test('parsePromptToBlueprint supports fallback sculpture and quick prompt presets', () => {
  const fallback = parsePromptToBlueprint('purple abstract monument');
  assert.equal(fallback.kind, 'sculpture');
  assert.equal(fallback.palette.primary, '#8B5CF6');
  assert.equal(QUICK_OBJECT_PROMPTS.length, 10);
});
