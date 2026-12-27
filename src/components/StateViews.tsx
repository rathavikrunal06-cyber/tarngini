import { useRef, useState } from 'react';
import { AlertCircle, Database, FileJson, RotateCcw, Upload } from 'lucide-react';

export function DashboardSkeleton() {
  return (
    <div className="py-8 space-y-6 sm:py-10" aria-busy="true" aria-label="Loading filings">
      {/* Hero gradient skeleton */}
      <div className="rounded-2xl bg-gradient-to-br from-[#172554]/15 via-[#7C3AED]/12 to-[#06B6D4]/15 border border-[#DDD6FE]/60 p-6 sm:p-8 lg:p-10">
        <div className="flex flex-col gap-8 lg:flex-row lg:justify-between">
          <div className="flex-1 space-y-4">
            <div className="h-4 w-44 animate-pulse rounded-md bg-[#C4B5FD]/45" />
            <div className="h-10 w-full max-w-lg animate-pulse rounded-xl bg-[#93C5FD]/40" />
            <div className="h-4 w-full max-w-2xl animate-pulse rounded bg-[#DBEAFE]/70" />
            <div className="h-4 w-4/5 max-w-xl animate-pulse rounded bg-[#DBEAFE]/70" />
          </div>
          <div className="lg:w-68 space-y-3 rounded-2xl bg-white/60 p-5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex justify-between gap-4">
                <div className="h-3.5 w-24 animate-pulse rounded bg-[#DDD6FE]/60" />
                <div className="h-3.5 w-14 animate-pulse rounded bg-[#BFDBFE]/70" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 4 tinted KPI cards skeleton */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[
          'from-white to-[#DBEAFE]/60 border-[#BFDBFE]',
          'from-white to-[#DCFCE7]/60 border-[#BBF7D0]',
          'from-white to-[#EDE9FE]/60 border-[#DDD6FE]',
          'from-white to-[#FFEDD5]/60 border-[#FED7AA]',
        ].map((cls, i) => (
          <div
            key={i}
            className={`rounded-2xl border bg-gradient-to-br p-5 space-y-3 ${cls}`}
          >
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 animate-pulse rounded-xl bg-white/80" />
              <div className="h-3.5 w-20 animate-pulse rounded bg-white/80" />
            </div>
            <div className="h-7 w-24 animate-pulse rounded-md bg-white/80" />
            <div className="h-3 w-28 animate-pulse rounded bg-white/70" />
          </div>
        ))}
      </div>

      {/* Charts skeleton */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="h-[320px] rounded-2xl border border-[#E2E8F0] bg-white p-6 flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="h-4 w-40 animate-pulse rounded bg-[#DBEAFE]" />
              <div className="h-3 w-56 animate-pulse rounded bg-[#F1F5F9]" />
            </div>
            <div className="h-52 w-full animate-pulse rounded-xl bg-gradient-to-t from-[#EFF6FF] to-[#F8FAFC]" />
          </div>
        ))}
      </div>
    </div>
  );
}

interface EmptyStateProps {
  onFileSelected: (content: string, label: string) => void;
  onRestoreSample: () => void;
  onOpenLoader: () => void;
}

export function EmptyState({
  onFileSelected,
  onRestoreSample,
  onOpenLoader,
}: EmptyStateProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onFileSelected(reader.result, file.name);
      }
    };
    reader.readAsText(file);
  };

  return (
    <section className="mx-auto max-w-2xl py-16 px-4 sm:py-24 animate-fs-fade">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) readFile(file);
        }}
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors duration-150 sm:p-12 ${
          dragging
            ? 'border-[#7C3AED] bg-gradient-to-br from-[#EFF6FF] to-[#F5F3FF]'
            : 'border-[#C4B5FD] bg-gradient-to-br from-white via-[#F8FAFF] to-[#FAF5FF]'
        }`}
      >
        <div className="fs-brand-gradient mx-auto flex h-13 w-13 items-center justify-center rounded-2xl text-white shadow-[0_6px_18px_rgba(124,58,237,0.28)]">
          <FileJson className="h-6 w-6" aria-hidden="true" />
        </div>

        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-[#172554] [text-wrap:balance]">
          No company filing data loaded
        </h1>
        <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#475569]">
          Drop or upload an MCA filings JSON file to generate the company’s financial story, chronological timeline, and automated data-quality audit. Nothing is fabricated while empty.
        </p>

        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) readFile(file);
            e.target.value = '';
          }}
        />

        <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="fs-brand-gradient inline-flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.26)] transition-shadow sm:w-auto cursor-pointer"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Upload JSON file</span>
          </button>

          <button
            type="button"
            onClick={onRestoreSample}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#BFDBFE] bg-white px-5 py-2.5 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF] sm:w-auto cursor-pointer"
          >
            <Database className="h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
            <span>Load sample company</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenLoader}
          className="mt-5 inline-flex min-h-[36px] items-center text-xs font-semibold text-[#7C3AED] hover:underline cursor-pointer"
        >
          Or paste JSON / preview edge-case datasets
        </button>
      </div>
    </section>
  );
}

interface ErrorStateProps {
  title: string;
  message: string;
  details?: string;
  sourceLabel: string;
  onFileSelected: (content: string, label: string) => void;
  onRestoreSample: () => void;
  onOpenLoader: () => void;
}

export function InvalidJsonState({
  title,
  message,
  details,
  sourceLabel,
  onFileSelected,
  onRestoreSample,
  onOpenLoader,
}: ErrorStateProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <section
      className="mx-auto max-w-2xl py-16 px-4 sm:py-24 animate-fs-fade"
      role="alert"
    >
      <div className="rounded-2xl border border-[#FECACA] bg-gradient-to-br from-white to-[#FEF2F2]/75 p-6 shadow-[0_8px_24px_rgba(220,38,38,0.06)] sm:p-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DC2626] text-white shadow-[0_3px_10px_rgba(220,38,38,0.28)]">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#DC2626]">
              Could not read {sourceLabel}
            </p>
            <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-[#172554]">
              {title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">{message}</p>
            {details && (
              <pre className="mt-3 overflow-x-auto rounded-xl border border-[#FECACA] bg-white px-3.5 py-2.5 font-mono text-xs text-[#991B1B]">
                {details}
              </pre>
            )}

            <input
              ref={inputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      onFileSelected(reader.result, file.name);
                    }
                  };
                  reader.readAsText(file);
                }
                e.target.value = '';
              }}
            />

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="fs-brand-gradient inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold text-white transition-shadow cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload another file</span>
              </button>
              <button
                type="button"
                onClick={onRestoreSample}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#172554] transition-colors hover:bg-[#F8FAFC] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                <span>Restore sample company</span>
              </button>
              <button
                type="button"
                onClick={onOpenLoader}
                className="inline-flex min-h-[42px] items-center justify-center px-3 py-2 text-xs font-semibold text-[#7C3AED] hover:underline cursor-pointer"
              >
                Edit / paste JSON
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
