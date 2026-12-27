import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Building2,
  ChevronDown,
  ChevronUp,
  FileBarChart2,
  FileCheck2,
  FileText,
  Landmark,
  Users,
} from 'lucide-react';
import type {
  FilingCategory,
  NormalizedFiling,
  TimelineEvent,
  TimelineYearGroup,
} from '../types/filings';
import { CATEGORY_COLORS, getCategoryColor } from '../lib/categoryColors';

interface CompanyTimelineProps {
  timelineByYear: TimelineYearGroup[];
  categories: FilingCategory[];
  filings: NormalizedFiling[];
}

const INITIAL_TIMELINE_LIMIT = 30;

function deriveIndianFyFromIso(iso: string | null): { label: string; sortKey: number } | null {
  if (!iso) return null;
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const startYear = month >= 4 ? year : year - 1;
  return {
    label: `FY ${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`,
    sortKey: startYear,
  };
}

function getEventIconConfig(ev: TimelineEvent): {
  Icon: typeof FileText;
  nodeClass: string;
  iconClass: string;
  accentHex: string;
} {
  if (ev.isGapPlaceholder || ev.severity === 'critical') {
    return {
      Icon: AlertCircle,
      nodeClass: 'bg-[#FEF2F2] border-[#FCA5A5] shadow-[0_2px_6px_rgba(220,38,38,0.16)]',
      iconClass: 'text-[#DC2626]',
      accentHex: '#DC2626',
    };
  }
  const catColor = getCategoryColor(ev.category, ev.title);
  if (ev.severity === 'attention') {
    const map: Partial<Record<FilingCategory, typeof FileText>> = {
      Financials: FileBarChart2,
      'Debt & Charges': Banknote,
      Leadership: Users,
      'Capital & Shares': Landmark,
      'Annual Return': FileCheck2,
      Incorporation: Building2,
    };
    return {
      Icon: map[ev.category] ?? AlertTriangle,
      nodeClass: 'bg-[#FFF7ED] border-[#FDBA74] shadow-[0_2px_6px_rgba(249,115,22,0.16)]',
      iconClass: 'text-[#EA580C]',
      accentHex: '#F97316',
    };
  }
  const IconMap: Record<FilingCategory, typeof FileText> = {
    Incorporation: Building2,
    Leadership: Users,
    Financials: FileBarChart2,
    'Annual Return': FileCheck2,
    'Capital & Shares': Landmark,
    'Debt & Charges': Banknote,
    Other: FileText,
  };
  return {
    Icon: IconMap[ev.category] ?? FileText,
    nodeClass: `${catColor.nodeBg} ${catColor.nodeBorder} shadow-[0_2px_6px_rgba(23,37,84,0.08)]`,
    iconClass: catColor.iconText,
    accentHex: catColor.accentHex,
  };
}

export function CompanyTimeline({
  timelineByYear,
  categories,
  filings,
}: CompanyTimelineProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | FilingCategory>('All');
  const [sortOrder, setSortOrder] = useState<'oldest' | 'newest'>('oldest');
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
  const [showRawKey, setShowRawKey] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_TIMELINE_LIMIT);

  const fyGroupedTimeline = useMemo<TimelineYearGroup[]>(() => {
    const flatEvents = timelineByYear.flatMap((g) => g.events);
    const map = new Map<string, { sortKey: number; events: TimelineEvent[] }>();

    for (const ev of flatEvents) {
      let label: string;
      let sortKey: number;

      if (ev.financialYear) {
        label = `FY ${ev.financialYear}`;
        const m = ev.financialYear.match(/^(\d{4})/);
        sortKey = m ? Number(m[1]) : ev.calendarYear ?? 9999;
      } else {
        const derived = deriveIndianFyFromIso(ev.filedIso);
        if (derived) {
          label = derived.label;
          sortKey = derived.sortKey;
        } else if (ev.calendarYear) {
          label = String(ev.calendarYear);
          sortKey = ev.calendarYear;
        } else {
          label = 'Undated';
          sortKey = 9999;
        }
      }

      const existing = map.get(label);
      if (existing) {
        existing.events.push(ev);
      } else {
        map.set(label, { sortKey, events: [ev] });
      }
    }

    const dir = sortOrder === 'oldest' ? 1 : -1;
    return [...map.entries()]
      .sort((a, b) => (a[1].sortKey - b[1].sortKey || a[0].localeCompare(b[0])) * dir)
      .map(([year, val]) => ({
        year,
        events: [...val.events].sort(
          (a, b) => (a.sortTimestamp - b.sortTimestamp || a.rawFilingIndex - b.rawFilingIndex) * dir
        ),
      }));
  }, [timelineByYear, sortOrder]);

  const filteredGroups = useMemo(() => {
    if (selectedCategory === 'All') return fyGroupedTimeline;
    return fyGroupedTimeline
      .map((group) => ({
        ...group,
        events: group.events.filter((ev) => ev.category === selectedCategory),
      }))
      .filter((group) => group.events.length > 0);
  }, [fyGroupedTimeline, selectedCategory]);

  const totalVisibleEvents = filteredGroups.reduce((acc, g) => acc + g.events.length, 0);

  const displayedGroups = useMemo(() => {
    if (totalVisibleEvents <= visibleLimit) return filteredGroups;
    const out: TimelineYearGroup[] = [];
    let remaining = visibleLimit;
    for (const group of filteredGroups) {
      if (remaining <= 0) break;
      const sliced = group.events.slice(0, remaining);
      out.push({ year: group.year, events: sliced });
      remaining -= sliced.length;
    }
    return out;
  }, [filteredGroups, totalVisibleEvents, visibleLimit]);

  const hasMore = totalVisibleEvents > visibleLimit;

  const displayedKeys = useMemo(
    () => displayedGroups.flatMap((g) => g.events.map((e) => e.key)),
    [displayedGroups]
  );

  const allExpanded =
    displayedKeys.length > 0 && displayedKeys.every((k) => expandedKeys.has(k));

  const toggleEvent = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleAll = () => {
    if (allExpanded) {
      setExpandedKeys(new Set());
      setShowRawKey(null);
    } else {
      setExpandedKeys(new Set(displayedKeys));
    }
  };

  return (
    <section id="timeline" className="scroll-mt-28 py-10 sm:py-14 md:scroll-mt-16">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[12px] font-semibold text-[#7C3AED]">
            Chronological history
          </p>
          <h2 className="mt-0.5 font-display text-[22px] font-bold tracking-[-0.025em] text-[#172554]">
            Company timeline
          </h2>
          <p className="mt-0.5 text-[13px] text-[#64748B] sm:text-[13.5px]">
            Year-by-year filings colour-coded by event category. Select any entry for details and raw JSON.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start sm:gap-2.5">
          <p className="font-mono text-[11.5px] tabular-nums text-[#6D28D9]">
            {hasMore
              ? `${visibleLimit} of ${totalVisibleEvents} events`
              : `${totalVisibleEvents} event${totalVisibleEvents === 1 ? '' : 's'} · ${filteredGroups.length} FY${filteredGroups.length === 1 ? '' : 's'}`}
          </p>
          <div className="flex items-center gap-1.5">
            {filteredGroups.length > 1 && (
              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'oldest' ? 'newest' : 'oldest'))}
                className="h-9 whitespace-nowrap rounded-lg border border-[#DDD6FE] bg-white px-3 text-[12px] font-semibold text-[#5B21B6] transition-colors hover:bg-[#F5F3FF] cursor-pointer sm:h-7 sm:px-2.5 sm:text-[11.5px]"
                title="Switch chronological order"
              >
                {sortOrder === 'oldest' ? 'Oldest first' : 'Newest first'}
              </button>
            )}
            {displayedKeys.length > 0 && (
              <button
                type="button"
                onClick={toggleAll}
                className="h-9 whitespace-nowrap rounded-lg px-2.5 text-[12px] font-semibold text-[#7C3AED] transition-colors hover:bg-[#EDE9FE] cursor-pointer sm:h-7 sm:px-2"
              >
                {allExpanded ? 'Collapse all' : 'Expand all'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Colour-coded category filter tabs */}
      {categories.length > 1 && (
        <div
          role="group"
          aria-label="Filter timeline by category"
          className="no-scrollbar mt-4 flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible"
        >
          {(['All', ...categories] as Array<'All' | FilingCategory>).map((cat) => {
            const active = selectedCategory === cat;
            const c = cat === 'All' ? null : CATEGORY_COLORS[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setVisibleLimit(INITIAL_TIMELINE_LIMIT);
                }}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[12px] font-semibold transition-colors duration-150 cursor-pointer sm:h-8 sm:px-3 ${
                  active
                    ? cat === 'All'
                      ? 'fs-brand-gradient border-transparent text-white shadow-[0_2px_8px_rgba(124,58,237,0.28)]'
                      : c!.activeBtn
                    : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#C4B5FD] hover:bg-[#F5F3FF]/70 hover:text-[#172554]'
                }`}
              >
                {c && (
                  <span
                    className={`h-2 w-2 rounded-full ${active ? 'bg-white' : c.dot}`}
                    aria-hidden="true"
                  />
                )}
                <span>{cat}</span>
              </button>
            );
          })}
        </div>
      )}

      {displayedGroups.length === 0 ? (
        <div className="fs-surface mt-5 p-8 text-center">
          <p className="text-[13.5px] font-semibold text-[#172554]">
            {timelineByYear.length === 0
              ? 'No timeline events found in the supplied records.'
              : 'No timeline events match the selected category.'}
          </p>
          {selectedCategory !== 'All' && (
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className="mt-2.5 text-[12px] font-semibold text-[#7C3AED] hover:underline cursor-pointer"
            >
              Show all categories
            </button>
          )}
        </div>
      ) : (
        <div className="fs-surface mt-4 divide-y divide-[#EDE9FE] overflow-hidden border-[#DDD6FE]">
          {displayedGroups.map((group) => (
            <div
              key={group.year}
              className="grid grid-cols-1 gap-3.5 px-4 py-4 sm:px-6 sm:py-5 md:grid-cols-[120px_1fr] md:gap-6"
            >
              {/* FY rail */}
              <div className="flex items-center justify-between md:block md:pt-0.5">
                <h3 className="inline-flex items-center rounded-lg bg-gradient-to-r from-[#EEF2FF] to-[#F5F3FF] px-2.5 py-1 font-mono text-[12px] font-bold tabular-nums text-[#4C1D95] border border-[#DDD6FE]/70">
                  {group.year}
                </h3>
                <p className="text-[11px] font-medium text-[#7C3AED]/80 md:mt-1.5 md:pl-1">
                  {group.events.length} {group.events.length === 1 ? 'event' : 'events'}
                </p>
              </div>

              {/* Colourful vertical rail */}
              <ol className="relative">
                {group.events.map((ev, idx) => {
                  const isLast = idx === group.events.length - 1;
                  const isExpanded = expandedKeys.has(ev.key) || ev.isGapPlaceholder;
                  const isRawVisible = showRawKey === ev.key;
                  const rawFiling =
                    ev.rawFilingIndex >= 0 ? filings[ev.rawFilingIndex] : null;
                  const iconCfg = getEventIconConfig(ev);
                  const catColor = getCategoryColor(ev.category, ev.title);
                  const NodeIcon = iconCfg.Icon;

                  return (
                    <li key={ev.key} className="relative pl-11 pb-4 last:pb-0">
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className="absolute left-[15px] top-8 bottom-0 w-[2px] rounded-full bg-gradient-to-b from-[#DDD6FE] via-[#BFDBFE] to-[#A5F3FC]"
                        />
                      )}

                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-0.5 flex h-8 w-8 items-center justify-center rounded-xl border ${iconCfg.nodeClass}`}
                      >
                        <NodeIcon className={`h-4 w-4 ${iconCfg.iconClass}`} />
                      </span>

                      <div className="min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => toggleEvent(ev.key)}
                            aria-expanded={isExpanded}
                            className="group min-w-0 flex-1 text-left cursor-pointer rounded"
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#64748B]">
                              <span className="font-mono font-medium tabular-nums text-[#334155]">
                                {ev.dateLabel}
                              </span>
                              <span
                                className={`font-semibold ${catColor.badgeText}`}
                              >
                                {ev.category}
                              </span>
                              {ev.category.toLowerCase() !== ev.form.toLowerCase() && (
                                <span className="font-mono text-[#64748B]">{ev.form}</span>
                              )}
                              {ev.filingId !== '—' && (
                                <span className="font-mono text-[#94A3B8]">
                                  {ev.filingId}
                                </span>
                              )}
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <h4
                                className={`text-[14px] font-semibold leading-snug transition-colors group-hover:text-[#7C3AED] ${
                                  ev.isGapPlaceholder
                                    ? 'text-[#DC2626] group-hover:text-[#B91C1C]'
                                    : 'text-[#172554]'
                                }`}
                              >
                                {ev.title}
                              </h4>
                              {ev.severity === 'critical' && !ev.isGapPlaceholder && (
                                <span className="text-[11px] font-semibold text-[#DC2626]">
                                  Critical
                                </span>
                              )}
                              {ev.severity === 'attention' && (
                                <span className="text-[11px] font-semibold text-[#EA580C]">
                                  Attention
                                </span>
                              )}
                            </div>
                          </button>

                          {!ev.isGapPlaceholder && (
                            <button
                              type="button"
                              onClick={() => toggleEvent(ev.key)}
                              aria-expanded={isExpanded}
                              aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${ev.title}`}
                              className="-mr-1.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-[#F5F3FF] hover:text-[#7C3AED] cursor-pointer sm:mt-0.5 sm:mr-0 sm:h-7 sm:w-7"
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </div>

                        {isExpanded && (
                          <div className="mt-2 space-y-1.5 rounded-xl bg-[#FAF8FF] border border-[#EDE9FE] px-3.5 py-2.5 animate-fs-fade">
                            <p className="max-w-2xl text-[13px] leading-relaxed text-[#475569]">
                              {ev.explanation}
                            </p>

                            {(ev.metaNotes.length > 0 || ev.flagNotes.length > 0) && (
                              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px]">
                                {ev.flagNotes.length > 0 && (
                                  <span
                                    className={`font-semibold ${
                                      ev.severity === 'critical'
                                        ? 'text-[#DC2626]'
                                        : 'text-[#C2410C]'
                                    }`}
                                  >
                                    {ev.flagNotes.join(' · ')}
                                  </span>
                                )}
                                {ev.flagNotes.length > 0 && ev.metaNotes.length > 0 && (
                                  <span aria-hidden="true" className="text-[#CBD5E1]">
                                    ·
                                  </span>
                                )}
                                {ev.metaNotes.length > 0 && (
                                  <span className="text-[#64748B]">
                                    {ev.metaNotes.join(' · ')}
                                  </span>
                                )}
                              </p>
                            )}

                            {rawFiling && (
                              <div className="pt-0.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShowRawKey(isRawVisible ? null : ev.key)
                                  }
                                  className="inline-flex min-h-[36px] items-center text-[12px] font-semibold text-[#7C3AED] hover:underline cursor-pointer sm:min-h-0 sm:text-[11.5px]"
                                >
                                  {isRawVisible
                                    ? 'Hide raw JSON'
                                    : 'Inspect raw JSON'}
                                </button>
                                {isRawVisible && (
                                  <pre className="mt-2 overflow-x-auto rounded-lg border border-[#DDD6FE] bg-white p-3 font-mono text-[11.5px] leading-relaxed text-[#334155]">
                                    {JSON.stringify(rawFiling.raw, null, 2)}
                                  </pre>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}

          {hasMore && (
            <div className="flex flex-wrap items-center justify-center gap-3 bg-[#FAF5FF] px-5 py-3.5">
              <button
                type="button"
                onClick={() =>
                  setVisibleLimit((prev) => prev + INITIAL_TIMELINE_LIMIT)
                }
                className="h-9 rounded-lg border border-[#DDD6FE] bg-white px-4 text-[12px] font-semibold text-[#5B21B6] transition-colors hover:bg-[#EDE9FE] cursor-pointer"
              >
                Show next{' '}
                {Math.min(INITIAL_TIMELINE_LIMIT, totalVisibleEvents - visibleLimit)}{' '}
                events
              </button>
              <button
                type="button"
                onClick={() => setVisibleLimit(totalVisibleEvents)}
                className="h-9 rounded-lg px-3 text-[12px] font-semibold text-[#7C3AED] hover:underline cursor-pointer"
              >
                Show all {totalVisibleEvents}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
