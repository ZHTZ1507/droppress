import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeText,
  cleanWhitespace,
  convertCase,
  detectTextLanguage,
  enhanceTextLocally,
  regexReplace,
} from './textEngine';

test('analyzes word count, chars, and reading time', () => {
  const stats = analyzeText('Hello world. This is DropPress.');
  assert.equal(stats.words, 5);
  assert.equal(stats.sentences, 2);
  assert.ok(stats.readingTimeSec >= 1);
});

test('converts cases and cleans whitespace', () => {
  assert.equal(convertCase('hello world test', 'camel'), 'helloWorldTest');
  assert.equal(convertCase('helloWorld', 'snake'), 'hello_world');
  assert.equal(cleanWhitespace('hello   world\n\n\n\nnext  '), 'hello world\n\nnext');
});

test('runs regex replace with match count', () => {
  const res = regexReplace('foo 123 foo 456', 'foo', 'bar');
  assert.equal(res.result, 'bar 123 bar 456');
  assert.equal(res.count, 2);
});

test('detects pasted text language across scripts and stopwords', () => {
  assert.equal(detectTextLanguage('こんにちは世界').code, 'ja');
  assert.equal(detectTextLanguage('안녕하세요').code, 'ko');
  assert.equal(detectTextLanguage('你好世界').code, 'zh');
  assert.equal(detectTextLanguage('Ang mga file na ito ay hindi umaalis sa device').code, 'tl');
  assert.equal(detectTextLanguage('Los archivos nunca salen de tu dispositivo').code, 'es');
});

test('enhances prose locally with punctuation and concise modes', () => {
  const out = enhanceTextLocally('hey guys, in order to finish i basically fixed it', 'professional');
  assert.ok(out.includes('Hello team'));
  assert.ok(out.includes('I '));
  assert.ok(!out.includes('in order to'));
});
