type MathJsModule = typeof import('mathjs');

let cachedMathJs: MathJsModule | null = null;

export async function loadMathJs(): Promise<MathJsModule> {
  if (!cachedMathJs) {
    cachedMathJs = await import('mathjs');
  }
  return cachedMathJs;
}

export function isMathJsLoaded(): boolean {
  return cachedMathJs !== null;
}

export interface EvalResult {
  ok: boolean;
  formatted: string;
  error?: string;
}

export function evaluateMathExpression(expr: string, xVal?: number): EvalResult {
  const clean = expr.trim();
  if (!clean) return { ok: false, formatted: '', error: 'Enter a mathematical expression.' };
  if (!cachedMathJs) {
    return { ok: false, formatted: '', error: 'Loading math engine...' };
  }
  try {
    const scope: Record<string, unknown> = {};
    if (typeof xVal === 'number' && Number.isFinite(xVal)) {
      scope.x = xVal;
    }
    const raw = cachedMathJs.evaluate(clean, scope);
    if (typeof raw === 'function') {
      return { ok: true, formatted: '[Function]' };
    }
    return {
      ok: true,
      formatted: cachedMathJs.format(raw, { precision: 10 }),
    };
  } catch (err) {
    return {
      ok: false,
      formatted: '',
      error: err instanceof Error ? err.message : 'Invalid expression',
    };
  }
}

export function computeDerivativeString(expr: string, variable = 'x'): EvalResult {
  const clean = expr.trim();
  if (!clean) return { ok: false, formatted: '', error: 'Enter an expression in x.' };
  if (!cachedMathJs) {
    return { ok: false, formatted: '', error: 'Loading math engine...' };
  }
  try {
    const d = cachedMathJs.derivative(clean, variable);
    return { ok: true, formatted: d.toString() };
  } catch (err) {
    return {
      ok: false,
      formatted: '',
      error: err instanceof Error ? err.message : 'Cannot differentiate expression',
    };
  }
}

export interface PlotPoint {
  x: number;
  y: number;
}

export function sampleFunction2D(
  expr: string,
  xMin: number,
  xMax: number,
  steps = 220
): { points: (PlotPoint | null)[]; minY: number; maxY: number; error?: string } {
  const clean = expr.trim();
  if (!clean) return { points: [], minY: -1, maxY: 1, error: 'Enter f(x) to plot.' };
  if (!cachedMathJs) {
    return { points: [], minY: -5, maxY: 5, error: 'Loading math engine...' };
  }
  const safeMin = Math.min(xMin, xMax);
  const safeMax = Math.max(xMin, xMax);
  const span = safeMax - safeMin || 1;
  const points: (PlotPoint | null)[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  let validCount = 0;

  for (let i = 0; i <= steps; i++) {
    const x = safeMin + (i / steps) * span;
    try {
      const y = cachedMathJs.evaluate(clean, { x });
      if (typeof y === 'number' && Number.isFinite(y) && Math.abs(y) < 1e9) {
        points.push({ x, y });
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        validCount++;
      } else {
        points.push(null);
      }
    } catch {
      points.push(null);
    }
  }

  if (validCount === 0) {
    return { points: [], minY: -5, maxY: 5, error: 'Could not evaluate f(x) across range.' };
  }
  if (minY === maxY) {
    minY -= 1;
    maxY += 1;
  }
  return { points, minY, maxY };
}

export function convertMathUnit(value: number, fromUnit: string, toUnit: string): EvalResult {
  if (!Number.isFinite(value)) return { ok: false, formatted: '', error: 'Enter a valid number.' };
  if (!cachedMathJs) {
    return { ok: false, formatted: '', error: 'Loading math engine...' };
  }
  try {
    const res = cachedMathJs.unit(value, fromUnit).toNumber(toUnit);
    return { ok: true, formatted: cachedMathJs.format(res, { precision: 8 }) };
  } catch (err) {
    return {
      ok: false,
      formatted: '',
      error: err instanceof Error ? err.message : 'Incompatible units',
    };
  }
}

export interface DatasetStats {
  count: number;
  values: number[];
  sum: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  stdDev: number;
  slope: number;
  intercept: number;
  rSquared: number;
}

export function analyzeNumericDataset(rawText: string): DatasetStats | null {
  const matches = rawText.match(/-?\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return null;
  const values = matches.map(Number).filter((n) => Number.isFinite(n));
  if (values.length === 0) return null;

  const count = values.length;
  const sum = values.reduce((a, b) => a + b, 0);
  const mean = sum / count;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(count / 2);
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const min = sorted[0];
  const max = sorted[count - 1];
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / count;
  const stdDev = Math.sqrt(variance);

  // Simple linear regression y vs index (1..n)
  let slope = 0;
  let intercept = mean;
  let rSquared = 0;
  if (count >= 2) {
    const meanX = (count - 1) / 2;
    let num = 0;
    let denX = 0;
    let denY = 0;
    for (let i = 0; i < count; i++) {
      const dx = i - meanX;
      const dy = values[i] - mean;
      num += dx * dy;
      denX += dx * dx;
      denY += dy * dy;
    }
    slope = denX > 0 ? num / denX : 0;
    intercept = mean - slope * meanX;
    rSquared = denX > 0 && denY > 0 ? (num * num) / (denX * denY) : 0;
  }

  return {
    count,
    values,
    sum,
    mean,
    median,
    min,
    max,
    stdDev,
    slope,
    intercept,
    rSquared,
  };
}

export const CURRENCY_CACHE_KEY = 'droppress.fx_rates.v1';

export interface CurrencyRatesSnapshot {
  base: 'USD';
  updatedAt: string;
  source: 'live' | 'cached' | 'offline-fallback';
  rates: Record<string, number>;
}

export const OFFLINE_FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  PHP: 58.15,
  EUR: 0.923,
  JPY: 156.4,
  GBP: 0.789,
  SGD: 1.345,
  CAD: 1.432,
  AUD: 1.595,
  KRW: 1445.0,
  CNY: 7.29,
  INR: 85.4,
  CHF: 0.896,
};

export function convertCurrencyAmount(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number>
): number {
  if (!Number.isFinite(amount)) return 0;
  const rFrom = rates[from];
  const rTo = rates[to];
  if (!rFrom || !rTo) return 0;
  return (amount / rFrom) * rTo;
}

export function loadCachedRates(): CurrencyRatesSnapshot {
  try {
    const raw = window.localStorage.getItem(CURRENCY_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CurrencyRatesSnapshot;
      if (parsed && parsed.rates && typeof parsed.rates.USD === 'number') {
        return { ...parsed, source: 'cached' };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    base: 'USD',
    updatedAt: 'Offline Built-in Snapshot',
    source: 'offline-fallback',
    rates: { ...OFFLINE_FALLBACK_RATES },
  };
}

export async function fetchLiveExchangeRates(): Promise<CurrencyRatesSnapshot> {
  const res = await fetch('https://open.er-api.com/v6/latest/USD', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error('Exchange rate fetch failed');
  const data = (await res.json()) as {
    result?: string;
    time_last_update_utc?: string;
    rates?: Record<string, number>;
  };
  if (data.result !== 'success' || !data.rates || typeof data.rates.USD !== 'number') {
    throw new Error('Unexpected exchange rate payload');
  }
  const snapshot: CurrencyRatesSnapshot = {
    base: 'USD',
    updatedAt: data.time_last_update_utc || new Date().toUTCString(),
    source: 'live',
    rates: data.rates,
  };
  try {
    window.localStorage.setItem(CURRENCY_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors
  }
  return snapshot;
}
