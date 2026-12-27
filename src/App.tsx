import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  DataTreatmentMode,
  DisplayUnit,
  ParseResult,
} from './types/filings';
import { computeMetricsForMode, processFilingsJson } from './lib/processor';
import { slugifyCompanyName, triggerTextDownload } from './lib/download';
import { TopNav } from './components/TopNav';
import { HeroSection } from './components/HeroSection';
import { FinancialSnapshot } from './components/FinancialSnapshot';
import { FinancialCharts } from './components/FinancialCharts';
import { CompanyTimeline } from './components/CompanyTimeline';
import { FindingsSection } from './components/FindingsSection';
import { DataQualitySection } from './components/DataQualitySection';
import { FilingsRegister } from './components/FilingsRegister';
import { DownloadSection } from './components/DownloadSection';
import {
  DashboardSkeleton,
  EmptyState,
  InvalidJsonState,
} from './components/StateViews';
import { DataLoaderModal } from './components/DataLoaderModal';
import { Toast, type ToastMessage } from './components/Toast';

const DEFAULT_JSON_URL = '/assets/aistudio/filings_ba2e47f2.json';
const DEFAULT_SOURCE_LABEL = 'filings_ba2e47f2.json';
const SECTION_IDS = [
  'overview',
  'financials',
  'findings',
  'timeline',
  'data-quality',
  'filings',
];

type AppState =
  | { status: 'loading' }
  | { status: 'empty' }
  | {
      status: 'error';
      sourceLabel: string;
      errorTitle: string;
      errorMessage: string;
      details?: string;
    }
  | {
      status: 'ready';
      sourceLabel: string;
      story: Extract<ParseResult, { ok: true }>['story'];
    };

export default function App() {
  const [appState, setAppState] = useState<AppState>({ status: 'loading' });
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>('crores');
  const [treatmentMode, setTreatmentMode] =
    useState<DataTreatmentMode>('hold_suspect');
  const [loaderOpen, setLoaderOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [activeSection, setActiveSection] = useState('overview');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [registerJump, setRegisterJump] = useState<{
    query: string;
    nonce: number;
  } | null>(null);
  const toastCounter = useRef(0);

  const handleJumpToFiling = useCallback((filingId: string) => {
    setRegisterJump((prev) => ({
      query: filingId,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
    requestAnimationFrame(() => {
      const el = document.getElementById('filings');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const showToast = useCallback((title: string, description?: string) => {
    toastCounter.current += 1;
    setToast({ id: toastCounter.current, title, description });
  }, []);

  const ingestRawJson = useCallback((raw: string, label: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setAppState({ status: 'empty' });
      return;
    }
    const result = processFilingsJson(raw);
    if (result.ok) {
      setTreatmentMode('hold_suspect');
      setActiveSection('overview');
      setRegisterJump(null);
      setAppState({ status: 'ready', sourceLabel: label, story: result.story });
    } else {
      setAppState({
        status: 'error',
        sourceLabel: label,
        errorTitle: result.errorTitle,
        errorMessage: result.errorMessage,
        details: result.details,
      });
    }
  }, []);

  const loadDefaultSample = useCallback(async () => {
    setAppState({ status: 'loading' });
    try {
      const response = await fetch(DEFAULT_JSON_URL);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} while loading sample JSON`);
      }
      const rawText = await response.text();
      ingestRawJson(rawText, DEFAULT_SOURCE_LABEL);
    } catch (err) {
      setAppState({
        status: 'error',
        sourceLabel: DEFAULT_SOURCE_LABEL,
        errorTitle: 'Could not load default filings file',
        errorMessage:
          'We were unable to fetch the bundled JSON dataset. You can upload a JSON file directly from your device.',
        details: err instanceof Error ? err.message : String(err),
      });
    }
  }, [ingestRawJson]);

  useEffect(() => {
    void loadDefaultSample();
  }, [loadDefaultSample]);

  // Subtle scroll-spy for TopNav active section indicator
  useEffect(() => {
    if (appState.status !== 'ready') return;
    if (typeof IntersectionObserver === 'undefined') return;

    const elements = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0 && visible[0].target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      {
        rootMargin: '-96px 0px -60% 0px',
        threshold: [0, 0.25],
      }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [appState.status]);

  const metrics = useMemo(() => {
    if (appState.status !== 'ready') return [];
    return computeMetricsForMode(appState.story.financialYears, treatmentMode);
  }, [appState, treatmentMode]);

  const handleDownloadOriginal = useCallback(() => {
    if (appState.status !== 'ready') return;
    const isDefault = appState.sourceLabel === DEFAULT_SOURCE_LABEL;
    const filename = isDefault
      ? DEFAULT_SOURCE_LABEL
      : `${slugifyCompanyName(appState.story.company.legalName)}-original-filings.json`;
    // Always download the exact unmodified raw JSON bytes
    triggerTextDownload(
      appState.story.rawJsonString,
      filename,
      'application/json'
    );
    showToast('Original JSON downloaded', filename);
  }, [appState, showToast]);

  const handleExportPdf = useCallback(async () => {
    if (appState.status !== 'ready' || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      // Lazy-load jsPDF bundle on demand so initial page load stays fast
      const { generateCompanyStoryPdf } = await import('./lib/pdfReport');
      const { filename, pageCount } = generateCompanyStoryPdf(
        appState.story,
        displayUnit,
        treatmentMode,
        appState.sourceLabel
      );
      showToast(
        'PDF report exported',
        `${filename} · ${pageCount} page${pageCount === 1 ? '' : 's'}`
      );
    } catch (err) {
      showToast(
        'Could not export PDF',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  }, [appState, displayUnit, isExportingPdf, showToast, treatmentMode]);

  const hasStory = appState.status === 'ready';
  const companyName = hasStory ? appState.story.company.legalName : null;
  const criticalCount = hasStory
    ? appState.story.dataQualityIssues.filter((d) => d.severity === 'critical').length
    : 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#F9FAFB] text-[#0F172A]">
      <TopNav
        hasStory={hasStory}
        companyName={companyName}
        activeSection={activeSection}
        criticalCount={criticalCount}
        onDownloadOriginal={handleDownloadOriginal}
        onExportPdf={handleExportPdf}
        onOpenLoader={() => setLoaderOpen(true)}
      />

      <main className="w-full flex-1">
        {appState.status === 'loading' && (
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
            <DashboardSkeleton />
          </div>
        )}

        {appState.status === 'empty' && (
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
            <EmptyState
              onFileSelected={ingestRawJson}
              onRestoreSample={loadDefaultSample}
              onOpenLoader={() => setLoaderOpen(true)}
            />
          </div>
        )}

        {appState.status === 'error' && (
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
            <InvalidJsonState
              title={appState.errorTitle}
              message={appState.errorMessage}
              details={appState.details}
              sourceLabel={appState.sourceLabel}
              onFileSelected={ingestRawJson}
              onRestoreSample={loadDefaultSample}
              onOpenLoader={() => setLoaderOpen(true)}
            />
          </div>
        )}

        {appState.status === 'ready' && (
          <>
            {/* Hero band: blue-to-purple gradient with cyan & pink ambient highlights */}
            <HeroSection
              story={appState.story}
              sourceLabel={appState.sourceLabel}
              onOpenLoader={() => setLoaderOpen(true)}
              onDownloadOriginal={handleDownloadOriginal}
              onExportPdf={handleExportPdf}
              isExportingPdf={isExportingPdf}
            />

            {/* Financial overview band: soft light blue */}
            <div className="border-b border-[#DBEAFE]/80 bg-gradient-to-b from-[#EFF6FF] via-[#F4F8FF] to-[#EFF6FF]/65">
              <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
                <FinancialSnapshot
                  metrics={metrics}
                  displayUnit={displayUnit}
                  mode={treatmentMode}
                />
              </div>
            </div>

            {/* Financial charts band: crisp white */}
            <div className="border-b border-[#E2E8F0] bg-white">
              <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
                <FinancialCharts
                  key={`charts-${appState.sourceLabel}-${appState.story.rawFilingCount}-${appState.story.processedAtIso}`}
                  metrics={metrics}
                  displayUnit={displayUnit}
                  onDisplayUnitChange={setDisplayUnit}
                  mode={treatmentMode}
                  onModeChange={setTreatmentMode}
                  hasSuspectUnit={appState.story.suspectUnitCount > 0}
                  missingYears={appState.story.missingFinancialYears}
                />
              </div>
            </div>

            {/* Important findings band: light warm tint */}
            <div className="border-b border-[#FED7AA]/60 bg-gradient-to-b from-[#FFFBF5] via-[#FFF7ED]/75 to-[#FFFDF9]">
              <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
                <FindingsSection
                  key={`find-${appState.sourceLabel}-${appState.story.rawFilingCount}-${appState.story.processedAtIso}`}
                  findings={appState.story.findings}
                  onInspectFiling={handleJumpToFiling}
                />
              </div>
            </div>

            {/* Timeline band: very light purple */}
            <div className="border-b border-[#DDD6FE]/70 bg-gradient-to-b from-[#F5F3FF]/85 via-[#FAF5FF]/70 to-[#F5F3FF]/75">
              <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
                <CompanyTimeline
                  key={`tl-${appState.sourceLabel}-${appState.story.rawFilingCount}-${appState.story.processedAtIso}`}
                  timelineByYear={appState.story.timelineByYear}
                  categories={appState.story.allCategories}
                  filings={appState.story.filings}
                />
              </div>
            </div>

            {/* Data quality band: light cyan / teal */}
            <div className="border-b border-[#A5F3FC]/75 bg-gradient-to-b from-[#ECFEFF]/80 via-[#F0FDFA]/70 to-[#ECFEFF]/60">
              <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
                <DataQualitySection
                  key={`dq-${appState.sourceLabel}-${appState.story.rawFilingCount}-${appState.story.processedAtIso}`}
                  issues={appState.story.dataQualityIssues}
                  assumptions={appState.story.assumptions}
                  totalExamined={appState.story.rawFilingCount}
                  duplicateCount={appState.story.duplicateCount}
                  filings={appState.story.filings}
                />
              </div>
            </div>

            {/* Filing register band: crisp white */}
            <div className="border-b border-[#E2E8F0] bg-white">
              <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
                <FilingsRegister
                  key={`reg-${appState.sourceLabel}-${appState.story.rawFilingCount}-${appState.story.processedAtIso}`}
                  filings={appState.story.filings}
                  availableYears={appState.story.availableFinancialYears}
                  categories={appState.story.allCategories}
                  externalSearch={registerJump}
                />
              </div>
            </div>

            {/* Export strip: soft blue-purple-cyan wash */}
            <div className="bg-gradient-to-r from-[#EFF6FF] via-[#F5F3FF] to-[#ECFEFF]">
              <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
                <DownloadSection
                  story={appState.story}
                  mode={treatmentMode}
                  onDownloadOriginal={handleDownloadOriginal}
                  onExportPdf={handleExportPdf}
                  isExportingPdf={isExportingPdf}
                  onNotify={showToast}
                />
              </div>
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-[#1E3A8A] bg-[#172554] text-blue-100/80">
        <div className="mx-auto flex max-w-6xl flex-col gap-1.5 px-4 py-6 text-[12px] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-r from-[#06B6D4] to-[#EC4899]" aria-hidden="true" />
            <p className="font-display font-semibold text-white">FileSure — Company Story</p>
          </div>
          <p className="text-blue-200/80">
            Processed locally in your browser from supplied JSON · Original records are never altered.
          </p>
        </div>
      </footer>

      <DataLoaderModal
        open={loaderOpen}
        onClose={() => setLoaderOpen(false)}
        onLoadJson={ingestRawJson}
        onLoadSample={loadDefaultSample}
        onClearToEmpty={() => setAppState({ status: 'empty' })}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
