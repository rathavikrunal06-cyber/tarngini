import {
  AlertTriangle,
  ChevronRight,
  Download,
  FileDown,
  FileJson,
  Loader2,
  Upload,
} from 'lucide-react';
import type { ProcessedCompanyStory } from '../types/filings';
import { formatCurrencyInr, formatDateReadable } from '../lib/parser';

interface HeroSectionProps {
  story: ProcessedCompanyStory;
  sourceLabel: string;
  onOpenLoader: () => void;
  onDownloadOriginal: () => void;
  onExportPdf: () => void;
  isExportingPdf?: boolean;
}

export function HeroSection({
  story,
  sourceLabel,
  onOpenLoader,
  onDownloadOriginal,
  onExportPdf,
  isExportingPdf = false,
}: HeroSectionProps) {
  const { company } = story;
  const activeDirectors = company.directors.filter(
    (d) => d.status === 'Active (per filings)'
  );
  const criticalFlags = story.dataQualityIssues.filter(
    (d) => d.severity === 'critical'
  ).length;
  const validFinancialYears = story.financialYears.filter(
    (f) => !f.isMissing
  ).length;

  const masterFacts = [
    {
      label: 'CIN / LLPIN',
      value: company.cinOrLlpin ?? 'Not available',
      mono: Boolean(company.cinOrLlpin),
      muted: !company.cinOrLlpin,
    },
    {
      label: 'Incorporated',
      value: company.incorporationDate
        ? formatDateReadable(company.incorporationDate)
        : 'Not available',
      sub:
        company.incorporationSource === 'filing'
          ? 'From filing'
          : undefined,
      muted: !company.incorporationDate,
    },
    {
      label: 'Category',
      value: company.companyType ?? 'Not available',
      sub:
        company.companyTypeSource === 'inferred-from-name'
          ? 'From legal name'
          : undefined,
      muted: !company.companyType,
    },
    {
      label: 'Status',
      value: company.currentStatus ?? 'Not available',
      muted: !company.currentStatus,
    },
    {
      label: 'Registered location',
      value: company.registeredState ?? 'Not available',
      muted: !company.registeredState,
    },
    {
      label: 'Last filing',
      value: company.lastFilingDate
        ? formatDateReadable(company.lastFilingDate)
        : 'Not available',
      sub: company.lastFilingId ?? undefined,
      muted: !company.lastFilingDate,
    },
  ];

  return (
    <section
      id="overview"
      className="fs-hero-bg relative overflow-hidden scroll-mt-28 text-white md:scroll-mt-16"
    >
      {/* Subtle geometric grid overlay */}
      <div
        aria-hidden="true"
        className="fs-hero-grid pointer-events-none absolute inset-0 opacity-65"
      />

      {/* Decorative crisp geometric SVG accents */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-[420px] w-[420px] opacity-25"
        viewBox="0 0 420 420"
        fill="none"
      >
        <circle cx="210" cy="210" r="190" stroke="#06B6D4" strokeWidth="1" />
        <circle cx="210" cy="210" r="142" stroke="#FFFFFF" strokeWidth="0.75" strokeDasharray="4 6" />
        <circle cx="210" cy="210" r="94" stroke="#EC4899" strokeWidth="1" strokeOpacity="0.8" />
      </svg>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 left-[12%] h-40 w-40 rounded-full border border-white/10"
      />

      <div className="relative mx-auto w-full max-w-6xl px-4 pt-6 pb-8 sm:px-6 sm:pt-9 sm:pb-10 lg:px-8">
        {/* Contextual breadcrumb row */}
        <div className="mb-5 flex items-center justify-between gap-3 sm:mb-6">
          <nav
            aria-label="Breadcrumb"
            className="min-w-0 flex items-center gap-x-1.5 text-[12px] text-blue-100/80"
          >
            <span className="shrink-0">Companies</span>
            <ChevronRight className="h-3 w-3 shrink-0 text-cyan-300/80" aria-hidden="true" />
            <span className="truncate font-medium text-white">
              Company Story
            </span>
            <span aria-hidden="true" className="hidden text-white/35 sm:inline mx-1 shrink-0">
              ·
            </span>
            <span className="hidden shrink-0 tabular-nums text-cyan-100/90 sm:inline">
              {story.rawFilingCount} filings analyzed
            </span>
          </nav>

          <button
            type="button"
            onClick={onOpenLoader}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/25 bg-white/10 px-3 text-[12px] font-medium text-white backdrop-blur-sm transition-colors duration-150 hover:border-white/40 hover:bg-white/20 active:scale-[0.98] cursor-pointer md:h-8"
          >
            <Upload className="h-3.5 w-3.5 text-cyan-200" aria-hidden="true" />
            <span className="sm:hidden">Load</span>
            <span className="hidden sm:inline">Load another JSON</span>
          </button>
        </div>

        <div className="animate-fs-fade">
          <div className="flex flex-col gap-7 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
            {/* Left hero narrative */}
            <div className="min-w-0 flex-1 max-w-2xl">
              <div className="mb-3 inline-flex items-center gap-2 text-[12px] font-medium text-cyan-200">
                <span className="h-1.5 w-1.5 rounded-full bg-[#06B6D4]" aria-hidden="true" />
                <span>Corporate &amp; Financial Story</span>
                {company.incorporationDate && (
                  <>
                    <span aria-hidden="true" className="text-white/35">·</span>
                    <span className="font-mono text-blue-100/90 tabular-nums">
                      Est. {company.incorporationDate.slice(0, 4)}
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-[clamp(1.85rem,3.4vw,2.65rem)] font-bold leading-[1.1] tracking-[-0.03em] text-white [text-wrap:balance]">
                {company.legalName ?? 'Company Story'}
              </h1>

              <div className="mt-4 space-y-2.5 text-[14.5px] leading-[1.62] text-blue-50/90 sm:text-[15px]">
                {story.executiveSummary.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>

              {/* Hero CTAs */}
              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={onDownloadOriginal}
                  className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-5 text-[13px] font-semibold text-[#172554] shadow-[0_8px_20px_rgba(15,23,42,0.22)] transition-colors duration-150 hover:bg-[#ECFEFF] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer sm:h-10"
                >
                  <Download className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  <span>Download JSON</span>
                </button>
                <button
                  type="button"
                  onClick={onExportPdf}
                  disabled={isExportingPdf}
                  className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-cyan-300/45 bg-cyan-400/15 px-4 text-[13px] font-semibold text-white backdrop-blur-sm transition-colors duration-150 hover:border-cyan-200/70 hover:bg-cyan-400/25 active:scale-[0.98] disabled:opacity-65 disabled:cursor-wait cursor-pointer sm:h-10"
                >
                  {isExportingPdf ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-cyan-200" aria-hidden="true" />
                  ) : (
                    <FileDown className="h-4 w-4 shrink-0 text-cyan-200" aria-hidden="true" />
                  )}
                  <span>{isExportingPdf ? 'Generating...' : 'Export PDF'}</span>
                </button>
                <a
                  href="#financials"
                  className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/25 bg-white/10 px-4 text-[13px] font-medium text-white backdrop-blur-sm transition-colors duration-150 hover:border-white/40 hover:bg-white/20 sm:h-10"
                >
                  <span>Explore financials</span>
                  <ChevronRight className="h-3.5 w-3.5 text-cyan-200" aria-hidden="true" />
                </a>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-blue-100/75">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <FileJson className="h-3.5 w-3.5 shrink-0 text-cyan-300/90" aria-hidden="true" />
                  <span className="truncate font-mono">{sourceLabel}</span>
                </span>
                {company.datasetNote && (
                  <>
                    <span aria-hidden="true" className="hidden text-white/30 sm:inline">
                      ·
                    </span>
                    <span>{company.datasetNote}</span>
                  </>
                )}
              </div>
            </div>

            {/* Right frosted glass company summary card */}
            <aside
              aria-label="Filing summary"
              className="shrink-0 rounded-2xl border border-white/20 bg-white/12 p-5 shadow-[0_14px_34px_rgba(15,23,42,0.24)] backdrop-blur-md lg:w-72"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/15">
                <h2 className="font-display text-[13px] font-semibold text-white">
                  Company summary
                </h2>
                <span className="h-2 w-2 rounded-full bg-[#06B6D4]" aria-hidden="true" />
              </div>

              <dl className="mt-2.5 space-y-0.5 text-[13px] lg:space-y-1.5">
                <a
                  href="#filings"
                  title="Jump to filings register"
                  className="flex min-h-[38px] items-center justify-between gap-4 rounded-lg px-2 -mx-2 transition-colors hover:bg-white/12 lg:min-h-0 lg:py-1"
                >
                  <dt className="text-blue-100/85">Unique filings</dt>
                  <dd className="inline-flex items-center gap-1 font-mono text-[12.5px] font-semibold tabular-nums text-white">
                    <span>
                      {story.uniqueFilingCount}
                      <span className="text-blue-200/70"> / {story.rawFilingCount}</span>
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-cyan-200/80 lg:hidden" aria-hidden="true" />
                  </dd>
                </a>
                <a
                  href="#financials"
                  title="Jump to financial charts"
                  className="flex min-h-[38px] items-center justify-between gap-4 rounded-lg px-2 -mx-2 transition-colors hover:bg-white/12 lg:min-h-0 lg:py-1"
                >
                  <dt className="text-blue-100/85">Financial years</dt>
                  <dd className="inline-flex items-center gap-1 font-mono text-[12.5px] font-semibold tabular-nums text-white">
                    <span>
                      {validFinancialYears}
                      {story.missingFinancialYears.length > 0 && (
                        <span className="ml-1 text-amber-300">
                          ({story.missingFinancialYears.length} gap)
                        </span>
                      )}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-cyan-200/80 lg:hidden" aria-hidden="true" />
                  </dd>
                </a>
                <a
                  href="#findings"
                  title="Jump to risks and anomalies"
                  className="flex min-h-[38px] items-center justify-between gap-4 rounded-lg px-2 -mx-2 transition-colors hover:bg-white/12 lg:min-h-0 lg:py-1"
                >
                  <dt className="text-blue-100/85">Critical flags</dt>
                  <dd
                    className={`inline-flex items-center gap-1 font-mono text-[12.5px] font-semibold tabular-nums ${
                      criticalFlags > 0 ? 'text-rose-200' : 'text-emerald-200'
                    }`}
                  >
                    <span>{criticalFlags}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-cyan-200/80 lg:hidden" aria-hidden="true" />
                  </dd>
                </a>
                {company.totalEquityRaisedInr !== null && (
                  <div className="flex min-h-[34px] items-center justify-between gap-4 pr-[18px] lg:min-h-0 lg:py-1 lg:pr-0">
                    <dt className="text-blue-100/85">Equity raised</dt>
                    <dd className="font-mono text-[12.5px] font-semibold tabular-nums text-cyan-200">
                      {formatCurrencyInr(company.totalEquityRaisedInr, 'lakhs', {
                        compact: true,
                      })}
                    </dd>
                  </div>
                )}
                {company.latestShareholders !== null && (
                  <div className="flex min-h-[34px] items-center justify-between gap-4 pr-[18px] lg:min-h-0 lg:py-1 lg:pr-0">
                    <dt className="text-blue-100/85">Shareholders</dt>
                    <dd className="font-mono text-[12.5px] font-semibold tabular-nums text-white">
                      {company.latestShareholders}
                      <span className="ml-1 text-[11px] font-normal text-blue-200/75">
                        ({company.latestShareholdersFy})
                      </span>
                    </dd>
                  </div>
                )}
              </dl>

              {activeDirectors.length > 0 && (
                <div className="mt-3.5 border-t border-white/15 pt-3">
                  <p className="text-[11px] font-medium text-blue-100/75">
                    Active directors
                  </p>
                  <p className="mt-1 text-[13px] font-medium leading-snug text-white">
                    {activeDirectors.map((d) => d.name).join(', ')}
                  </p>
                </div>
              )}
            </aside>
          </div>

          {/* Translucent company identification strip */}
          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 rounded-2xl border border-white/15 bg-white/[0.08] px-5 py-4 backdrop-blur-sm sm:grid-cols-3 lg:grid-cols-6">
            {masterFacts.map((item) => (
              <div key={item.label} className="min-w-0">
                <dt className="text-[11px] font-medium text-cyan-100/80">
                  {item.label}
                </dt>
                <dd
                  className={`mt-1 text-[13px] font-semibold leading-snug break-words ${
                    item.mono ? 'font-mono text-[12.5px] tabular-nums' : ''
                  } ${item.muted ? 'font-normal text-blue-200/60' : 'text-white'}`}
                >
                  {item.value}
                </dd>
                {item.sub && (
                  <dd className="mt-0.5 text-[11px] leading-tight text-blue-100/70">
                    {item.sub}
                  </dd>
                )}
              </div>
            ))}
          </dl>

          {story.dataWarnings.length > 0 && (
            <div
              role="status"
              className="mt-5 flex flex-col gap-2 rounded-xl border border-amber-300/45 bg-amber-400/18 px-4 py-3 text-[12.5px] leading-relaxed text-amber-50 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"
                  aria-hidden="true"
                />
                <span>{story.dataWarnings.join(' ')}</span>
              </div>
              {criticalFlags > 0 && (
                <a
                  href="#findings"
                  className="inline-flex min-h-[36px] shrink-0 items-center whitespace-nowrap font-semibold text-amber-200 underline underline-offset-2 hover:text-white pl-6 sm:pl-0"
                >
                  Review flags →
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
