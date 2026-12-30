import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OFFLINE_FALLBACK_RATES,
  analyzeNumericDataset,
  computeDerivativeString,
  convertCurrencyAmount,
  convertMathUnit,
  evaluateMathExpression,
  loadMathJs,
  sampleFunction2D,
} from './mathStatsEngine';

test('evaluates algebra, symbolic derivatives, and unit conversions via mathjs', async () => {
  await loadMathJs();
  const res = evaluateMathExpression('2 * x^2 + 3', 4);
  assert.equal(res.ok, true);
  assert.equal(res.formatted, '35');

  const deriv = computeDerivativeString('x^3 + 4*x', 'x');
  assert.equal(deriv.ok, true);
  assert.ok(deriv.formatted.includes('3 * x ^ 2'));

  const unitRes = convertMathUnit(10, 'km', 'mile');
  assert.equal(unitRes.ok, true);
  assert.ok(Number(unitRes.formatted) > 6.2 && Number(unitRes.formatted) < 6.22);
});

test('samples 2D functions and computes CSV statistical metrics + regression', () => {
  const plot = sampleFunction2D('sin(x)', -3.14, 3.14, 60);
  assert.equal(plot.error, undefined);
  assert.equal(plot.points.length, 61);
  assert.ok(plot.maxY > 0.9 && plot.minY < -0.9);

  const stats = analyzeNumericDataset('10, 20, 30, 40, 50');
  assert.ok(stats);
  assert.equal(stats.count, 5);
  assert.equal(stats.sum, 150);
  assert.equal(stats.mean, 30);
  assert.equal(stats.median, 30);
  assert.equal(stats.min, 10);
  assert.equal(stats.max, 50);
  assert.ok(Math.abs(stats.slope - 10) < 0.001);
  assert.ok(Math.abs(stats.rSquared - 1) < 0.001);
});

test('converts currencies cleanly using cached/offline rates', () => {
  const converted = convertCurrencyAmount(100, 'USD', 'PHP', OFFLINE_FALLBACK_RATES);
  assert.equal(converted, 100 * OFFLINE_FALLBACK_RATES.PHP);

  const roundTrip = convertCurrencyAmount(converted, 'PHP', 'USD', OFFLINE_FALLBACK_RATES);
  assert.ok(Math.abs(roundTrip - 100) < 1e-6);
});
