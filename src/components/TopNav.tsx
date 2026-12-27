import { useEffect, useState } from 'react';
import { Download, FileDown, Menu, Upload, X } from 'lucide-react';

interface TopNavProps {
  hasStory: boolean;
  companyName?: string | null;
  activeSection?: string;
  criticalCount?: number;
  onDownloadOriginal: () => void;
  onExportPdf?: () => void;
  onOpenLoader: () => void;
}

const NAV_LINKS = [
  { href: '#overview', id: 'overview', label: 'Overview' },
  { href: '#financials', id: 'financials', label: 'Financials' },
  { href: '#findings', id: 'findings', label: 'Risks' },
  { href: '#timeline', id: 'timeline', label: 'Timeline' },
  { href: '#data-quality', id: 'data-quality', label: 'Audit' },
  { href: '#filings', id: 'filings', label: 'Register' },
];

export function TopNav({
  hasStory,
  companyName,
  activeSection = 'overview',
  criticalCount = 0,
  onDownloadOriginal,
  onExportPdf,
  onOpenLoader,
}: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8F0]/90 bg-white/92 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Crisp single-line brand wordmark with gradient emblem */}
        <a
          href="#overview"
          className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap font-display text-[15.5px] font-bold tracking-[-0.025em] text-[#172554] rounded"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0 drop-shadow-[0_2px_6px_rgba(37,99,235,0.28)]"
          >
            <defs>
              <linearGradient id="fs-logo-grad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#7C3AED" />
              </linearGradient>
            </defs>
            <rect width="24" height="24" rx="6.5" fill="url(#fs-logo-grad)" />
            <path
              d="M6.8 7.6H16.6M6.8 12H13.4M6.8 16.4H10.4"
              stroke="#FFFFFF"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <circle cx="16.6" cy="16.4" r="2.2" fill="#06B6D4" />
          </svg>
          <span>FileSure</span>
        </a>

        {/* Zone 2: Clean typographic nav links with gradient underline */}
        {hasStory ? (
          <nav
            aria-label="Primary sections"
            className="hidden md:flex h-full items-center gap-6 text-[13px] font-medium text-[#64748B]"
          >
            {NAV_LINKS.map((link) => {
              const isActive = activeSection === link.id;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? 'true' : undefined}
                  className={`relative inline-flex h-full shrink-0 items-center whitespace-nowrap transition-colors duration-150 ${
                    isActive
                      ? 'font-semibold text-[#172554]'
                      : 'hover:text-[#2563EB]'
                  }`}
                >
                  {link.label}
                  {link.id === 'findings' && criticalCount > 0 && (
                    <span
                      className="ml-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FEE2E2] px-1 font-mono text-[10.5px] font-semibold tabular-nums text-[#DC2626]"
                      title={`${criticalCount} critical flag${criticalCount === 1 ? '' : 's'}`}
                    >
                      {criticalCount}
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-t-full bg-gradient-to-r from-[#2563EB] to-[#7C3AED]"
                    />
                  )}
                </a>
              );
            })}
          </nav>
        ) : (
          <div className="hidden md:block" />
        )}

        {/* Zone 3: Single vibrant primary action */}
        <div className="flex shrink-0 items-center gap-2">
          {hasStory ? (
            <button
              type="button"
              onClick={onDownloadOriginal}
              title="Download exact unmodified source JSON"
              className="fs-brand-gradient inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[12px] font-semibold text-white shadow-[0_3px_10px_rgba(37,99,235,0.28)] transition-shadow duration-150 hover:shadow-[0_4px_14px_rgba(124,58,237,0.34)] active:scale-[0.98] cursor-pointer md:h-8 sm:px-3.5"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Download JSON</span>
              <span className="sm:hidden">JSON</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLoader}
              className="fs-brand-gradient inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-[12px] font-semibold text-white shadow-[0_3px_10px_rgba(37,99,235,0.28)] transition-shadow duration-150 hover:shadow-[0_4px_14px_rgba(124,58,237,0.34)] active:scale-[0.98] cursor-pointer md:h-8"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Load JSON</span>
            </button>
          )}

          {hasStory && (
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#172554] transition-colors hover:border-[#C4B5FD] hover:bg-[#F5F3FF] md:hidden cursor-pointer"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mobile quick section rail with colourful active underline */}
      {hasStory && !mobileOpen && (
        <nav
          aria-label="Quick section navigation"
          className="border-t border-[#E2E8F0]/80 bg-gradient-to-r from-[#EFF6FF]/90 via-white/95 to-[#F5F3FF]/90 md:hidden"
        >
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto px-3">
            {NAV_LINKS.map((link) => {
              const isActive = activeSection === link.id;
              return (
                <a
                  key={`mob-${link.href}`}
                  href={link.href}
                  aria-current={isActive ? 'true' : undefined}
                  className={`relative inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap px-2.5 text-[12.5px] transition-colors ${
                    isActive
                      ? 'font-semibold text-[#172554]'
                      : 'font-medium text-[#64748B]'
                  }`}
                >
                  <span>{link.label}</span>
                  {link.id === 'findings' && criticalCount > 0 && (
                    <span className="ml-1.5 inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[#FEE2E2] px-1 font-mono text-[10px] font-semibold tabular-nums text-[#DC2626]">
                      {criticalCount}
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-t-full bg-gradient-to-r from-[#2563EB] to-[#7C3AED]"
                    />
                  )}
                </a>
              );
            })}
          </div>
        </nav>
      )}

      {/* Mobile navigation drawer */}
      {hasStory && mobileOpen && (
        <nav
          aria-label="Mobile sections"
          className="border-t border-[#E2E8F0] bg-white px-4 py-2.5 md:hidden animate-fs-fade"
        >
          {companyName && (
            <p className="mb-1.5 truncate px-3 text-[11px] font-medium text-[#64748B]">
              {companyName}
            </p>
          )}
          <div className="flex flex-col gap-0.5">
            {NAV_LINKS.map((link) => {
              const isActive = activeSection === link.id;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={isActive ? 'true' : undefined}
                  className={`flex min-h-[42px] items-center rounded-lg px-3 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-gradient-to-r from-[#EFF6FF] to-[#F5F3FF] font-semibold text-[#1D4ED8]'
                      : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#172554]'
                  }`}
                >
                  <span>{link.label}</span>
                  {link.id === 'findings' && criticalCount > 0 && (
                    <span className="ml-auto inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FEE2E2] px-1.5 font-mono text-[10.5px] font-semibold tabular-nums text-[#DC2626]">
                      {criticalCount}
                    </span>
                  )}
                </a>
              );
            })}
            <div className="mt-1.5 border-t border-[#F1F5F9] pt-1.5 space-y-0.5">
              {onExportPdf && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onExportPdf();
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2 rounded-lg px-3 text-[13px] font-semibold text-[#C2410C] transition-colors hover:bg-[#FFF7ED] cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Export PDF report</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenLoader();
                }}
                className="flex min-h-[42px] w-full items-center gap-2 rounded-lg px-3 text-[13px] font-semibold text-[#7C3AED] transition-colors hover:bg-[#F5F3FF] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Load another JSON</span>
              </button>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
