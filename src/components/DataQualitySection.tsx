import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileSearch,
  Info,
  ShieldAlert,
} from 'lucide-react';
import type {
  DataQualityIssue,
  NormalizedFiling,
  Severity,
} from '../types/filings';

interface DataQualitySectionProps {
  issues: DataQualityIssue[];
  assumptions: string[];
  totalExamined: number;
  duplicateCount: number;
  filings: NormalizedFiling[];
}

function SeverityLabel({ severity }: { severity: Severity }) {
  if (severity === 'critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#DC2626]">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Critical
      </span>
    );
  }
  if (severity === 'attention') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#EA580C]">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Attention
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0891B2]">
      <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Info
    </span>
  );
}

export function DataQualitySection({
  issues,
  assumptions,
  totalExamined,
  duplicateCount,
  filings,
}: DataQualitySectionProps) {
  const [expandedIssueId, setExpandedIssueId] = useState<string | null>(null);
  const [showAssumptions, setShowAssumptions] = useState(false);

  const summaryCounts = useMemo(() => {
    const cleanRecords = filings.filter(
      (f) =>
        f.issues.length === 0 &&
        !f.isDuplicate &&
        !f.isSuperseded &&
        !f.hasSuspectUnit
    ).length;

    const missingInfo = issues.filter(
      (i) => i.category === 'Missing Period' || i.category === 'Missing Metadata'
    ).length;

    const inconsistentRecords = filings.filter(
      (f) =>
        f.hasSuspectUnit ||
        f.statusLabel === 'Date conflict' ||
        f.issues.length > 0
    ).length;

    return {
      totalExamined,
      cleanRecords,
      missingInfo,
      duplicateCount,
      inconsistentRecords,
    };
  }, [filings, issues, totalExamined, duplicateCount]);

  const stats = [
    {
      label: 'Total examined',
      value: summaryCounts.totalExamined,
      cardClass: 'border-[#BFDBFE] bg-gradient-to-br from-white to-[#EFF6FF]',
      iconClass: 'bg-[#2563EB] text-white',
      valueClass: 'text-[#172554]',
      labelClass: 'text-[#1E40AF]',
      Icon: FileSearch,
    },
    {
      label: 'Valid records',
      value: summaryCounts.cleanRecords,
      cardClass: 'border-[#BBF7D0] bg-gradient-to-br from-white to-[#F0FDF4]',
      iconClass: 'bg-[#16A34A] text-white',
      valueClass: 'text-[#14532D]',
      labelClass: 'text-[#166534]',
      Icon: CheckCircle2,
    },
    {
      label: 'Missing info',
      value: summaryCounts.missingInfo,
      cardClass: 'border-[#FED7AA] bg-gradient-to-br from-white to-[#FFF7ED]',
      iconClass: 'bg-[#F97316] text-white',
      valueClass: 'text-[#9A3412]',
      labelClass: 'text-[#C2410C]',
      Icon: AlertTriangle,
    },
    {
      label: 'Duplicates',
      value: summaryCounts.duplicateCount,
      cardClass: 'border-[#FDE68A] bg-gradient-to-br from-white to-[#FEFCE8]',
      iconClass: 'bg-[#EAB308] text-white',
      valueClass: 'text-[#854D0E]',
      labelClass: 'text-[#A16207]',
      Icon: Copy,
    },
    {
      label: 'Inconsistent',
      value: summaryCounts.inconsistentRecords,
      cardClass: 'border-[#FECACA] bg-gradient-to-br from-white to-[#FEF2F2]',
      iconClass: 'bg-[#DC2626] text-white',
      valueClass: 'text-[#991B1B]',
      labelClass: 'text-[#B91C1C]',
      Icon: ShieldAlert,
    },
  ];

  return (
    <section id="data-quality" className="scroll-mt-28 py-10 sm:py-14 md:scroll-mt-16">
      <div className="mb-5">
        <p className="text-[12px] font-semibold text-[#0D9488]">
          Automated integrity checks
        </p>
        <h2 className="mt-0.5 font-display text-[22px] font-bold tracking-[-0.025em] text-[#172554]">
          Data quality audit &amp; methodology
        </h2>
        <p className="mt-0.5 max-w-3xl text-[13.5px] text-[#64748B]">
          Record-by-record validation log showing how raw dates, units, and duplicates were parsed without modifying source data.
        </p>
      </div>

      {/* 5 colourful summary cards showing actual calculated counts */}
      <dl className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stats.map((s, idx) => {
          const Icon = s.Icon;
          return (
            <div
              key={s.label}
              className={`fs-card-hover rounded-2xl border p-4 shadow-[0_2px_8px_rgba(23,37,84,0.03)] ${s.cardClass} ${
                idx === stats.length - 1
                  ? 'col-span-2 flex items-center justify-between lg:col-span-1 lg:block'
                  : ''
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl shadow-sm ${s.iconClass}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <dt className={`text-[11.5px] font-semibold leading-tight ${s.labelClass}`}>
                  {s.label}
                </dt>
              </div>
              <dd className={`font-display text-[26px] font-bold tabular-nums leading-none tracking-[-0.03em] lg:mt-3 ${s.valueClass}`}>
                {s.value}
              </dd>
            </div>
          );
        })}
      </dl>

      {/* Expandable audit log */}
      <div className="fs-surface overflow-hidden border-[#A5F3FC]/90">
        {issues.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-[13.5px] font-semibold text-[#172554]">
              No data-quality issues detected
            </p>
            <p className="mt-1 text-[13px] text-[#64748B]">
              All supplied records parsed with consistent dates, units, and unique filing IDs.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#E0F2FE]">
            {issues.map((dq) => {
              const isOpen = expandedIssueId === dq.id;
              return (
                <li key={dq.id}>
                  <button
                    type="button"
                    onClick={() => setExpandedIssueId(isOpen ? null : dq.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-start justify-between gap-4 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-[#F0FDFA]/70 cursor-pointer sm:px-6"
                  >
                    <div className="min-w-0 flex-1 grid grid-cols-1 gap-1 md:grid-cols-[105px_1fr_180px] md:items-baseline md:gap-4">
                      <div>
                        <SeverityLabel severity={dq.severity} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[#172554] leading-snug">
                          {dq.issue}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-[#0E7490]">
                          {dq.category}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 md:justify-end">
                        <span className="font-mono text-[11.5px] tabular-nums text-[#64748B]">
                          {dq.affectedRecord}
                        </span>
                      </div>
                    </div>

                    <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#0D9488] hover:bg-[#CCFBF1]">
                      {isOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#CCFBF1] bg-[#F0FDFA]/65 px-5 py-4 space-y-3 sm:px-6 animate-fs-fade">
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                          <p className="text-[11.5px] font-semibold text-[#0F766E]">
                            Treatment applied
                          </p>
                          <p className="mt-1 text-[12.5px] leading-relaxed text-[#334155]">
                            {dq.treatment}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11.5px] font-semibold text-[#0F766E]">
                            Raw evidence snippet
                          </p>
                          <p className="mt-1.5 border-l-2 border-[#06B6D4] bg-white rounded-r-lg pl-3 pr-3 py-1.5 font-mono text-[11.5px] leading-relaxed text-[#334155] break-words">
                            {dq.rawSnippet}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#64748B]">
                        <span>Financial year: {dq.financialYear}</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {dq.originalPreserved
                            ? 'Original record preserved'
                            : 'Not preserved'}
                        </span>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Accordion for calculation rules */}
      <div className="mt-4 rounded-xl border border-[#99F6E4]/80 bg-white/70 px-4">
        <button
          type="button"
          onClick={() => setShowAssumptions((prev) => !prev)}
          aria-expanded={showAssumptions}
          className="flex min-h-[48px] w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:text-[#0F766E] cursor-pointer"
        >
          <span className="text-[12.5px] font-semibold text-[#0F766E]">
            Calculation rules &amp; documented assumptions ({assumptions.length})
          </span>
          {showAssumptions ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-[#0D9488]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-[#0D9488]" aria-hidden="true" />
          )}
        </button>

        {showAssumptions && (
          <ul className="grid grid-cols-1 gap-x-8 gap-y-2 pb-4 text-[12px] leading-relaxed text-[#475569] md:grid-cols-2 animate-fs-fade">
            {assumptions.map((rule, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#06B6D4]"
                  aria-hidden="true"
                />
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
