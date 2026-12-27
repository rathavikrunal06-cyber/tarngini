import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react';
import type { FindingItem, Severity } from '../types/filings';

interface FindingsSectionProps {
  findings: FindingItem[];
  onInspectFiling?: (filingId: string) => void;
}

type VisualTone = Severity | 'positive';

function getFindingVisualTone(item: FindingItem): VisualTone {
  if (
    item.severity === 'informational' &&
    item.kind === 'company-event' &&
    /\b(grew|profitable|expanded|increased|raised|milestone|rebound|improved)\b/i.test(
      item.title
    )
  ) {
    return 'positive';
  }
  return item.severity;
}

const TONE_META: Record<
  VisualTone,
  {
    label: string;
    cardClass: string;
    expandedBg: string;
    dividerClass: string;
    iconBgClass: string;
    textClass: string;
    evidenceBorder: string;
    Icon: typeof AlertCircle;
  }
> = {
  critical: {
    label: 'Critical',
    cardClass: 'border-[#FECACA] bg-[#FEF2F2]/90 hover:border-[#FCA5A5]',
    expandedBg: 'bg-white/75',
    dividerClass: 'border-[#FECACA]/70',
    iconBgClass: 'bg-[#DC2626] text-white shadow-[0_3px_8px_rgba(220,38,38,0.28)]',
    textClass: 'text-[#B91C1C]',
    evidenceBorder: 'border-[#F87171]',
    Icon: AlertCircle,
  },
  attention: {
    label: 'Attention',
    cardClass: 'border-[#FED7AA] bg-[#FFF7ED]/95 hover:border-[#FDBA74]',
    expandedBg: 'bg-white/75',
    dividerClass: 'border-[#FED7AA]/75',
    iconBgClass: 'bg-[#F97316] text-white shadow-[0_3px_8px_rgba(249,115,22,0.28)]',
    textClass: 'text-[#C2410C]',
    evidenceBorder: 'border-[#FB923C]',
    Icon: AlertTriangle,
  },
  informational: {
    label: 'Informational',
    cardClass: 'border-[#BFDBFE] bg-[#EFF6FF]/95 hover:border-[#93C5FD]',
    expandedBg: 'bg-white/75',
    dividerClass: 'border-[#BFDBFE]/75',
    iconBgClass: 'bg-[#2563EB] text-white shadow-[0_3px_8px_rgba(37,99,235,0.28)]',
    textClass: 'text-[#1D4ED8]',
    evidenceBorder: 'border-[#60A5FA]',
    Icon: Info,
  },
  positive: {
    label: 'Positive finding',
    cardClass: 'border-[#BBF7D0] bg-[#F0FDF4]/95 hover:border-[#86EFAC]',
    expandedBg: 'bg-white/75',
    dividerClass: 'border-[#BBF7D0]/75',
    iconBgClass: 'bg-[#16A34A] text-white shadow-[0_3px_8px_rgba(22,163,74,0.28)]',
    textClass: 'text-[#15803D]',
    evidenceBorder: 'border-[#4ADE80]',
    Icon: CheckCircle2,
  },
};

export function FindingsSection({
  findings,
  onInspectFiling,
}: FindingsSectionProps) {
  const [filter, setFilter] = useState<'all' | Severity>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(findings.filter((f) => f.severity === 'critical').map((f) => f.id))
  );

  const counts = useMemo(
    () => ({
      all: findings.length,
      critical: findings.filter((f) => f.severity === 'critical').length,
      attention: findings.filter((f) => f.severity === 'attention').length,
      informational: findings.filter((f) => f.severity === 'informational').length,
    }),
    [findings]
  );

  const visible = useMemo(
    () =>
      filter === 'all' ? findings : findings.filter((f) => f.severity === filter),
    [findings, filter]
  );

  const allExpanded =
    visible.length > 0 && visible.every((f) => expandedIds.has(f.id));

  const toggleItem = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(visible.map((f) => f.id)));
    }
  };

  return (
    <section id="findings" className="scroll-mt-28 py-10 sm:py-14 md:scroll-mt-16">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-[#EA580C]">
              Key insights &amp; risk review
            </p>
            <h2 className="mt-0.5 font-display text-[22px] font-bold tracking-[-0.025em] text-[#172554]">
              Risks, anomalies &amp; key events
            </h2>
            <p className="mt-0.5 text-[13px] text-[#64748B] sm:text-[13.5px]">
              {counts.critical > 0
                ? `${counts.critical} critical issue${counts.critical === 1 ? '' : 's'} require verification before relying on multi-year trends.`
                : 'Notable corporate events and data checks separated with source evidence.'}
            </p>
          </div>
          {visible.length > 0 && (
            <button
              type="button"
              onClick={toggleAll}
              className="h-9 shrink-0 whitespace-nowrap rounded-lg px-2 text-[12px] font-semibold text-[#EA580C] transition-colors hover:bg-[#FFEDD5] cursor-pointer lg:hidden"
            >
              {allExpanded ? 'Collapse' : 'Expand all'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {findings.length > 0 && (
            <div
              role="group"
              aria-label="Filter findings by severity"
              className="no-scrollbar flex w-full flex-nowrap gap-1 overflow-x-auto rounded-xl border border-[#FED7AA]/80 bg-white/85 p-1 shadow-[0_1px_3px_rgba(234,88,12,0.06)] sm:inline-flex sm:w-fit"
            >
              {(
                [
                  { id: 'all', label: `All (${counts.all})`, active: 'bg-[#172554] text-white' },
                  { id: 'critical', label: `Critical (${counts.critical})`, active: 'bg-[#DC2626] text-white' },
                  { id: 'attention', label: `Attention (${counts.attention})`, active: 'bg-[#F97316] text-white' },
                  { id: 'informational', label: `Info (${counts.informational})`, active: 'bg-[#2563EB] text-white' },
                ] as Array<{ id: 'all' | Severity; label: string; active: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`h-9 shrink-0 flex-1 whitespace-nowrap rounded-lg px-2.5 text-[12px] font-semibold tabular-nums transition-colors duration-150 cursor-pointer sm:h-7 sm:flex-none ${
                    filter === tab.id
                      ? `${tab.active} shadow-sm`
                      : 'text-[#64748B] hover:text-[#172554] hover:bg-[#FFF7ED]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {visible.length > 0 && (
            <button
              type="button"
              onClick={toggleAll}
              className="hidden h-8 whitespace-nowrap rounded-lg px-2.5 text-[12px] font-semibold text-[#C2410C] transition-colors hover:bg-[#FFEDD5] cursor-pointer lg:inline-flex lg:items-center"
            >
              {allExpanded ? 'Collapse all' : 'Expand all'}
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="fs-surface mt-5 p-8 text-center">
          <p className="text-[13.5px] font-semibold text-[#172554]">
            No findings in this category
          </p>
          <p className="mt-1 text-[13px] text-[#64748B]">
            {findings.length === 0
              ? 'No material anomalies or notable changes were detected in the supplied filings.'
              : 'Select another severity filter above to review all insights.'}
          </p>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {visible.map((item) => {
            const tone = getFindingVisualTone(item);
            const meta = TONE_META[tone];
            const Icon = meta.Icon;
            const isExpanded = expandedIds.has(item.id);

            return (
              <article
                key={item.id}
                className={`overflow-hidden rounded-2xl border shadow-[0_2px_8px_rgba(23,37,84,0.03)] transition-[border-color,box-shadow] duration-150 ${meta.cardClass}`}
              >
                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full items-start gap-3.5 px-4 py-4 text-left cursor-pointer sm:px-5"
                >
                  <span
                    className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.iconBgClass}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px]">
                      <span className={`font-semibold ${meta.textClass}`}>
                        {meta.label}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                      <span className="text-[#475569]">
                        {item.kind === 'data-quality'
                          ? 'Data quality'
                          : 'Company event'}
                      </span>
                      {item.affectedYears.length > 0 && (
                        <>
                          <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                          <span className="font-mono font-medium tabular-nums text-[#334155]">
                            FY {item.affectedYears.slice(0, 3).join(', ')}
                            {item.affectedYears.length > 3
                              ? ` +${item.affectedYears.length - 3}`
                              : ''}
                          </span>
                        </>
                      )}
                      {item.affectedFilingIds.length > 0 && (
                        <>
                          <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                          <span className="font-mono text-[#64748B]">
                            {item.affectedFilingIds.slice(0, 3).join(', ')}
                            {item.affectedFilingIds.length > 3
                              ? ` +${item.affectedFilingIds.length - 3}`
                              : ''}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="mt-1 font-display text-[15px] font-semibold leading-snug text-[#172554]">
                      {item.title}
                    </h3>
                    {!isExpanded && (
                      <p className="mt-0.5 line-clamp-1 text-[13px] text-[#475569]">
                        {item.whatHappened}
                      </p>
                    )}
                  </div>

                  <span className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/60 text-[#64748B]">
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                </button>

                {isExpanded && (
                  <dl
                    className={`grid grid-cols-1 gap-x-8 gap-y-4 border-t ${meta.dividerClass} ${meta.expandedBg} px-4 py-4 text-[13px] leading-relaxed md:grid-cols-2 sm:px-5 sm:pl-[68px] animate-fs-fade`}
                  >
                    <div>
                      <dt className="text-[11.5px] font-semibold text-[#475569]">
                        What happened
                      </dt>
                      <dd className="mt-1 text-[#334155]">{item.whatHappened}</dd>
                    </div>
                    <div>
                      <dt className="text-[11.5px] font-semibold text-[#475569]">
                        Why it matters
                      </dt>
                      <dd className="mt-1 text-[#334155]">{item.whyItMatters}</dd>
                    </div>
                    <div className="md:col-span-2">
                      <dt className="text-[11.5px] font-semibold text-[#475569]">
                        Supporting evidence
                      </dt>
                      <dd
                        className={`mt-1.5 overflow-x-auto border-l-2 ${meta.evidenceBorder} bg-white/90 rounded-r-lg pl-3 pr-3 py-2 font-mono text-[11.5px] leading-relaxed text-[#334155]`}
                      >
                        {item.evidence}
                      </dd>
                    </div>
                    <div className="md:col-span-2">
                      <dt className="text-[11.5px] font-semibold text-[#475569]">
                        How we handled it
                      </dt>
                      <dd className="mt-1 font-medium text-[#172554]">{item.howHandled}</dd>
                    </div>
                    {onInspectFiling && item.affectedFilingIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 md:col-span-2">
                        <span className="text-[11.5px] font-medium text-[#64748B]">
                          Jump to source record:
                        </span>
                        {item.affectedFilingIds.map((fid) => (
                          <button
                            key={fid}
                            type="button"
                            onClick={() => onInspectFiling(fid)}
                            className="inline-flex h-9 items-center rounded-lg border border-[#BFDBFE] bg-white px-3 font-mono text-[11.5px] font-semibold text-[#2563EB] shadow-sm transition-colors hover:bg-[#EFF6FF] cursor-pointer sm:h-7 sm:px-2.5 sm:text-[11px]"
                          >
                            {fid} in register →
                          </button>
                        ))}
                      </div>
                    )}
                  </dl>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
