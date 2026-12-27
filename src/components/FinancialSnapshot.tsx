import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  IndianRupee,
  Minus,
  Percent,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  DataTreatmentMode,
  DisplayUnit,
  FinancialYearMetrics,
} from '../types/filings';
import { formatCurrencyInr, formatPercent } from '../lib/parser';
import { InfoTooltip } from './InfoTooltip';

interface FinancialSnapshotProps {
  metrics: FinancialYearMetrics[];
  displayUnit: DisplayUnit;
  mode: DataTreatmentMode;
}

interface SparklineProps {
  values: number[];
  stroke: string;
  fillId: string;
  includeZero?: boolean;
}

function MiniSparkline({ values, stroke, fillId, includeZero = false }: SparklineProps) {
  if (values.length < 3) return null;

  const w = 68;
  const h = 26;
  const padX = 2.5;
  const padY = 3.5;

  const minVal = includeZero ? Math.min(0, ...values) : Math.min(...values);
  const maxVal = includeZero ? Math.max(0, ...values) : Math.max(...values);
  const span = maxVal - minVal || 1;

  const coords = values.map((v, idx) => {
    const x = padX + (idx / (values.length - 1)) * (w - padX * 2);
    const y = h - padY - ((v - minVal) / span) * (h - padY * 2);
    return { x, y };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(h - 1).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(h - 1).toFixed(1)} Z`;
  const last = coords[coords.length - 1];
  const zeroY =
    includeZero && minVal < 0 && maxVal > 0
      ? h - padY - ((0 - minVal) / span) * (h - padY * 2)
      : null;

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      fill="none"
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.24" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      {zeroY !== null && (
        <line
          x1={padX}
          y1={zeroY}
          x2={w - padX}
          y2={zeroY}
          stroke="#CBD5E1"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
      )}
      <path d={areaPath} fill={`url(#${fillId})`} />
      <path
        d={linePath}
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.75" fill={stroke} stroke="#FFFFFF" strokeWidth="1.25" />
    </svg>
  );
}

/** Splits "₹11.25 Cr" into numeral + muted unit suffix for crisp figure hierarchy */
function FormattedCurrencyFigure({
  valueInr,
  unit,
  toneClass = 'text-[#172554]',
  unitClass = 'text-[#64748B]',
}: {
  valueInr: number | null;
  unit: DisplayUnit;
  toneClass?: string;
  unitClass?: string;
}) {
  const formatted = formatCurrencyInr(valueInr, unit);
  const match = formatted.match(/^(.+?)\s+(Cr|L)$/);
  if (!match) {
    return (
      <span
        className={`whitespace-nowrap font-display text-[21px] font-bold leading-none tracking-[-0.03em] tabular-nums sm:text-[25px] xl:text-[28px] ${toneClass}`}
      >
        {formatted}
      </span>
    );
  }
  return (
    <span className="inline-flex items-baseline whitespace-nowrap">
      <span
        className={`font-display text-[21px] font-bold leading-none tracking-[-0.03em] tabular-nums sm:text-[25px] xl:text-[28px] ${toneClass}`}
      >
        {match[1]}
      </span>
      <span className={`ml-0.5 font-display text-[12px] font-semibold sm:ml-1 sm:text-[14px] ${unitClass}`}>
        {match[2]}
      </span>
    </span>
  );
}

export function FinancialSnapshot({
  metrics,
  displayUnit,
  mode,
}: FinancialSnapshotProps) {
  const valid = metrics.filter((m) => !m.isMissing && !m.isExcludedInMode);
  const latest = valid.length > 0 ? valid[valid.length - 1] : null;
  const prev = valid.length > 1 ? valid[valid.length - 2] : null;

  const isLatestSuspectComparison =
    mode === 'as_recorded' && Boolean(prev?.hasSuspectUnit);
  const isLatestAdjustedComparison =
    mode === 'adjusted_crores' && Boolean(prev?.isHypotheticalAdjustment);
  const excludedBetweenPrevAndLatest =
    prev && latest
      ? metrics
          .filter(
            (m) =>
              m.hasSuspectUnit &&
              m.isExcludedInMode &&
              m.financialYear > prev.financialYear &&
              m.financialYear < latest.financialYear
          )
          .map((m) => m.financialYear)
      : [];

  if (!latest) {
    return (
      <section aria-label="Key financial metrics" className="py-8 sm:py-10">
        <div className="fs-surface p-6">
          <h2 className="font-display text-[15px] font-semibold text-[#172554]">
            Financial snapshot unavailable
          </h2>
          <p className="mt-1 text-[13px] text-[#64748B]">
            No Accounts filings with revenue or net profit figures were found in the supplied JSON.
          </p>
        </div>
      </section>
    );
  }

  const revSeries = valid
    .map((m) => m.revenueInr)
    .filter((v): v is number => v !== null);
  const profitSeries = valid
    .map((m) => m.profitInr)
    .filter((v): v is number => v !== null);
  const growthSeries = valid
    .map((m) => m.revenueGrowthPct)
    .filter((v): v is number => v !== null);
  const marginSeries = valid
    .map((m) => m.profitMarginPct)
    .filter((v): v is number => v !== null);

  const revIsPos = (latest.revenueGrowthPct ?? 0) > 0;
  const revIsNeg = (latest.revenueGrowthPct ?? 0) < 0;
  const profitIsNeg = (latest.profitInr ?? 0) < 0;
  const marginDelta = latest.marginChangePp;

  const profitSubtext =
    latest.profitGrowthPct !== null && latest.comparisonYear
      ? isLatestSuspectComparison
        ? `Literal vs FY ${latest.comparisonYear} (suspect unit)`
        : `${formatPercent(latest.profitGrowthPct, { showPlus: true })} vs FY ${latest.comparisonYear}${
            latest.comparisonSpanYears && latest.comparisonSpanYears > 1
              ? ` (${latest.comparisonSpanYears} yrs)`
              : isLatestAdjustedComparison
              ? '*'
              : ''
          }`
      : 'First available year';

  const mobileProfitSubtext =
    latest.profitGrowthPct !== null && latest.comparisonYear
      ? isLatestSuspectComparison
        ? `vs ’${latest.comparisonYear.slice(2)} (suspect)`
        : `${formatPercent(latest.profitGrowthPct, { showPlus: true })} vs ’${latest.comparisonYear.slice(2)}${
            isLatestAdjustedComparison ? '*' : ''
          }`
      : 'First year';

  const mobileComparisonNote = latest.comparisonYear
    ? `vs FY ${latest.comparisonYear.slice(2)}${
        isLatestAdjustedComparison ? '*' : ''
      }`
    : 'Needs prior year';

  return (
    <section aria-label="Key financial metrics" className="py-7 sm:py-9">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {/* KPI 1: Revenue — Blue gradient identity */}
        <article className="fs-card-hover relative flex flex-col justify-between rounded-2xl border border-[#BFDBFE] bg-gradient-to-br from-white via-[#F5F9FF] to-[#DBEAFE]/85 p-3.5 shadow-[0_2px_10px_rgba(37,99,235,0.08)] sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-[0_3px_8px_rgba(37,99,235,0.3)] sm:h-9 sm:w-9">
                <IndianRupee className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-[11.5px] font-semibold text-[#1E40AF] sm:text-[12.5px]">
                  Revenue
                </h2>
                <span className="hidden font-mono text-[10.5px] tabular-nums text-[#3B82F6] sm:block">
                  FY {latest.financialYear}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-end justify-between gap-2 sm:mt-4">
            <p>
              <FormattedCurrencyFigure
                valueInr={latest.revenueInr}
                unit={displayUnit}
                toneClass="text-[#172554]"
                unitClass="text-[#2563EB]/80"
              />
            </p>
            <div className="hidden sm:block">
              <MiniSparkline values={revSeries} stroke="#2563EB" fillId="fs-spark-rev" />
            </div>
          </div>

          <div className="mt-2.5 text-[11px] leading-snug text-[#475569] sm:mt-3 sm:text-[11.5px]">
            {prev ? (
              <span className="tabular-nums truncate block">
                <span className="sm:hidden">FY {latest.financialYear} · vs {prev.financialYear.slice(2)}</span>
                <span className="hidden sm:inline">
                  Prev {formatCurrencyInr(prev.revenueInr, displayUnit)}
                  {isLatestAdjustedComparison ? '*' : ''} · ’{prev.financialYear.slice(2)}
                  {excludedBetweenPrevAndLatest.length > 0
                    ? ` (excl. ${excludedBetweenPrevAndLatest.map((y) => `’${y.slice(2)}`).join(', ')})`
                    : ''}
                </span>
              </span>
            ) : (
              <span>No prior year</span>
            )}
          </div>
        </article>

        {/* KPI 2: Net Profit — Green gradient identity (Red if loss) */}
        <article
          className={`fs-card-hover relative flex flex-col justify-between rounded-2xl border p-3.5 sm:p-5 ${
            profitIsNeg
              ? 'border-[#FECACA] bg-gradient-to-br from-white via-[#FEF2F2] to-[#FEE2E2]/85 shadow-[0_2px_10px_rgba(220,38,38,0.08)]'
              : 'border-[#BBF7D0] bg-gradient-to-br from-white via-[#F0FDF4] to-[#DCFCE7]/85 shadow-[0_2px_10px_rgba(22,163,74,0.08)]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white sm:h-9 sm:w-9 ${
                  profitIsNeg
                    ? 'bg-[#DC2626] shadow-[0_3px_8px_rgba(220,38,38,0.3)]'
                    : 'bg-[#16A34A] shadow-[0_3px_8px_rgba(22,163,74,0.3)]'
                }`}
              >
                <Wallet className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  className={`truncate text-[11.5px] font-semibold sm:text-[12.5px] ${
                    profitIsNeg ? 'text-[#991B1B]' : 'text-[#166534]'
                  }`}
                >
                  {profitIsNeg ? 'Net Loss' : 'Net Profit'}
                </h2>
                <span
                  className={`hidden font-mono text-[10.5px] tabular-nums sm:block ${
                    profitIsNeg ? 'text-[#DC2626]' : 'text-[#16A34A]'
                  }`}
                >
                  FY {latest.financialYear}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-end justify-between gap-2 sm:mt-4">
            <p>
              <FormattedCurrencyFigure
                valueInr={latest.profitInr}
                unit={displayUnit}
                toneClass={profitIsNeg ? 'text-[#991B1B]' : 'text-[#14532D]'}
                unitClass={profitIsNeg ? 'text-[#DC2626]/80' : 'text-[#16A34A]/80'}
              />
            </p>
            <div className="hidden sm:block">
              <MiniSparkline
                values={profitSeries}
                stroke={profitIsNeg ? '#DC2626' : '#16A34A'}
                fillId="fs-spark-profit"
                includeZero
              />
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-1 text-[11px] sm:mt-3 sm:text-[11.5px]">
            {isLatestSuspectComparison ? (
              <AlertTriangle
                className="h-3 w-3 shrink-0 text-[#EA580C] sm:h-3.5 sm:w-3.5"
                aria-hidden="true"
              />
            ) : (latest.profitGrowthPct ?? 0) > 0 ? (
              <ArrowUpRight
                className="h-3 w-3 shrink-0 text-[#16A34A] sm:h-3.5 sm:w-3.5"
                aria-hidden="true"
              />
            ) : (latest.profitGrowthPct ?? 0) < 0 ? (
              <ArrowDownRight
                className="h-3 w-3 shrink-0 text-[#DC2626] sm:h-3.5 sm:w-3.5"
                aria-hidden="true"
              />
            ) : (
              <Minus
                className="h-3 w-3 shrink-0 text-[#94A3B8] sm:h-3.5 sm:w-3.5"
                aria-hidden="true"
              />
            )}
            <span
              className={`tabular-nums truncate font-semibold ${
                isLatestSuspectComparison
                  ? 'text-[#C2410C]'
                  : (latest.profitGrowthPct ?? 0) > 0
                  ? 'text-[#15803D]'
                  : (latest.profitGrowthPct ?? 0) < 0
                  ? 'text-[#DC2626]'
                  : 'text-[#64748B]'
              }`}
            >
              <span className="sm:hidden">{mobileProfitSubtext}</span>
              <span className="hidden sm:inline">{profitSubtext}</span>
            </span>
          </div>
        </article>

        {/* KPI 3: Revenue Growth — Purple gradient identity */}
        <article
          className={`fs-card-hover relative flex flex-col justify-between rounded-2xl border p-3.5 sm:p-5 ${
            isLatestSuspectComparison
              ? 'border-[#FED7AA] bg-gradient-to-br from-white via-[#FFF7ED] to-[#FFEDD5]/85 shadow-[0_2px_10px_rgba(249,115,22,0.08)]'
              : 'border-[#DDD6FE] bg-gradient-to-br from-white via-[#FAF5FF] to-[#EDE9FE]/85 shadow-[0_2px_10px_rgba(124,58,237,0.08)]'
          }`}
        >
          <div className="flex items-start justify-between gap-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white sm:h-9 sm:w-9 ${
                  isLatestSuspectComparison
                    ? 'bg-[#EA580C] shadow-[0_3px_8px_rgba(234,88,12,0.3)]'
                    : 'bg-[#7C3AED] shadow-[0_3px_8px_rgba(124,58,237,0.3)]'
                }`}
              >
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  className={`inline-flex items-center gap-1 text-[11.5px] font-semibold sm:text-[12.5px] ${
                    isLatestSuspectComparison ? 'text-[#9A3412]' : 'text-[#5B21B6]'
                  }`}
                >
                  <span>Growth</span>
                  <InfoTooltip
                    label="How revenue growth is calculated"
                    content={
                      excludedBetweenPrevAndLatest.length > 0
                        ? `Compares FY ${latest.financialYear} against FY ${prev?.financialYear}. FY ${excludedBetweenPrevAndLatest.join(', ')} is excluded because its unit appears mislabelled.`
                        : `Change from FY ${prev?.financialYear ?? 'prior period'} to FY ${latest.financialYear}: (Latest − Previous) ÷ Previous.`
                    }
                    align="center"
                  />
                </h2>
                <span
                  className={`hidden font-mono text-[10.5px] tabular-nums sm:block ${
                    isLatestSuspectComparison ? 'text-[#EA580C]' : 'text-[#7C3AED]'
                  }`}
                >
                  {latest.comparisonSpanYears && latest.comparisonSpanYears > 1
                    ? `${latest.comparisonSpanYears}-yr span`
                    : 'YoY'}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-end justify-between gap-2 sm:mt-4">
            <p
              className={`whitespace-nowrap font-display text-[21px] font-bold leading-none tracking-[-0.03em] tabular-nums sm:text-[25px] xl:text-[28px] ${
                isLatestSuspectComparison
                  ? 'text-[#C2410C]'
                  : revIsNeg
                  ? 'text-[#DC2626]'
                  : 'text-[#4C1D95]'
              }`}
            >
              {latest.revenueGrowthPct !== null
                ? formatPercent(latest.revenueGrowthPct, { showPlus: true })
                : 'N/A'}
            </p>
            {!isLatestSuspectComparison && (
              <div className="hidden sm:block">
                <MiniSparkline
                  values={growthSeries}
                  stroke={revIsNeg ? '#DC2626' : '#7C3AED'}
                  fillId="fs-spark-growth"
                  includeZero
                />
              </div>
            )}
          </div>

          <div className="mt-2.5 flex items-center gap-1 text-[11px] text-[#5B21B6]/80 sm:mt-3 sm:text-[11.5px]">
            {isLatestSuspectComparison ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#C2410C] truncate">
                <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Suspect FY unit</span>
              </span>
            ) : (
              <>
                {revIsPos ? (
                  <ArrowUpRight
                    className="h-3 w-3 shrink-0 text-[#7C3AED] sm:h-3.5 sm:w-3.5"
                    aria-hidden="true"
                  />
                ) : revIsNeg ? (
                  <ArrowDownRight
                    className="h-3 w-3 shrink-0 text-[#DC2626] sm:h-3.5 sm:w-3.5"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="truncate font-medium">
                  <span className="sm:hidden">{mobileComparisonNote}</span>
                  <span className="hidden sm:inline">
                    {latest.comparisonNote ?? 'Needs a prior year'}
                  </span>
                </span>
              </>
            )}
          </div>
        </article>

        {/* KPI 4: Profit Margin — Orange / Coral gradient identity */}
        <article className="fs-card-hover relative flex flex-col justify-between rounded-2xl border border-[#FED7AA] bg-gradient-to-br from-white via-[#FFF7ED] to-[#FFEDD5]/85 p-3.5 shadow-[0_2px_10px_rgba(249,115,22,0.08)] sm:p-5">
          <div className="flex items-start justify-between gap-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F97316] text-white shadow-[0_3px_8px_rgba(249,115,22,0.3)] sm:h-9 sm:w-9">
                <Percent className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#9A3412] sm:text-[12.5px]">
                  <span className="truncate">Profit Margin</span>
                  <InfoTooltip
                    label="How profit margin is calculated"
                    content={`Net Profit ÷ Revenue for FY ${latest.financialYear}. Measured in percentage points (pp) when comparing to FY ${prev?.financialYear ?? 'prior year'}.`}
                    align="right"
                  />
                </h2>
                <span className="hidden font-mono text-[10.5px] tabular-nums text-[#EA580C] sm:block">
                  FY {latest.financialYear}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-end justify-between gap-2 sm:mt-4">
            <p
              className={`whitespace-nowrap font-display text-[21px] font-bold leading-none tracking-[-0.03em] tabular-nums sm:text-[25px] xl:text-[28px] ${
                (latest.profitMarginPct ?? 0) < 0
                  ? 'text-[#DC2626]'
                  : 'text-[#7C2D12]'
              }`}
            >
              {formatPercent(latest.profitMarginPct)}
            </p>
            <div className="hidden sm:block">
              <MiniSparkline
                values={marginSeries}
                stroke={(latest.profitMarginPct ?? 0) < 0 ? '#DC2626' : '#F97316'}
                fillId="fs-spark-margin"
                includeZero
              />
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-1 text-[11px] sm:mt-3 sm:text-[11.5px]">
            {marginDelta !== null && prev ? (
              <>
                {marginDelta > 0 ? (
                  <ArrowUpRight
                    className="h-3 w-3 shrink-0 text-[#EA580C] sm:h-3.5 sm:w-3.5"
                    aria-hidden="true"
                  />
                ) : marginDelta < 0 ? (
                  <ArrowDownRight
                    className="h-3 w-3 shrink-0 text-[#DC2626] sm:h-3.5 sm:w-3.5"
                    aria-hidden="true"
                  />
                ) : (
                  <Minus
                    className="h-3 w-3 shrink-0 text-[#94A3B8] sm:h-3.5 sm:w-3.5"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`tabular-nums font-semibold truncate ${
                    marginDelta > 0
                      ? 'text-[#C2410C]'
                      : marginDelta < 0
                      ? 'text-[#DC2626]'
                      : 'text-[#64748B]'
                  }`}
                >
                  {marginDelta > 0 ? '+' : marginDelta < 0 ? '−' : ''}
                  {Math.abs(marginDelta).toFixed(1)} pp
                  <span className="hidden sm:inline"> vs FY {prev.financialYear}</span>
                </span>
              </>
            ) : (
              <span className="text-[#9A3412]/80">Net profit ÷ rev</span>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}
