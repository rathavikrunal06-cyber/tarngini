import { useEffect, useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import {
  buildLargeSampleJson,
  INCOMPLETE_SAMPLE_JSON,
  INVALID_SAMPLE_JSON,
} from '../lib/datasets';

interface DataLoaderModalProps {
  open: boolean;
  onClose: () => void;
  onLoadJson: (raw: string, label: string) => void;
  onLoadSample: () => void;
  onClearToEmpty: () => void;
}

export function DataLoaderModal({
  open,
  onClose,
  onLoadJson,
  onLoadSample,
  onClearToEmpty,
}: DataLoaderModalProps) {
  const [pasted, setPasted] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setPasteError(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoadJson(reader.result, file.name);
        onClose();
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loader-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xl animate-fs-toast"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="loader-modal-title"
              className="font-display text-lg font-bold text-[#111827]"
            >
              Load company filings JSON
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Processed locally in your browser. Files never leave your device.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#111827] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Upload dropzone */}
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
          className={`mt-5 rounded-xl border border-dashed p-5 text-center transition-colors duration-150 ${
            dragging
              ? 'border-[#2563EB] bg-[#EFF6FF]'
              : 'border-[#CBD5E1] bg-[#F8FAFC]'
          }`}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) readFile(file);
              e.target.value = '';
            }}
          />
          <Upload className="mx-auto h-5 w-5 text-[#64748B]" aria-hidden="true" />
          <p className="mt-2 text-xs font-medium text-[#111827]">
            Drop a <span className="font-mono">.json</span> file here or{' '}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="text-[#2563EB] underline underline-offset-2 cursor-pointer"
            >
              browse from device
            </button>
          </p>
        </div>

        {/* Paste raw JSON */}
        <div className="mt-5">
          <label
            htmlFor="paste-json-input"
            className="block text-xs font-semibold text-[#374151]"
          >
            Or paste raw JSON
          </label>
          <textarea
            id="paste-json-input"
            rows={5}
            value={pasted}
            onChange={(e) => {
              setPasted(e.target.value);
              if (pasteError) setPasteError(null);
            }}
            placeholder='{"company": "Example Private Limited", "filings": [...]}'
            className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3 font-mono text-xs text-[#111827] placeholder:text-[#94A3B8] transition-colors focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
          {pasteError && (
            <p className="mt-1.5 text-xs font-medium text-[#DC2626]" role="alert">
              {pasteError}
            </p>
          )}
          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              onClick={() => {
                if (!pasted.trim()) {
                  setPasteError(
                    'Please paste JSON text first, or use the clear button below for the empty state.'
                  );
                  return;
                }
                onLoadJson(pasted, 'Pasted JSON');
                onClose();
              }}
              className="min-h-[40px] rounded-lg bg-[#111827] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1F2937] cursor-pointer"
            >
              Parse pasted JSON
            </button>
          </div>
        </div>

        {/* Quick test states */}
        <div className="mt-6 border-t border-[#E5E7EB] pt-5">
          <p className="text-xs font-semibold text-[#64748B]">
            Preview edge cases &amp; sample datasets
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                onLoadSample();
                onClose();
              }}
              className="min-h-[56px] rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <span className="block font-semibold text-[#111827]">
                Tarangini Packaging
              </span>
              <span className="mt-0.5 block text-[#64748B]">
                Default sample with hidden anomalies
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onLoadJson(buildLargeSampleJson(120), 'large-sample-120.json');
                onClose();
              }}
              className="min-h-[56px] rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <span className="block font-semibold text-[#111827]">
                Large dataset (120 rows)
              </span>
              <span className="mt-0.5 block text-[#64748B]">
                Test search, sorting &amp; pagination
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onLoadJson(INCOMPLETE_SAMPLE_JSON, 'incomplete-sample.json');
                onClose();
              }}
              className="min-h-[56px] rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <span className="block font-semibold text-[#111827]">
                Missing financials
              </span>
              <span className="mt-0.5 block text-[#64748B]">
                No Accounts filings supplied
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onLoadJson(INVALID_SAMPLE_JSON, 'broken-sample.json');
                onClose();
              }}
              className="min-h-[56px] rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2]/40 cursor-pointer"
            >
              <span className="block font-semibold text-[#DC2626]">
                Invalid JSON
              </span>
              <span className="mt-0.5 block text-[#64748B]">
                Test syntax error recovery
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onClearToEmpty();
              onClose();
            }}
            className="mt-3.5 inline-flex min-h-[36px] items-center text-xs font-medium text-[#64748B] underline underline-offset-2 transition-colors hover:text-[#111827] cursor-pointer"
          >
            Clear current data to preview empty state
          </button>
        </div>
      </div>
    </div>
  );
}
