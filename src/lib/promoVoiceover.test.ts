import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FULL_VOICEOVER_SCRIPT,
  LOFI_CHORD_PROGRESSION,
  VOICEOVER_CUES,
  pickPreferredEnglishVoice,
  resolveActiveCue,
  splitCaptionLines,
} from './promoVoiceover.ts';

test('voiceover cues include every core sentence from the requested script in order', () => {
  assert.equal(VOICEOVER_CUES.length, 10);
  const combined = VOICEOVER_CUES.slice(0, 6)
    .map((c) => c.text)
    .join(' ');
  assert.ok(combined.includes('Stop uploading your private videos and photos'));
  assert.ok(combined.includes('I built DropPress'));
  assert.ok(combined.includes('Shrink a 48 megabyte video for Discord'));
  assert.ok(combined.includes('erase photo backgrounds with local AI'));
  assert.ok(combined.includes('turn images into 3D models'));
  assert.ok(combined.includes('merge PDFs with zero uploads'));
  assert.ok(VOICEOVER_CUES[9].text.includes('droppress dot vercel dot app'));
  assert.ok(FULL_VOICEOVER_SCRIPT.includes('DropPress'));
});

test('voiceover cues are strictly ordered and non-overlapping', () => {
  for (let i = 0; i < VOICEOVER_CUES.length; i++) {
    const c = VOICEOVER_CUES[i];
    assert.ok(c.endSec > c.startSec);
    assert.ok(c.words.length > 0);
    if (i > 0) {
      assert.ok(c.startSec >= VOICEOVER_CUES[i - 1].endSec);
    }
  }
});

test('resolveActiveCue tracks word progression inside cue windows and returns null in gaps', () => {
  assert.equal(resolveActiveCue(0.2), null);
  const start = resolveActiveCue(1.25);
  assert.ok(start);
  assert.equal(start.cue.id, 'vo-1');
  assert.equal(start.activeWordIndex, 0);

  const end = resolveActiveCue(13.7);
  assert.ok(end);
  assert.equal(end.cue.id, 'vo-1');
  assert.equal(end.activeWordIndex, end.cue.words.length - 1);

  assert.equal(resolveActiveCue(14.5), null);
});

test('splitCaptionLines wraps cleanly without dropping words', () => {
  const words = VOICEOVER_CUES[0].words;
  const lines = splitCaptionLines(words, 28);
  assert.ok(lines.length >= 2);
  assert.deepEqual(lines.flat(), words);
});

test('lo-fi chord progression defines 4 warm chords with valid frequencies', () => {
  assert.equal(LOFI_CHORD_PROGRESSION.length, 4);
  for (const chord of LOFI_CHORD_PROGRESSION) {
    assert.ok(chord.bassHz > 30 && chord.bassHz < 120);
    assert.ok(chord.notesHz.length >= 4);
    assert.ok(chord.notesHz.every((n) => n > 100 && n < 1000));
  }
});

test('pickPreferredEnglishVoice prioritizes natural/neural English voices', () => {
  const picked = pickPreferredEnglishVoice([
    { name: 'Espeak French', lang: 'fr-FR' },
    { name: 'Microsoft David', lang: 'en-US' },
    { name: 'Microsoft Aria Online (Natural)', lang: 'en-US' },
  ]);
  assert.equal(picked?.name, 'Microsoft Aria Online (Natural)');
  assert.equal(pickPreferredEnglishVoice([]), null);
});
