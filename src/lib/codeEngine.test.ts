import assert from 'node:assert/strict';
import test from 'node:test';
import {
  autoRepairCss,
  autoRepairHtml,
  autoRepairJson,
  computeLineDiff,
  csvToJson,
  decodeJwtPayload,
  jsonToCsv,
  jsonToTypeScript,
  jsonToYaml,
  yamlToJson,
} from './codeEngine';

test('auto-repairs broken JSON with comments, unquoted keys, single quotes, and trailing commas', () => {
  const broken = `{\n // comment\n name: 'DropPress',\n ok: True,\n}`;
  const fixed = JSON.parse(autoRepairJson(broken));
  assert.equal(fixed.name, 'DropPress');
  assert.equal(fixed.ok, true);
});

test('repairs unclosed HTML tags and missing CSS closing brace', () => {
  const html = autoRepairHtml('<div><p>Hello');
  assert.ok(html.includes('</p>'));
  assert.ok(html.includes('</div>'));

  const css = autoRepairCss('.box { color: red\n padding: 8px');
  assert.ok(css.endsWith('}'));
});

test('converts JSON <-> YAML, JSON <-> CSV, and JSON -> TypeScript', () => {
  const sample = JSON.stringify([{ id: 1, name: 'Drop' }]);
  const yamlStr = jsonToYaml(sample);
  assert.deepEqual(JSON.parse(yamlToJson(yamlStr)), JSON.parse(sample));

  const csvStr = jsonToCsv(sample);
  assert.equal(csvStr, 'id,name\n1,Drop');
  assert.equal(JSON.parse(csvToJson(csvStr))[0].name, 'Drop');

  const ts = jsonToTypeScript('{"name":"Drop","pro":true}');
  assert.ok(ts.includes('export interface RootObject'));
  assert.ok(ts.includes('name: string;'));
});

test('decodes JWT payload and computes line diffs', () => {
  const b64 = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const jwt = `${b64({ alg: 'HS256' })}.${b64({ sub: 'u1' })}.sig`;
  const decoded = JSON.parse(decodeJwtPayload(jwt));
  assert.equal(decoded.payload.sub, 'u1');

  const diff = computeLineDiff('a\nb\n', 'a\nc\n');
  assert.ok(diff.some((d) => d.added && d.value.includes('c')));
  assert.ok(diff.some((d) => d.removed && d.value.includes('b')));
});
