import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle } from 'lucide-react';
import type {
  DataTreatmentMode,
  DisplayUnit,
  FinancialYearMetrics,
} from '../types/filings';
import {
  formatCurrencyInr,
  formatPercent,
  inrToDisplayNumber,
} from '../lib/parser';
import { InfoTooltip } from './InfoTooltip';

interface FinancialChartsProps {
  metrics: FinancialYearMetrics[];
  displayUnit: DisplayUnit;
  onDisplayUnitChange: (unit: DisplayUnit) => void;
  mode: DataTreatmentMode;
  onModeChange: (mode: DataTreatmentMode) => void;
  hasSuspectUnit: boolean;
  missingYears: string[];
}

type PeriodWindow = 'all' | '5y' | '3y';

interface ChartDatum {
  fy: string;
  revenue: number | null;
  profit: number | null;
  expenses: number | null;
  revenueInr: number | null;
  profitInr: number | null;
  expensesInr: number | null;
  expensesSource: 'reported' | 'derived' | null;
  marginPct: number | null;
  growthPct: number | null;
  isMissing: boolean;
  isExcluded: boolean;
  isSuspect: boolean;
  isAdjusted: boolean;
  isRevised: boolean;
  filingId: string;
}

const UNIT_SHORT: Record<DisplayUnit, string> = {
  crores: 'Cr',
  lakhs: 'L',
};

function formatShortFyTick(fy: string): string {
  const m = fy.match(/^(\d{4})-(\d{2})$/);
  if (m) return `'${m[1].slice(2)}–${m[2]}`;
  return fy;
}

function formatAxisTick(value: number, unit: DisplayUnit): string {
  if (value === 0) return '₹0';
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (unit === 'crores') {
    const str =
      abs >= 10 ? abs.toFixed(0) : abs >= 1 ? abs.toFixed(1) : abs.toFixed(2);
    return `${sign}₹${str}`;
  }
  return `${sign}₹${abs >= 100 ? Math.round(abs).toLocaleString('en-IN') : abs.toFixed(0)}`;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
  displayUnit: DisplayUnit;
  chartKind: 'revenue' | 'profit' | 'rev_exp' | 'growth_margin';
  suspectUnitLabel: string;
}

function ChartTooltip({
  active,
  payload,
  displayUnit,
  chartKind,
  suspectUnitLabel,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0].payload;

  const accentBorder =
    chartKind === 'revenue'
      ? 'border-t-[#2563EB]'
      : chartKind === 'profit'
      ? 'border-t-[#16A34A]'
      : chartKind === 'growth_margin'
      ? 'border-t-[#7C3AED]'
      : 'border-t-[#F97316]';

  return (
    <div
      className={`min-w-[216px] rounded-xl border border-[#E2E8F0] border-t-[3px] ${accentBorder} bg-white/98 px-3.5 py-3 shadow-[0_12px_30px_rgba(23,37,84,0.12)] backdrop-blur-sm`}
    >
      <div className="flex items-center justify-between gap-4 border-b border-[#F1F5F9] pb-1.5">
        <span className="font-display text-[12.5px] font-bold text-[#172554]">
          FY {d.fy}
        </span>
        <span className="font-mono text-[11px] text-[#64748B]">
          {d.isMissing ? 'Missing' : d.filingId}
        </span>
      </div>

      {d.isMissing ? (
        <p className="mt-2 text-[12px] text-[#DC2626]">
          No Accounts filing supplied for this year. Not zero-filled.
        </p>
      ) : d.isExcluded ? (
        <div className="mt-2 space-y-1 text-[12px]">
          <p className="font-semibold text-[#C2410C]">Held out of chart scale</p>
          <p className="text-[#334155]">
            As recorded: {formatCurrencyInr(d.revenueInr, displayUnit)} rev,{' '}
            {formatCurrencyInr(d.profitInr, displayUnit)} profit
          </p>
          <p className="text-[#334155]">
            Profit margin:{' '}
            <span className="font-mono tabular-nums">
              {formatPercent(d.marginPct)}
            </span>
          </p>
          <p className="text-[11px] text-[#64748B]">
            Switch mode above to compare raw or adjusted* figures.
          </p>
        </div>
      ) : (
        <dl className="mt-2 space-y-1.5 text-[12px]">
          {(chartKind === 'revenue' || chartKind === 'rev_exp') && (
            <div className="flex items-baseline justify-between gap-4">
              <dt className="inline-flex items-center gap-1.5 text-[#64748B]">
                <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                Revenue{d.isAdjusted ? '*' : ''}
              </dt>
              <dd className="font-mono font-semibold tabular-nums text-[#172554]">
                {formatCurrencyInr(d.revenueInr, displayUnit)}
              </dd>
            </div>
          )}
          {chartKind === 'rev_exp' && (
            <div className="flex items-baseline justify-between gap-4">
              <dt className="inline-flex items-center gap-1.5 text-[#64748B]">
                <span className="h-2 w-2 rounded-full bg-[#F97316]" />
                {d.expensesSource === 'reported' ? 'Expenses' : 'Implied expenses'}
                {d.isAdjusted ? '*' : ''}
              </dt>
              <dd className="font-mono font-semibold tabular-nums text-[#C2410C]">
                {formatCurrencyInr(d.expensesInr, displayUnit)}
              </dd>
            </div>
          )}
          {(chartKind === 'profit' || chartKind === 'rev_exp') && (
            <div className="flex items-baseline justify-between gap-4">
              <dt className="inline-flex items-center gap-1.5 text-[#64748B]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    (d.profitInr ?? 0) < 0 ? 'bg-[#DC2626]' : 'bg-[#16A34A]'
                  }`}
                />
                {(d.profitInr ?? 0) < 0 ? 'Net loss' : 'Net profit'}
                {d.isAdjusted ? '*' : ''}
              </dt>
              <dd
                className={`font-mono font-semibold tabular-nums ${
                  (d.profitInr ?? 0) < 0 ? 'text-[#DC2626]' : 'text-[#15803D]'
                }`}
              >
                {formatCurrencyInr(d.profitInr, displayUnit)}
              </dd>
            </div>
          )}
          {chartKind === 'growth_margin' && d.growthPct !== null && (
            <div className="flex items-baseline justify-between gap-4">
              <dt className="inline-flex items-center gap-1.5 text-[#64748B]">
                <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
                Revenue growth
              </dt>
              <dd
                className={`font-mono font-semibold tabular-nums ${
                  d.growthPct >= 0 ? 'text-[#6D28D9]' : 'text-[#DC2626]'
                }`}
              >
                {formatPercent(d.growthPct, { showPlus: true })}
              </dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-4">
            <dt className="inline-flex items-center gap-1.5 text-[#64748B]">
              <span className="h-2 w-2 rounded-full bg-[#0D9488]" />
              Profit margin
            </dt>
            <dd className="font-mono font-semibold tabular-nums text-[#0F766E]">
              {formatPercent(d.marginPct)}
            </dd>
          </div>
          {chartKind === 'revenue' && d.growthPct !== null && (
            <div className="flex items-baseline justify-between gap-4">
              <dt className="inline-flex items-center gap-1.5 text-[#64748B]">
                <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
                Change vs prev
              </dt>
              <dd
                className={`font-mono font-semibold tabular-nums ${
                  d.growthPct >= 0 ? 'text-[#6D28D9]' : 'text-[#DC2626]'
                }`}
              >
                {formatPercent(d.growthPct, { showPlus: true })}
              </dd>
            </div>
          )}
          {d.isRevised && (
            <p className="pt-1 text-[11px] font-medium text-[#2563EB]">
              Uses Revised Accounts filing ({d.filingId})
            </p>
          )}
          {d.isAdjusted && (
            <p className="pt-1 text-[11px] font-medium text-[#C2410C]">
              *Illustrative view reading raw “{suspectUnitLabel}” figure as crores
            </p>
          )}
          {d.isSuspect && !d.isAdjusted && (
            <p className="pt-1 text-[11px] font-medium text-[#C2410C]">
              Suspected unit mislabel in source JSON ({suspectUnitLabel})
            </p>
          )}
        </dl>
      )}
    </div>
  );
}

interface CustomDotProps {
  cx?: number;
  cy?: number;
  payload?: ChartDatum;
  defaultFill: string;
  profitMode?: boolean;
}

function TrendDot({ cx, cy, payload, defaultFill, profitMode }: CustomDotProps) {
  if (cx === undefined || cy === undefined || !payload) return null;
  if (profitMode && payload.profit === null) return null;
  if (!profitMode && payload.revenue === null) return null;

  const fill = payload.isAdjusted
    ? '#F97316'
    : payload.isSuspect
    ? '#DC2626'
    : profitMode && (payload.profit ?? 0) < 0
    ? '#DC2626'
    : defaultFill;

  return (
    <circle
      cx={cx}
      cy={cy}
      r={payload.isAdjusted || payload.isSuspect ? 5 : 4}
      fill={fill}
      stroke="#FFFFFF"
      strokeWidth={2}
    />
  );
}

export function FinancialCharts({
  metrics,
  displayUnit,
  onDisplayUnitChange,
  mode,
  onModeChange,
  hasSuspectUnit,
}: FinancialChartsProps) {
  const [periodWindow, setPeriodWindow] = useState<PeriodWindow>('all');

  const showWindowSelector = metrics.length >= 5;

  const windowedMetrics = useMemo(() => {
    if (periodWindow === '5y') return metrics.slice(-5);
    if (periodWindow === '3y') return metrics.slice(-3);
    return metrics;
  }, [metrics, periodWindow]);

  const suspectUnitLabel = useMemo(() => {
    const firstSuspect = metrics.find((m) => m.hasSuspectUnit);
    return firstSuspect?.unitOriginal ?? 'lakhs';
  }, [metrics]);

  const chartData = useMemo<ChartDatum[]>(() => {
    return windowedMetrics.map((m) => {
      const nullOut = m.isMissing || m.isExcludedInMode;
      return {
        fy: m.financialYear,
        revenue: nullOut ? null : inrToDisplayNumber(m.revenueInr, displayUnit),
        profit: nullOut ? null : inrToDisplayNumber(m.profitInr, displayUnit),
        expenses: nullOut ? null : inrToDisplayNumber(m.expensesInr, displayUnit),
        revenueInr: m.revenueInr,
        profitInr: m.profitInr,
        expensesInr: m.expensesInr,
        expensesSource: m.expensesSource,
        marginPct: m.profitMarginPct,
        growthPct: nullOut ? null : m.revenueGrowthPct,
        isMissing: m.isMissing,
        isExcluded: m.isExcludedInMode && !m.isMissing,
        isSuspect: m.hasSuspectUnit,
        isAdjusted: m.isHypotheticalAdjustment,
        isRevised: m.isRevised,
        filingId: m.filingId,
      };
    });
  }, [windowedMetrics, displayUnit]);

  const hasAnyFinancials = metrics.some((m) => !m.isMissing);
  const hasExpenses = chartData.some((d) => d.expenses !== null);
  const hasGrowthOrMargin = chartData.some(
    (d) => d.growthPct !== null || (!d.isMissing && !d.isExcluded && d.marginPct !== null)
  );
  const expensesAreDerived = windowedMetrics.some(
    (m) => m.expensesSource === 'derived'
  );
  const suspectYears = windowedMetrics
    .filter((m) => m.hasSuspectUnit)
    .map((m) => m.financialYear);
  const visibleMissingYears = windowedMetrics
    .filter((m) => m.isMissing)
    .map((m) => m.financialYear);
  const heldYears = chartData.filter((d) => d.isExcluded).map((d) => d.fy);

  const revDomainMax = useMemo(() => {
    const vals = chartData
      .map((d) => d.revenue)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    if (vals.length === 0) return 'auto' as const;
    const maxVal = Math.max(...vals);
    return maxVal > 0 ? Math.ceil(maxVal * 1.12 * 10) / 10 : 'auto';
  }, [chartData]);

  const plottedValid = chartData.filter(
    (d) => !d.isMissing && !d.isExcluded && d.revenueInr !== null
  );
  const peakRevDatum = plottedValid.reduce<ChartDatum | null>(
    (best, cur) =>
      best === null || (cur.revenueInr ?? -Infinity) > (best.revenueInr ?? -Infinity)
        ? cur
        : best,
    null
  );
  const lossCount = plottedValid.filter((d) => (d.profitInr ?? 0) < 0).length;

  if (!hasAnyFinancials) {
    return (
      <section id="financials" className="scroll-mt-28 py-10 sm:py-12 md:scroll-mt-16">
        <h2 className="font-display text-[22px] font-bold tracking-[-0.025em] text-[#172554]">
          Financial performance
        </h2>
        <div className="fs-surface mt-4 p-8 text-center">
          <p className="text-[13.5px] font-medium text-[#0F172A]">
            No financial statement charts to display
          </p>
          <p className="mt-1 text-[13px] text-[#64748B]">
            This dataset contains no Accounts filings with revenue or net profit figures.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section id="financials" className="scroll-mt-28 py-10 sm:py-14 md:scroll-mt-16">
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[12px] font-semibold text-[#2563EB]">
            Financial performance
          </p>
          <h2 className="mt-0.5 font-display text-[22px] font-bold tracking-[-0.025em] text-[#172554]">
            Revenue, profit &amp; growth trends
          </h2>
          <p className="mt-0.5 text-[13.5px] text-[#64748B]">
            Normalized into ₹ {displayUnit}. Missing periods remain blank rather than zero-filled.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {showWindowSelector && (
            <div
              role="group"
              aria-label="Time period range"
              className="grid w-full grid-cols-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 sm:inline-flex sm:w-auto"
            >
              {(
                [
                  { id: 'all', label: 'All FYs' },
                  { id: '5y', label: 'Last 5' },
                  { id: '3y', label: 'Last 3' },
                ] as Array<{ id: PeriodWindow; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriodWindow(opt.id)}
                  className={`h-9 whitespace-nowrap rounded-lg px-3 text-[12px] font-semibold transition-colors duration-150 cursor-pointer sm:h-7 ${
                    periodWindow === opt.id
                      ? 'fs-brand-gradient text-white shadow-[0_2px_6px_rgba(37,99,235,0.25)]'
                      : 'text-[#64748B] hover:text-[#172554]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <div
            role="group"
            aria-label="Display currency unit"
            className="grid w-full grid-cols-2 rounded-xl bg-[#EEF2FF] p-0.5 sm:inline-flex sm:w-auto"
          >
            {(['crores', 'lakhs'] as DisplayUnit[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => onDisplayUnitChange(u)}
                className={`h-9 whitespace-nowrap rounded-lg px-3 text-[12px] font-semibold transition-colors duration-150 cursor-pointer sm:h-7 ${
                  displayUnit === u
                    ? 'bg-white text-[#1D4ED8] shadow-[0_1px_4px_rgba(37,99,235,0.14)]'
                    : 'text-[#475569] hover:text-[#172554]'
                }`}
              >
                ₹ {u === 'crores' ? 'Crores' : 'Lakhs'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Suspect-unit control strip */}
      {hasSuspectUnit && suspectYears.length > 0 && (
        <div className="mt-4 flex flex-col gap-2.5 rounded-2xl border border-[#FED7AA] bg-gradient-to-r from-[#FFFBEB] via-[#FFF7ED] to-[#FEF3C7]/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-[#7C2D12]">
            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#F97316]/15 text-[#EA580C]">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <p>
              <strong className="font-semibold text-[#9A3412]">
                Suspect unit · FY {suspectYears.join(', ')}:
              </strong>{' '}
              Source records “{suspectUnitLabel}”, conflicting with neighboring years.
            </p>
          </div>
          <div
            role="group"
            aria-label="Data treatment mode for suspect unit"
            className="grid w-full grid-cols-3 gap-0.5 rounded-xl bg-[#FFEDD5] p-0.5 sm:inline-flex sm:w-auto sm:shrink-0"
          >
            {(
              [
                {
                  id: 'hold_suspect',
                  label: 'Exclude FY',
                  tip: 'Recommended: leave this year blank on charts so the suspected unit error does not distort trends.',
                },
                {
                  id: 'as_recorded',
                  label: 'Show literal',
                  tip: `Plot the exact figure using its raw "${suspectUnitLabel}" unit as stored in the JSON.`,
                },
                {
                  id: 'adjusted_crores',
                  label: 'Assume Cr*',
                  tip: 'Illustrative preview reading the raw figure in crores instead. Source JSON is never altered.',
                },
              ] as Array<{ id: DataTreatmentMode; label: string; tip: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                title={opt.tip}
                aria-pressed={mode === opt.id}
                onClick={() => onModeChange(opt.id)}
                className={`h-9 whitespace-nowrap rounded-lg px-2 text-[11.5px] font-semibold transition-colors duration-150 cursor-pointer sm:h-7 sm:px-2.5 ${
                  mode === opt.id
                    ? 'bg-white text-[#9A3412] shadow-[0_1px_3px_rgba(234,88,12,0.16)]'
                    : 'text-[#9A3412]/80 hover:text-[#7C2D12]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chart 1: Revenue trend — Blue + Cyan Area Gradient */}
        <div
          className="fs-surface fs-card-hover border-[#DBEAFE] bg-gradient-to-b from-white to-[#F8FBFF] p-4 sm:p-5"
          role="figure"
          aria-label={`Revenue trend line chart in rupees ${displayUnit}`}
        >
          <div className="mb-3 flex items-baseline justify-between gap-3 sm:mb-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-[#2563EB] to-[#06B6D4]" aria-hidden="true" />
                <h3 className="font-display text-[14.5px] font-bold text-[#172554]">
                  Revenue trend
                </h3>
              </div>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Annual turnover from Accounts filings
              </p>
            </div>
            <span className="shrink-0 whitespace-nowrap font-mono text-[11px] font-medium text-[#2563EB]">
              ₹ {UNIT_SHORT[displayUnit]}
            </span>
          </div>

          <div className="h-[220px] w-full sm:h-[255px]" data-testid="chart-revenue">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 14, left: -6, bottom: 2 }}
              >
                <defs>
                  <linearGradient id="fs-rev-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563EB" stopOpacity={0.28} />
                    <stop offset="55%" stopColor="#06B6D4" stopOpacity={0.1} />
                    <stop offset="100%" stopColor="#06B6D4" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                  strokeOpacity={0.7}
                />
                {visibleMissingYears.map((fy) => (
                  <ReferenceArea
                    key={`miss-rev-${fy}`}
                    x1={fy}
                    x2={fy}
                    fill="#FEE2E2"
                    fillOpacity={0.65}
                    ifOverflow="extendDomain"
                  />
                ))}
                {heldYears.map((fy) => (
                  <ReferenceArea
                    key={`held-rev-${fy}`}
                    x1={fy}
                    x2={fy}
                    fill="#FEF3C7"
                    fillOpacity={0.7}
                    ifOverflow="extendDomain"
                  />
                ))}
                <XAxis
                  dataKey="fy"
                  tickFormatter={formatShortFyTick}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'DM Sans' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={6}
                  padding={{ left: 10, right: 10 }}
                />
                <YAxis
                  domain={[0, revDomainMax]}
                  tickFormatter={(v: number) => formatAxisTick(v, displayUnit)}
                  tick={{
                    fontSize: 11,
                    fill: '#64748B',
                    fontFamily: 'JetBrains Mono',
                  }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <Tooltip
                  cursor={{ stroke: '#2563EB', strokeWidth: 1, strokeDasharray: '3 3', strokeOpacity: 0.45 }}
                  content={
                    <ChartTooltip
                      displayUnit={displayUnit}
                      chartKind="revenue"
                      suspectUnitLabel={suspectUnitLabel}
                    />
                  }
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  fill="url(#fs-rev-area)"
                  connectNulls={false}
                  animationDuration={320}
                  dot={<TrendDot defaultFill="#2563EB" />}
                  activeDot={{ r: 6, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 2.5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {(visibleMissingYears.length > 0 || heldYears.length > 0) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
              {visibleMissingYears.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-[3px] border border-[#FECACA] bg-[#FEE2E2]"
                    aria-hidden="true"
                  />
                  Missing ({visibleMissingYears.map(formatShortFyTick).join(', ')})
                </span>
              )}
              {heldYears.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-[3px] border border-[#FDE68A] bg-[#FEF3C7]"
                    aria-hidden="true"
                  />
                  Excluded — suspect unit ({heldYears.map(formatShortFyTick).join(', ')})
                </span>
              )}
            </div>
          )}
        </div>

        {/* Chart 2: Net profit / loss trend — Green Area Gradient */}
        <div
          className="fs-surface fs-card-hover border-[#DCFCE7] bg-gradient-to-b from-white to-[#F7FDF9] p-4 sm:p-5"
          role="figure"
          aria-label={`Net profit and loss line chart in rupees ${displayUnit}`}
        >
          <div className="mb-3 flex items-baseline justify-between gap-3 sm:mb-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-[#16A34A] to-[#0D9488]" aria-hidden="true" />
                <h3 className="font-display text-[14.5px] font-bold text-[#172554]">
                  Net profit and loss trend
                </h3>
              </div>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Green markers above zero · Red markers indicate loss
              </p>
            </div>
            <span className="shrink-0 whitespace-nowrap font-mono text-[11px] font-medium text-[#16A34A]">
              ₹ {UNIT_SHORT[displayUnit]}
            </span>
          </div>

          <div className="h-[220px] w-full sm:h-[255px]" data-testid="chart-profit">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 14, left: -6, bottom: 2 }}
              >
                <defs>
                  <linearGradient id="fs-prof-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#16A34A" stopOpacity={0.28} />
                    <stop offset="65%" stopColor="#0D9488" stopOpacity={0.08} />
                    <stop offset="100%" stopColor="#16A34A" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                  strokeOpacity={0.7}
                />
                {visibleMissingYears.map((fy) => (
                  <ReferenceArea
                    key={`miss-prof-${fy}`}
                    x1={fy}
                    x2={fy}
                    fill="#FEE2E2"
                    fillOpacity={0.65}
                    ifOverflow="extendDomain"
                  />
                ))}
                {heldYears.map((fy) => (
                  <ReferenceArea
                    key={`held-prof-${fy}`}
                    x1={fy}
                    x2={fy}
                    fill="#FEF3C7"
                    fillOpacity={0.7}
                    ifOverflow="extendDomain"
                  />
                ))}
                <XAxis
                  dataKey="fy"
                  tickFormatter={formatShortFyTick}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'DM Sans' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={6}
                  padding={{ left: 10, right: 10 }}
                />
                <YAxis
                  tickFormatter={(v: number) => formatAxisTick(v, displayUnit)}
                  tick={{
                    fontSize: 11,
                    fill: '#64748B',
                    fontFamily: 'JetBrains Mono',
                  }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <ReferenceLine y={0} stroke="#94A3B8" strokeWidth={1} strokeDasharray="2 2" />
                <Tooltip
                  cursor={{ stroke: '#16A34A', strokeWidth: 1, strokeDasharray: '3 3', strokeOpacity: 0.45 }}
                  content={
                    <ChartTooltip
                      displayUnit={displayUnit}
                      chartKind="profit"
                      suspectUnitLabel={suspectUnitLabel}
                    />
                  }
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  name="Net Profit / Loss"
                  stroke="#16A34A"
                  strokeWidth={2.5}
                  fill="url(#fs-prof-area)"
                  connectNulls={false}
                  animationDuration={320}
                  dot={<TrendDot defaultFill="#16A34A" profitMode />}
                  activeDot={{ r: 6, fill: '#16A34A', stroke: '#FFFFFF', strokeWidth: 2.5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {(visibleMissingYears.length > 0 || heldYears.length > 0) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
              {visibleMissingYears.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-[3px] border border-[#FECACA] bg-[#FEE2E2]"
                    aria-hidden="true"
                  />
                  Missing ({visibleMissingYears.map(formatShortFyTick).join(', ')})
                </span>
              )}
              {heldYears.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-[3px] border border-[#FDE68A] bg-[#FEF3C7]"
                    aria-hidden="true"
                  />
                  Excluded — suspect unit ({heldYears.map(formatShortFyTick).join(', ')})
                </span>
              )}
            </div>
          )}
        </div>

        {/* Chart 3: Revenue vs Expenses — Blue & Orange Gradient Bars */}
        {hasExpenses && (
          <div
            className={`fs-surface fs-card-hover border-[#E2E8F0] bg-gradient-to-b from-white to-[#FFFBF7] p-4 sm:p-5 ${
              hasGrowthOrMargin ? '' : 'lg:col-span-2'
            }`}
            role="figure"
            aria-label={`Revenue versus ${expensesAreDerived ? 'implied expenses' : 'expenses'} bar chart in rupees ${displayUnit}`}
          >
            <div className="mb-3 flex flex-col gap-2 sm:mb-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 font-display text-[14.5px] font-bold text-[#172554]">
                  <span>
                    Revenue vs. {expensesAreDerived ? 'implied expenses' : 'expenses'}
                  </span>
                  {expensesAreDerived && (
                    <InfoTooltip
                      label="Why expenses are labeled implied"
                      content="Source Accounts filings only list revenue and net profit. Implied expenses = Revenue − Net Profit (includes taxes, interest, and operating costs)."
                      align="left"
                    />
                  )}
                </h3>
                <span className="shrink-0 font-mono text-[11px] font-medium text-[#EA580C]">
                  ₹ {UNIT_SHORT[displayUnit]}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-gradient-to-b from-[#2563EB] to-[#06B6D4]" aria-hidden="true" />
                  Revenue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-gradient-to-b from-[#F97316] to-[#FB923C]" aria-hidden="true" />
                  {expensesAreDerived ? 'Implied expenses' : 'Expenses'}
                </span>
              </div>
            </div>

            <div className="h-[225px] w-full sm:h-[255px]" data-testid="chart-rev-exp">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 14, left: -6, bottom: 2 }}
                  barGap={3}
                >
                  <defs>
                    <linearGradient id="fs-bar-rev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563EB" />
                      <stop offset="100%" stopColor="#06B6D4" stopOpacity={0.85} />
                    </linearGradient>
                    <linearGradient id="fs-bar-exp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#F97316" />
                      <stop offset="100%" stopColor="#FDBA74" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E2E8F0"
                    strokeOpacity={0.7}
                  />
                  {visibleMissingYears.map((fy) => (
                    <ReferenceArea
                      key={`miss-exp-${fy}`}
                      x1={fy}
                      x2={fy}
                      fill="#FEE2E2"
                      fillOpacity={0.65}
                      ifOverflow="extendDomain"
                    />
                  ))}
                  {heldYears.map((fy) => (
                    <ReferenceArea
                      key={`held-exp-${fy}`}
                      x1={fy}
                      x2={fy}
                      fill="#FEF3C7"
                      fillOpacity={0.7}
                      ifOverflow="extendDomain"
                    />
                  ))}
                  <XAxis
                    dataKey="fy"
                    tickFormatter={formatShortFyTick}
                    tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'DM Sans' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                    interval="preserveStartEnd"
                    minTickGap={6}
                  />
                  <YAxis
                    tickFormatter={(v: number) => formatAxisTick(v, displayUnit)}
                    tick={{
                      fontSize: 11,
                      fill: '#64748B',
                      fontFamily: 'JetBrains Mono',
                    }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                  />
                  <Tooltip
                    cursor={{ fill: '#EFF6FF', opacity: 0.65 }}
                    content={
                      <ChartTooltip
                        displayUnit={displayUnit}
                        chartKind="rev_exp"
                        suspectUnitLabel={suspectUnitLabel}
                      />
                    }
                  />
                  <Bar
                    dataKey="revenue"
                    name="Revenue"
                    fill="url(#fs-bar-rev)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                    animationDuration={320}
                  >
                    {chartData.map((entry) => (
                      <Cell
                        key={`rev-${entry.fy}`}
                        fill={
                          entry.isAdjusted
                            ? '#EAB308'
                            : entry.isSuspect
                            ? '#DC2626'
                            : 'url(#fs-bar-rev)'
                        }
                        fillOpacity={entry.isAdjusted ? 0.85 : 1}
                      />
                    ))}
                  </Bar>
                  <Bar
                    dataKey="expenses"
                    name={
                      expensesAreDerived
                        ? 'Implied expenses (Rev − Profit)'
                        : 'Expenses'
                    }
                    fill="url(#fs-bar-exp)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                    animationDuration={320}
                  >
                    {chartData.map((entry) => (
                      <Cell
                        key={`exp-${entry.fy}`}
                        fill={
                          entry.isAdjusted
                            ? '#F59E0B'
                            : entry.isSuspect
                            ? '#FB7185'
                            : 'url(#fs-bar-exp)'
                        }
                        fillOpacity={entry.isAdjusted ? 0.72 : 1}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Chart 4: Growth & Profit Margin (%) — Purple Bars + Teal Line */}
        {hasGrowthOrMargin && (
          <div
            className={`fs-surface fs-card-hover border-[#EDE9FE] bg-gradient-to-b from-white to-[#FAF8FF] p-4 sm:p-5 ${
              hasExpenses ? '' : 'lg:col-span-2'
            }`}
            role="figure"
            aria-label="Revenue growth and profit margin percentage chart"
          >
            <div className="mb-3 flex flex-col gap-2 sm:mb-4">
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#EC4899]" aria-hidden="true" />
                  <h3 className="font-display text-[14.5px] font-bold text-[#172554]">
                    Growth &amp; margin (%)
                  </h3>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-medium text-[#7C3AED]">
                  L: growth · R: margin
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-gradient-to-b from-[#7C3AED] to-[#A78BFA]" aria-hidden="true" />
                  Revenue growth (left axis)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3.5 rounded-full bg-[#0D9488]" aria-hidden="true" />
                  Profit margin (right axis)
                </span>
              </div>
            </div>

            <div className="h-[225px] w-full sm:h-[255px]" data-testid="chart-growth-margin">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chartData}
                  margin={{ top: 8, right: 2, left: -8, bottom: 2 }}
                >
                  <defs>
                    <linearGradient id="fs-bar-growth" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7C3AED" />
                      <stop offset="100%" stopColor="#C4B5FD" stopOpacity={0.85} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E2E8F0"
                    strokeOpacity={0.7}
                  />
                  {visibleMissingYears.map((fy) => (
                    <ReferenceArea
                      key={`miss-gm-${fy}`}
                      yAxisId="growth"
                      x1={fy}
                      x2={fy}
                      fill="#FEE2E2"
                      fillOpacity={0.65}
                      ifOverflow="extendDomain"
                    />
                  ))}
                  {heldYears.map((fy) => (
                    <ReferenceArea
                      key={`held-gm-${fy}`}
                      yAxisId="growth"
                      x1={fy}
                      x2={fy}
                      fill="#FEF3C7"
                      fillOpacity={0.7}
                      ifOverflow="extendDomain"
                    />
                  ))}
                  <XAxis
                    dataKey="fy"
                    tickFormatter={formatShortFyTick}
                    tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'DM Sans' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                    interval="preserveStartEnd"
                    minTickGap={6}
                  />
                  <YAxis
                    yAxisId="growth"
                    tickFormatter={(v: number) => `${v}%`}
                    tick={{
                      fontSize: 10.5,
                      fill: '#6D28D9',
                      fontFamily: 'JetBrains Mono',
                    }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <YAxis
                    yAxisId="margin"
                    orientation="right"
                    tickFormatter={(v: number) => `${v}%`}
                    tick={{
                      fontSize: 10.5,
                      fill: '#0F766E',
                      fontFamily: 'JetBrains Mono',
                    }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                  />
                  <ReferenceLine yAxisId="growth" y={0} stroke="#94A3B8" strokeWidth={1} strokeDasharray="2 2" />
                  <Tooltip
                    cursor={{ fill: '#F5F3FF', opacity: 0.7 }}
                    content={
                      <ChartTooltip
                        displayUnit={displayUnit}
                        chartKind="growth_margin"
                        suspectUnitLabel={suspectUnitLabel}
                      />
                    }
                  />
                  <Bar
                    yAxisId="growth"
                    dataKey="growthPct"
                    name="Revenue growth (%)"
                    fill="url(#fs-bar-growth)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={26}
                    animationDuration={320}
                  >
                    {chartData.map((entry) => (
                      <Cell
                        key={`gr-${entry.fy}`}
                        fill={
                          entry.growthPct !== null && entry.growthPct < 0
                            ? '#EC4899'
                            : 'url(#fs-bar-growth)'
                        }
                      />
                    ))}
                  </Bar>
                  <Line
                    yAxisId="margin"
                    type="monotone"
                    dataKey="marginPct"
                    name="Profit margin (%)"
                    stroke="#0D9488"
                    strokeWidth={2.5}
                    connectNulls={false}
                    dot={{ r: 4, fill: '#0D9488', stroke: '#FFFFFF', strokeWidth: 1.75 }}
                    activeDot={{ r: 6, fill: '#0D9488', stroke: '#FFFFFF', strokeWidth: 2 }}
                    animationDuration={320}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Subtle tinted key takeaway callout */}
      <div className="mt-5 rounded-xl border border-[#DBEAFE] bg-gradient-to-r from-[#EFF6FF] via-[#F5F3FF]/70 to-[#ECFEFF]/70 px-4 py-3 text-[13px] leading-relaxed text-[#334155]">
        <strong className="font-semibold text-[#172554]">Key takeaway:</strong>{' '}
        {peakRevDatum && (
          <>
            Peak reported revenue in this view is{' '}
            <span className="font-semibold tabular-nums text-[#1D4ED8]">
              {formatCurrencyInr(peakRevDatum.revenueInr, displayUnit)}
            </span>{' '}
            (FY {peakRevDatum.fy}).{' '}
          </>
        )}
        {lossCount > 0 ? (
          <>
            Net losses occurred in {lossCount} of {plottedValid.length}{' '}
            plotted period{plottedValid.length === 1 ? '' : 's'}.{' '}
          </>
        ) : plottedValid.length > 1 ? (
          <>All {plottedValid.length} plotted periods were profitable. </>
        ) : null}
        {visibleMissingYears.length > 0 && (
          <>
            FY {visibleMissingYears.join(', ')} is shaded red because no Accounts filing was supplied.{' '}
          </>
        )}
        {hasSuspectUnit && suspectYears.length > 0 && mode === 'hold_suspect' && (
          <>
            FY {suspectYears.join(', ')} is held out (shaded amber) so a likely “{suspectUnitLabel}” mislabel does not distort the trend line.
          </>
        )}
        {hasSuspectUnit && suspectYears.length > 0 && mode === 'adjusted_crores' && (
          <>
            Amber markers (*) show FY {suspectYears.join(', ')} read in crores instead of “{suspectUnitLabel}” for comparison only — the source JSON is untouched.
          </>
        )}
        {hasSuspectUnit && suspectYears.length > 0 && mode === 'as_recorded' && (
          <>
            Red markers show FY {suspectYears.join(', ')} plotted using its literal “{suspectUnitLabel}” unit, creating a sharp drop that contradicts its profit margin.
          </>
        )}
      </div>
    </section>
  );
}
