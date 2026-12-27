import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Search,
  X,
} from 'lucide-react';
import type { FilingCategory, NormalizedFiling } from '../types/filings';
import { formatDateReadable } from '../lib/parser';
import { getCategoryColor } from '../lib/categoryColors';

interface FilingsRegisterProps {
  filings: NormalizedFiling[];
  availableYears: string[];
  categories: FilingCategory[];
  externalSearch?: { query: string; nonce: number } | null;
}

type SortKey = 'date' | 'fy' | 'form' | 'category' | 'status';
type SortDir = 'asc' | 'desc';
type StatusFilter = 'All' | 'Clean' | 'Flagged' | 'Duplicate' | 'Revised';

const PAGE_SIZE_OPTIONS = [10, 20, 50];

function CategoryBadge({ category, title }: { category: FilingCategory; title?: string }) {
  const c = getCategoryColor(category, title);
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold ${c.badgeBg} ${c.badgeText} ${c.badgeBorder}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} aria-hidden="true" />
      <span>{category}</span>
    </span>
  );
}

function StatusIndicator({ status }: { status: string }) {
  if (status === 'Suspect unit' || status === 'Date conflict') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#DC2626]">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  }
  if (status === 'Duplicate' || status === 'Superseded') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#EA580C]">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  }
  if (status === 'Revised') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#2563EB]">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#16A34A]">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function FilingsRegister({
  filings,
  availableYears,
  categories,
  externalSearch,
}: FilingsRegisterProps) {
  const [query, setQuery] = useState('');
  const [fyFilter, setFyFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!externalSearch) return;
    setQuery(externalSearch.query);
    setFyFilter('All');
    setCategoryFilter('All');
    setStatusFilter('All');
    setPage(1);
    const match = filings.find(
      (f) => f.id.toLowerCase() === externalSearch.query.toLowerCase()
    );
    if (match) setExpandedIndex(match.index);
  }, [externalSearch, filings]);

  const statusCounts = useMemo(() => {
    return {
      clean: filings.filter(
        (f) => f.issues.length === 0 && !f.isDuplicate && !f.hasSuspectUnit && !f.isSuperseded
      ).length,
      flagged: filings.filter(
        (f) => f.hasSuspectUnit || f.issues.length > 0 || f.statusLabel === 'Date conflict'
      ).length,
      duplicate: filings.filter((f) => f.isDuplicate).length,
      revised: filings.filter((f) => f.isRevised).length,
    };
  }, [filings]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'date' ? 'desc' : 'asc');
    }
    setPage(1);
  };

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = filings.filter((f) => {
      if (fyFilter === '__NONE__' && f.financialYear !== null) return false;
      if (
        fyFilter !== 'All' &&
        fyFilter !== '__NONE__' &&
        f.financialYear !== fyFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'All' && f.category !== categoryFilter) return false;

      if (statusFilter === 'Clean') {
        if (f.issues.length > 0 || f.isDuplicate || f.hasSuspectUnit || f.isSuperseded) {
          return false;
        }
      } else if (statusFilter === 'Flagged') {
        if (!f.hasSuspectUnit && f.issues.length === 0 && f.statusLabel !== 'Date conflict') {
          return false;
        }
      } else if (statusFilter === 'Duplicate') {
        if (!f.isDuplicate) return false;
      } else if (statusFilter === 'Revised') {
        if (!f.isRevised) return false;
      }

      if (!q) return true;
      const haystack = [
        f.id,
        f.form,
        f.formCode ?? '',
        f.description,
        f.category,
        f.financialYear ?? '',
        f.filedRaw,
        f.filedDate.iso ?? '',
        f.statusLabel,
        f.personName ?? '',
        f.lender ?? '',
        f.note ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'date') {
        const ta = a.filedDate.timestamp ?? -1;
        const tb = b.filedDate.timestamp ?? -1;
        cmp = ta - tb;
      } else if (sortKey === 'fy') {
        cmp = (a.financialYear ?? '').localeCompare(b.financialYear ?? '');
      } else if (sortKey === 'form') {
        cmp = a.form.localeCompare(b.form);
      } else if (sortKey === 'category') {
        cmp = a.category.localeCompare(b.category);
      } else if (sortKey === 'status') {
        cmp = a.statusLabel.localeCompare(b.statusLabel);
      }
      if (cmp === 0) cmp = a.index - b.index;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filings, query, fyFilter, categoryFilter, statusFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedRows = filteredAndSorted.slice(startIdx, startIdx + pageSize);

  const hasActiveFilters =
    query.trim() !== '' ||
    fyFilter !== 'All' ||
    categoryFilter !== 'All' ||
    statusFilter !== 'All';

  const resetFilters = () => {
    setQuery('');
    setFyFilter('All');
    setCategoryFilter('All');
    setStatusFilter('All');
    setPage(1);
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="h-3 w-3 text-[#94A3B8]" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
    );
  };

  return (
    <section id="filings" className="scroll-mt-28 py-10 sm:py-14 md:scroll-mt-16">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[12px] font-semibold text-[#2563EB]">
            Source ledger
          </p>
          <h2 className="mt-0.5 font-display text-[22px] font-bold tracking-[-0.025em] text-[#172554]">
            Filings register
          </h2>
          <p className="mt-0.5 text-[13.5px] text-[#64748B]">
            Complete source register including duplicates and superseded filings.
          </p>
        </div>
        <p className="font-mono text-[11.5px] font-medium tabular-nums text-[#64748B]">
          Showing {pagedRows.length} of {filteredAndSorted.length} ({filings.length} raw)
        </p>
      </div>

      <div className="fs-surface mt-4 overflow-hidden">
        {/* Refined toolbar with rounded search & filter controls */}
        <div className="flex flex-col gap-2.5 border-b border-[#E2E8F0] bg-gradient-to-r from-[#F8FAFF] via-white to-[#FAF8FF] px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7C3AED]"
              aria-hidden="true"
            />
            <label htmlFor="filings-search" className="sr-only">
              Search filings
            </label>
            <input
              id="filings-search"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, form, director, lender..."
              className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-white py-1.5 pl-9 pr-9 text-[13.5px] text-[#172554] placeholder:text-[#94A3B8] shadow-[0_1px_2px_rgba(23,37,84,0.04)] transition-[border-color,box-shadow] focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15 focus:outline-none sm:h-9 sm:text-[13px]"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F5F3FF] hover:text-[#7C3AED] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <label htmlFor="fy-filter" className="sr-only">
              Filter by financial year
            </label>
            <select
              id="fy-filter"
              value={fyFilter}
              onChange={(e) => {
                setFyFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-[12.5px] font-medium text-[#172554] transition-colors hover:border-[#93C5FD] cursor-pointer sm:h-9 sm:w-auto sm:text-[12px]"
            >
              <option value="All">All FYs</option>
              {availableYears.map((fy) => (
                <option key={fy} value={fy}>
                  FY {fy}
                </option>
              ))}
              <option value="__NONE__">No FY (event)</option>
            </select>

            <label htmlFor="cat-filter" className="sr-only">
              Filter by category
            </label>
            <select
              id="cat-filter"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-[12.5px] font-medium text-[#172554] transition-colors hover:border-[#C4B5FD] cursor-pointer sm:h-9 sm:w-auto sm:text-[12px]"
            >
              <option value="All">All categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <label htmlFor="status-filter" className="sr-only">
              Filter by status
            </label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as StatusFilter);
                setPage(1);
              }}
              className="col-span-2 h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-[12.5px] font-medium text-[#172554] transition-colors hover:border-[#99F6E4] cursor-pointer sm:col-span-1 sm:h-9 sm:w-auto sm:text-[12px]"
            >
              <option value="All">All statuses ({filings.length})</option>
              <option value="Clean">Valid / clean ({statusCounts.clean})</option>
              <option value="Flagged">Flagged ({statusCounts.flagged})</option>
              <option value="Duplicate">Duplicate ({statusCounts.duplicate})</option>
              <option value="Revised">Revised ({statusCounts.revised})</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="col-span-2 h-10 rounded-xl bg-[#EDE9FE] px-3 text-[12.5px] font-semibold text-[#6D28D9] transition-colors hover:bg-[#DDD6FE] cursor-pointer sm:col-span-1 sm:h-9 sm:px-3 sm:text-[12px]"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>

        {/* Empty filter result */}
        {pagedRows.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-[13.5px] font-semibold text-[#172554]">
              No matching filings
            </p>
            <p className="mt-1 text-[13px] text-[#64748B]">
              Try adjusting your search query or clearing the active filters.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 h-9 rounded-lg border border-[#C4B5FD] bg-[#F5F3FF] px-4 text-[12px] font-semibold text-[#6D28D9] transition-colors hover:bg-[#EDE9FE] cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11.5px] font-semibold text-[#475569]">
                  <tr>
                    <th scope="col" className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('date')}
                        className="inline-flex items-center gap-1 hover:text-[#172554] cursor-pointer"
                      >
                        Filing date {renderSortIcon('date')}
                      </button>
                    </th>
                    <th scope="col" className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('fy')}
                        className="inline-flex items-center gap-1 hover:text-[#172554] cursor-pointer"
                      >
                        FY {renderSortIcon('fy')}
                      </button>
                    </th>
                    <th scope="col" className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('form')}
                        className="inline-flex items-center gap-1 hover:text-[#172554] cursor-pointer"
                      >
                        Form / ID {renderSortIcon('form')}
                      </button>
                    </th>
                    <th scope="col" className="py-2.5 px-3">
                      Description
                    </th>
                    <th scope="col" className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('category')}
                        className="inline-flex items-center gap-1 hover:text-[#172554] cursor-pointer"
                      >
                        Category {renderSortIcon('category')}
                      </button>
                    </th>
                    <th scope="col" className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('status')}
                        className="inline-flex items-center gap-1 hover:text-[#172554] cursor-pointer"
                      >
                        Status {renderSortIcon('status')}
                      </button>
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 pl-2 pr-5 text-right whitespace-nowrap"
                    >
                      Raw
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {pagedRows.map((row) => {
                    const isOpen = expandedIndex === row.index;
                    return (
                      <Fragment key={row.index}>
                        <tr
                          onClick={() => setExpandedIndex(isOpen ? null : row.index)}
                          title={isOpen ? 'Click to hide raw JSON' : 'Click to inspect raw JSON'}
                          className={`transition-colors hover:bg-[#F5F3FF]/60 cursor-pointer ${
                            row.isDuplicate ? 'bg-[#FEFCE8]/60' : ''
                          }`}
                        >
                          <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                            <span className="font-mono text-[12px] font-medium tabular-nums text-[#172554]">
                              {row.filedDate.iso
                                ? formatDateReadable(row.filedDate.iso)
                                : row.filedRaw || 'Not available'}
                            </span>
                            {row.filedDate.format === 'dmy-slash' && (
                              <span className="block font-mono text-[10px] text-[#94A3B8]">
                                raw: {row.filedRaw}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-[12px] tabular-nums text-[#475569] whitespace-nowrap">
                            {row.financialYear ?? '—'}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="font-semibold text-[#172554]">
                              {row.formCode ?? row.form}
                            </span>
                            <span className="block font-mono text-[11px] text-[#64748B]">
                              {row.id}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-[#334155] max-w-sm">
                            <p className="leading-snug">{row.description}</p>
                            {row.issues.length > 0 && (
                              <p className="mt-0.5 text-[11px] font-medium text-[#C2410C]">
                                {row.issues[0]}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <CategoryBadge category={row.category} title={row.description} />
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <StatusIndicator status={row.statusLabel} />
                          </td>
                          <td className="py-3 pl-2 pr-5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedIndex(isOpen ? null : row.index);
                              }}
                              aria-expanded={isOpen}
                              aria-label={`${isOpen ? 'Hide' : 'View'} raw JSON for ${row.id}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#7C3AED] transition-colors hover:bg-[#EDE9FE] cursor-pointer"
                            >
                              {isOpen ? (
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-gradient-to-r from-[#EFF6FF]/60 to-[#F5F3FF]/60">
                            <td colSpan={7} className="px-6 py-4">
                              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11.5px] font-semibold text-[#4C1D95]">
                                  Original raw JSON record (row #{row.index + 1})
                                </span>
                                {row.issues.length > 0 && (
                                  <span className="text-[11.5px] font-medium text-[#C2410C]">
                                    {row.issues.join(' · ')}
                                  </span>
                                )}
                              </div>
                              <pre className="overflow-x-auto rounded-xl border border-[#DDD6FE] bg-white p-3.5 font-mono text-[11.5px] leading-relaxed text-[#334155]">
                                {JSON.stringify(row.raw, null, 2)}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked filing cards */}
            <ul className="divide-y divide-[#E2E8F0] md:hidden">
              {pagedRows.map((row) => {
                const isOpen = expandedIndex === row.index;
                return (
                  <li
                    key={row.index}
                    className={`p-4 ${row.isDuplicate ? 'bg-[#FEFCE8]/60' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[#172554]">
                          {row.formCode ?? row.form}{' '}
                          <span className="font-mono text-[11.5px] font-normal text-[#64748B]">
                            · {row.id}
                          </span>
                        </p>
                        <p className="mt-0.5 font-mono text-[11.5px] tabular-nums text-[#64748B]">
                          {row.filedDate.iso
                            ? formatDateReadable(row.filedDate.iso)
                            : row.filedRaw || 'Not available'}
                          {row.financialYear ? ` · FY ${row.financialYear}` : ''}
                        </p>
                      </div>
                      <div className="shrink-0">
                        <StatusIndicator status={row.statusLabel} />
                      </div>
                    </div>

                    <p className="mt-2 text-[12.5px] leading-relaxed text-[#334155]">
                      {row.description}
                    </p>
                    {row.issues.length > 0 && (
                      <p className="mt-1 text-[11px] font-medium text-[#C2410C]">
                        {row.issues[0]}
                      </p>
                    )}

                    <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px]">
                      <CategoryBadge category={row.category} title={row.description} />
                      <button
                        type="button"
                        onClick={() => setExpandedIndex(isOpen ? null : row.index)}
                        className="inline-flex min-h-[38px] items-center gap-1 font-semibold text-[#7C3AED] cursor-pointer"
                      >
                        <span>{isOpen ? 'Hide JSON' : 'Inspect JSON'}</span>
                        {isOpen ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    {isOpen && (
                      <pre className="mt-2 overflow-x-auto rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] p-3 font-mono text-[11px] leading-relaxed text-[#334155]">
                        {JSON.stringify(row.raw, null, 2)}
                      </pre>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Pagination footer */}
            {(filteredAndSorted.length > 10 || totalPages > 1) && (
              <div className="flex flex-col gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex items-center gap-2 text-[12px] text-[#64748B]">
                  <span>Rows per page:</span>
                  <select
                    aria-label="Rows per page"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="h-10 rounded-xl border border-[#CBD5E1] bg-white px-2.5 font-mono text-[12.5px] text-[#172554] cursor-pointer sm:h-8 sm:rounded-lg sm:px-2 sm:text-[12px]"
                  >
                    {PAGE_SIZE_OPTIONS.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                  <span className="ml-2 font-mono tabular-nums text-[#64748B]">
                    {startIdx + 1}–
                    {Math.min(startIdx + pageSize, filteredAndSorted.length)} of{' '}
                    {filteredAndSorted.length}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 text-[12.5px] font-semibold text-[#172554] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer sm:h-8 sm:flex-none sm:rounded-lg sm:px-2.5 sm:text-[12px]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Prev
                  </button>
                  <span className="px-2 font-mono text-[12px] font-medium tabular-nums text-[#475569]">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 text-[12.5px] font-semibold text-[#172554] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer sm:h-8 sm:flex-none sm:rounded-lg sm:px-2.5 sm:text-[12px]"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
