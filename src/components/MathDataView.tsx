import {
  ArrowLeftRight,
  BarChart3,
  Calculator,
  Coins,
  LineChart,
  RefreshCw,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CopyToolLinkButton } from './CopyToolLinkButton';
import { fmt, type SupportedLocale } from '../lib/i18n';
import {
  analyzeNumericDataset,
  computeDerivativeString,
  convertCurrencyAmount,
  convertMathUnit,
  evaluateMathExpression,
  fetchLiveExchangeRates,
  isMathJsLoaded,
  loadCachedRates,
  loadMathJs,
  sampleFunction2D,
  type CurrencyRatesSnapshot,
} from '../lib/mathStatsEngine';
import { STUDIO_TRANSLATIONS } from '../lib/studioI18n';
import { UX_LOCALES } from '../lib/uxLocales';
import { AdvancedAccordion } from './AdvancedAccordion';

interface MathDataViewProps {
  locale?: SupportedLocale;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
}

type MathTab = 'solver' | 'currency';

const UNIT_LIST = ['km', 'mile', 'm', 'cm', 'kg', 'lb', 'g', 'degC', 'degF', 'L', 'gallon', 'hour', 'second'];

export function MathDataView({ locale = 'en', onNotify }: MathDataViewProps) {
  const s = STUDIO_TRANSLATIONS[locale];
  const u = UX_LOCALES[locale];
  const [tab, setTab] = useState<MathTab>('solver');
  const [mathReady, setMathReady] = useState(() => isMathJsLoaded());

  useEffect(() => {
    let active = true;
    if (!mathReady) {
      void loadMathJs().then(() => {
        if (active) setMathReady(true);
      });
    }
    return () => {
      active = false;
    };
  }, [mathReady]);

  // Math Expression & Plotter
  const [expr, setExpr] = useState('sin(x) * 2 + 0.25 * x^2');
  const [xVal, setXVal] = useState('2');
  const [xMin, setXMin] = useState(-8);
  const [xMax, setXMax] = useState(8);
  const plotCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Unit converter
  const [unitVal, setUnitVal] = useState('10');
  const [unitFrom, setUnitFrom] = useState('km');
  const [unitTo, setUnitTo] = useState('mile');

  // CSV / Data stats + Canvas chart
  const [csvText, setCsvText] = useState('14.2, 18.5, 22.1, 19.8, 27.4, 31.0, 29.6, 36.2');
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');
  const dataCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Global Currency Converter
  const [fxSnapshot, setFxSnapshot] = useState<CurrencyRatesSnapshot>(() => loadCachedRates());
  const [fxAmount, setFxAmount] = useState('100');
  const [fxFrom, setFxFrom] = useState('USD');
  const [fxTo, setFxTo] = useState('PHP');
  const [isRefreshingFx, setIsRefreshingFx] = useState(false);

  const evalRes = useMemo(() => {
    if (!mathReady) return { ok: true, formatted: '...' };
    const parsedX = Number(xVal);
    return evaluateMathExpression(expr, Number.isFinite(parsedX) ? parsedX : undefined);
  }, [expr, mathReady, xVal]);

  const derivRes = useMemo(
    () => (mathReady ? computeDerivativeString(expr, 'x') : { ok: true, formatted: '...' }),
    [expr, mathReady]
  );
  const plotData = useMemo(
    () => (mathReady ? sampleFunction2D(expr, xMin, xMax, 240) : { points: [], minY: -5, maxY: 5 }),
    [expr, mathReady, xMax, xMin]
  );
  const unitRes = useMemo(
    () => (mathReady ? convertMathUnit(Number(unitVal), unitFrom, unitTo) : { ok: true, formatted: '...' }),
    [mathReady, unitFrom, unitTo, unitVal]
  );
  const datasetStats = useMemo(() => analyzeNumericDataset(csvText), [csvText]);

  const currencyCodes = useMemo(() => Object.keys(fxSnapshot.rates).sort(), [fxSnapshot.rates]);
  const convertedValue = useMemo(
    () => convertCurrencyAmount(Number(fxAmount) || 0, fxFrom, fxTo, fxSnapshot.rates),
    [fxAmount, fxFrom, fxSnapshot.rates, fxTo]
  );

  // Draw 2D function plot
  useEffect(() => {
    if (tab !== 'solver') return;
    const canvas = plotCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, w, h);

    const { points, minY, maxY, error } = plotData;
    const spanX = Math.max(0.001, xMax - xMin);
    const spanY = Math.max(0.001, maxY - minY);

    const toPx = (x: number, y: number) => ({
      px: ((x - xMin) / spanX) * w,
      py: h - ((y - minY) / spanY) * (h - 24) - 12,
    });

    // Axes
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 1;
    if (xMin <= 0 && xMax >= 0) {
      const { px } = toPx(0, minY);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
    if (minY <= 0 && maxY >= 0) {
      const { py } = toPx(xMin, 0);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
    }

    if (error || points.length === 0) return;

    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    let started = false;
    for (const pt of points) {
      if (!pt) {
        started = false;
        continue;
      }
      const { px, py } = toPx(pt.x, pt.y);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
  }, [plotData, tab, xMax, xMin]);

  // Draw Data Analyzer Canvas Chart
  useEffect(() => {
    if (tab !== 'solver') return;
    const canvas = dataCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, w, h);

    if (!datasetStats || datasetStats.values.length === 0) return;
    const vals = datasetStats.values.slice(0, 40);
    const minV = Math.min(0, datasetStats.min);
    const maxV = Math.max(1, datasetStats.max);
    const span = maxV - minV || 1;
    const pad = 20;

    if (chartType === 'bar') {
      const bw = Math.max(6, (w - pad * 2) / vals.length - 4);
      vals.forEach((v, idx) => {
        const x = pad + idx * ((w - pad * 2) / vals.length) + 2;
        const barH = ((v - minV) / span) * (h - pad * 2);
        const y = h - pad - barH;
        ctx.fillStyle = '#06B6D4';
        ctx.beginPath();
        ctx.roundRect(x, y, bw, Math.max(2, barH), 4);
        ctx.fill();
      });
    } else {
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      vals.forEach((v, idx) => {
        const x = pad + (idx / Math.max(1, vals.length - 1)) * (w - pad * 2);
        const y = h - pad - ((v - minV) / span) * (h - pad * 2);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }, [chartType, datasetStats, tab]);

  const handleRefreshRates = async () => {
    setIsRefreshingFx(true);
    try {
      const latest = await fetchLiveExchangeRates();
      setFxSnapshot(latest);
      onNotify('success', fmt(s.mathFxToastUpdated, { date: latest.updatedAt }));
    } catch {
      onNotify('info', s.mathFxToastOffline);
    } finally {
      setIsRefreshingFx(false);
    }
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-transparent p-4 pb-20 sm:p-7 lg:pb-8">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#EEF0F4]">
              {s.mathTitle}
            </h1>
            <p className="mt-1 text-[13px] text-[#98A2B3]">{u.mathSimpleHint}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CopyToolLinkButton tool="math" compact />
            <div className="flex items-center gap-1 rounded-lg bg-[#12151A] p-1">
            <button
              type="button"
              onClick={() => setTab('solver')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 text-[12px] font-medium sm:min-h-[32px] ${
                tab === 'solver' ? 'bg-[#1D222B] text-[#EEF0F4]' : 'text-[#8B95A7] hover:text-[#CBD2DC]'
              }`}
            >
              <Calculator className="h-3.5 w-3.5" /> {s.mathTabSolver}
            </button>
            <button
              type="button"
              onClick={() => setTab('currency')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 text-[12px] font-medium sm:min-h-[32px] ${
                tab === 'currency' ? 'bg-[#1D222B] text-[#EEF0F4]' : 'text-[#8B95A7] hover:text-[#CBD2DC]'
              }`}
            >
              <Coins className="h-3.5 w-3.5" /> {s.mathTabCurrency}
            </button>
            </div>
          </div>
        </div>

        {tab === 'solver' ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Left: Equation Solver + 2D Graph + Units */}
            <div className="space-y-4">
              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
                <h2 className="text-[13.5px] font-semibold text-[#EEF0F4]">{s.mathEvalHeading}</h2>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={expr}
                    aria-label={s.mathEvalHeading}
                    onChange={(e) => setExpr(e.target.value)}
                    placeholder={s.mathExprPh}
                    className="font-mono-num h-9 min-w-[200px] flex-1 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[13px] text-[#EEF0F4]"
                  />
                  <label className="flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[12px] text-[#98A2B3]">
                    <span>x =</span>
                    <input
                      type="number"
                      value={xVal}
                      onChange={(e) => setXVal(e.target.value)}
                      className="font-mono-num w-14 bg-transparent text-[#EEF0F4] focus:outline-none"
                    />
                  </label>
                </div>

                <div className="rounded-lg border border-white/[0.07] bg-[#0B0D10] p-3">
                  <div className="text-[10.5px] uppercase text-[#8B95A7]">{s.mathEvalResult}</div>
                  <div className="font-mono-num mt-1 truncate text-[16px] font-semibold text-[#4ADE80]">
                    {evalRes.ok ? evalRes.formatted : evalRes.error}
                  </div>
                </div>

                <AdvancedAccordion locale={locale}>
                  <div className="rounded-lg border border-white/[0.07] bg-[#0B0D10] p-3">
                    <div className="text-[10.5px] uppercase text-[#8B95A7]">{s.mathDerivative}</div>
                    <div className="font-mono-num mt-1 truncate text-[13.5px] font-semibold text-[#93C5FD]">
                      {derivRes.ok ? derivRes.formatted : derivRes.error}
                    </div>
                  </div>
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between text-[11.5px] text-[#98A2B3]">
                      <span>{s.mathPlotPreview}</span>
                      <span className="font-mono-num">
                        x ∈ [{xMin}, {xMax}]
                      </span>
                    </div>
                    <canvas
                      ref={plotCanvasRef}
                      width={520}
                      height={200}
                      className="h-[180px] w-full rounded-lg border border-white/[0.08]"
                    />
                    <div className="flex items-center gap-3 text-[11px] text-[#8B95A7]">
                      <label className="flex items-center gap-1.5">
                        {s.mathMinX}
                        <input
                          type="number"
                          value={xMin}
                          onChange={(e) => setXMin(Number(e.target.value))}
                          className="font-mono-num h-7 w-16 rounded border border-white/[0.1] bg-[#0B0D10] px-2 text-[#EEF0F4]"
                        />
                      </label>
                      <label className="flex items-center gap-1.5">
                        {s.mathMaxX}
                        <input
                          type="number"
                          value={xMax}
                          onChange={(e) => setXMax(Number(e.target.value))}
                          className="font-mono-num h-7 w-16 rounded border border-white/[0.1] bg-[#0B0D10] px-2 text-[#EEF0F4]"
                        />
                      </label>
                    </div>
                  </div>
                </AdvancedAccordion>
              </div>

              {/* Scientific Unit Converter */}
              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
                <h2 className="text-[13.5px] font-semibold text-[#EEF0F4]">{s.mathUnitHeading}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    value={unitVal}
                    onChange={(e) => setUnitVal(e.target.value)}
                    className="font-mono-num h-9 w-24 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[13px] text-[#EEF0F4]"
                  />
                  <select
                    value={unitFrom}
                    onChange={(e) => setUnitFrom(e.target.value)}
                    className="h-9 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[12.5px] text-[#EEF0F4]"
                  >
                    {UNIT_LIST.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const prevF = unitFrom;
                      setUnitFrom(unitTo);
                      setUnitTo(prevF);
                    }}
                    aria-label="Swap units"
                    className="dp-surface-btn inline-flex h-9 w-9 items-center justify-center rounded-md border"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>
                  <select
                    value={unitTo}
                    onChange={(e) => setUnitTo(e.target.value)}
                    className="h-9 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[12.5px] text-[#EEF0F4]"
                  >
                    {UNIT_LIST.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                  <span className="font-mono-num ml-auto text-[14px] font-semibold text-[#4ADE80]">
                    {unitRes.ok ? `${unitRes.formatted} ${unitTo}` : unitRes.error}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Pasted CSV / Numbers Stats + Chart */}
            <div className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[13.5px] font-semibold text-[#EEF0F4]">{s.mathCsvHeading}</h2>
                <div className="flex items-center gap-1 rounded-md bg-[#0B0D10] p-0.5">
                  <button
                    type="button"
                    onClick={() => setChartType('bar')}
                    className={`inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] ${
                      chartType === 'bar' ? 'bg-[#1D2430] text-[#EEF0F4]' : 'text-[#8B95A7]'
                    }`}
                  >
                    <BarChart3 className="h-3 w-3" /> {s.mathBarBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartType('line')}
                    className={`inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] ${
                      chartType === 'line' ? 'bg-[#1D2430] text-[#EEF0F4]' : 'text-[#8B95A7]'
                    }`}
                  >
                    <LineChart className="h-3 w-3" /> {s.mathLineBtn}
                  </button>
                </div>
              </div>

              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={s.mathCsvPh}
                className="font-mono-num w-full rounded-lg border border-white/[0.1] bg-[#0B0D10] p-3 text-[12.5px] text-[#EEF0F4]"
              />

              {datasetStats ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    [s.mathCount, String(datasetStats.count)],
                    [s.mathSum, datasetStats.sum.toFixed(2)],
                    [s.mathMean, datasetStats.mean.toFixed(2)],
                    [s.mathMedian, datasetStats.median.toFixed(2)],
                    [s.mathStdDev, datasetStats.stdDev.toFixed(2)],
                    [s.mathMinMax, `${datasetStats.min} / ${datasetStats.max}`],
                    [s.mathSlope, datasetStats.slope.toFixed(2)],
                    [s.mathR2, datasetStats.rSquared.toFixed(3)],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-white/[0.06] bg-[#0B0D10] p-2.5">
                      <div className="text-[10.5px] text-[#8B95A7]">{k}</div>
                      <div className="font-mono-num mt-0.5 text-[13px] font-semibold text-[#EEF0F4]">{v}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[12.5px] text-[#8B95A7]">{s.mathCsvEmpty}</p>
              )}

              <canvas
                ref={dataCanvasRef}
                width={520}
                height={220}
                className="mt-auto h-[210px] w-full rounded-lg border border-white/[0.08]"
              />
            </div>
          </div>
        ) : (
          /* TAB 2: GLOBAL CURRENCY CONVERTER */
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.1fr_1fr]">
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#EEF0F4]">{s.mathFxHeading}</h2>
                  <p className="text-[11.5px] text-[#8B95A7]">
                    {fmt(s.mathFxSource, { source: fxSnapshot.source, date: fxSnapshot.updatedAt })}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isRefreshingFx}
                  onClick={() => void handleRefreshRates()}
                  className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12px]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingFx ? 'animate-spin' : ''}`} />
                  {s.mathFxRefresh}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
                <label className="space-y-1 text-[12px] text-[#98A2B3]">
                  <span>{s.mathFxFrom}</span>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={fxAmount}
                      onChange={(e) => setFxAmount(e.target.value)}
                      className="font-mono-num h-10 flex-1 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[14px] text-[#EEF0F4]"
                    />
                    <select
                      value={fxFrom}
                      onChange={(e) => setFxFrom(e.target.value)}
                      className="h-10 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[13px] font-semibold text-[#EEF0F4]"
                    >
                      {currencyCodes.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    const tmp = fxFrom;
                    setFxFrom(fxTo);
                    setFxTo(tmp);
                  }}
                  aria-label={s.mathFxHeading}
                  className="dp-surface-btn inline-flex h-10 w-10 items-center justify-center rounded-md border"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>

                <label className="space-y-1 text-[12px] text-[#98A2B3]">
                  <span>{s.mathFxTo}</span>
                  <div className="flex gap-2">
                    <input
                      readOnly
                      value={convertedValue.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                      aria-label={s.mathFxTo}
                      className="font-mono-num h-10 flex-1 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[14px] font-semibold text-[#4ADE80]"
                    />
                    <select
                      value={fxTo}
                      onChange={(e) => setFxTo(e.target.value)}
                      className="h-10 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[13px] font-semibold text-[#EEF0F4]"
                    >
                      {currencyCodes.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <h3 className="mb-3 text-[13px] font-semibold text-[#EEF0F4]">
                {fmt(s.mathFxQuickComp, { amount: fxAmount || 0, currency: fxFrom })}
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {['USD', 'PHP', 'EUR', 'JPY', 'GBP', 'SGD', 'KRW', 'CNY', 'AUD'].map((code) => (
                  <div key={code} className="rounded-lg border border-white/[0.07] bg-[#0B0D10] p-2.5">
                    <div className="text-[11px] font-medium text-[#8B95A7]">{code}</div>
                    <div className="font-mono-num mt-0.5 text-[13px] font-semibold text-[#EEF0F4]">
                      {convertCurrencyAmount(Number(fxAmount) || 0, fxFrom, code, fxSnapshot.rates).toLocaleString(
                        undefined,
                        { maximumFractionDigits: 2 }
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
