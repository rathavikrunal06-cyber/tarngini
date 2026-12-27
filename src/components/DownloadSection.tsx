import { Download, FileDown, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import type { DataTreatmentMode, ProcessedCompanyStory } from '../types/filings';
import {
  buildFinancialSummaryCsv,
  buildProcessedExportJson,
} from '../lib/processor';
import { slugifyCompanyName, triggerTextDownload } from '../lib/download';

interface DownloadSectionProps {
  story: ProcessedCompanyStory;
  mode: DataTreatmentMode;
  onDownloadOriginal: () => void;
  onExportPdf: () => void;
  isExportingPdf?: boolean;
  onNotify?: (title: string, description?: string) => void;
}

export function DownloadSection({
  story,
  mode,
  onDownloadOriginal,
  onExportPdf,
  isExportingPdf = false,
  onNotify,
}: DownloadSectionProps) {
  const slug = slugifyCompanyName(story.company.legalName);

  const handleDownloadProcessed = () => {
    const filename = `${slug}-processed-story.json`;
    const content = buildProcessedExportJson(story, mode);
    triggerTextDownload(content, filename, 'application/json');
    onNotify?.('Normalized JSON exported', filename);
  };

  const handleDownloadSummaryCsv = () => {
    const filename = `${slug}-financial-summary.csv`;
    const content = buildFinancialSummaryCsv(story, mode);
    triggerTextDownload(content, filename, 'text/csv;charset=utf-8');
    onNotify?.('Financial summary CSV exported', filename);
  };

  return (
    <section
      id="export"
      className="scroll-mt-28 py-10 sm:py-12 md:scroll-mt-16"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-md">
          <p className="text-[12px] font-semibold text-[#7C3AED]">
            Download &amp; verify
          </p>
          <h2 className="mt-0.5 font-display text-[20px] font-bold tracking-[-0.02em] text-[#172554]">
            Export records
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[#475569]">
            Download the formatted PDF report, exact original JSON, or normalized JSON and CSV summaries.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap lg:flex-nowrap sm:items-center">
          <button
            type="button"
            onClick={onDownloadOriginal}
            title="Download exact unmodified source JSON bytes"
            className="fs-brand-gradient inline-flex h-11 sm:h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 text-[12.5px] font-semibold text-white shadow-[0_4px_14px_rgba(37,99,235,0.28)] transition-[transform,box-shadow] duration-150 hover:shadow-[0_6px_18px_rgba(124,58,237,0.34)] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Original JSON</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadProcessed}
            title="Download cleaned story, flags, and audit log as JSON"
            className="inline-flex h-11 sm:h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#C4B5FD] bg-white px-4 text-[12.5px] font-semibold text-[#5B21B6] shadow-[0_2px_6px_rgba(124,58,237,0.08)] transition-[transform,background-color,box-shadow] duration-150 hover:bg-[#F5F3FF] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-[#7C3AED]" aria-hidden="true" />
            <span>Normalized JSON</span>
          </button>

          <button
            type="button"
            onClick={onExportPdf}
            disabled={isExportingPdf}
            title="Export formatted PDF report using the active currency unit and treatment mode"
            className="inline-flex h-11 sm:h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#FDBA74] bg-white px-4 text-[12.5px] font-semibold text-[#C2410C] shadow-[0_2px_6px_rgba(234,88,12,0.1)] transition-[transform,background-color,box-shadow] duration-150 hover:bg-[#FFF7ED] hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:cursor-wait cursor-pointer"
          >
            {isExportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#EA580C]" aria-hidden="true" />
            ) : (
              <FileDown className="h-3.5 w-3.5 shrink-0 text-[#EA580C]" aria-hidden="true" />
            )}
            <span>{isExportingPdf ? 'Generating PDF...' : 'PDF Report'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSummaryCsv}
            title="Export annual financials and flags for Excel or Sheets"
            className="inline-flex h-11 sm:h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#99F6E4] bg-white px-4 text-[12.5px] font-semibold text-[#0F766E] shadow-[0_2px_6px_rgba(13,148,136,0.08)] transition-[transform,background-color,box-shadow] duration-150 hover:bg-[#F0FDFA] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" aria-hidden="true" />
            <span>Financial CSV</span>
          </button>
        </div>
      </div>
    </section>
  );
}
