import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  DataTreatmentMode,
  DisplayUnit,
  FilingCategory,
  FinancialYearMetrics,
  FindingItem,
  ProcessedCompanyStory,
  Severity,
} from '../types/filings';
import {
  formatCurrencyInr,
  formatDateReadable,
  formatPercent,
} from './parser';
import { computeMetricsForMode } from './processor';
import { slugifyCompanyName } from './download';

type Rgb = [number, number, number];

const PALETTE = {
  navy: [23, 37, 84] as Rgb,
  navyDeep: [15, 23, 42] as Rgb,
  blue: [37, 99, 235] as Rgb,
  blueSoft: [239, 246, 255] as Rgb,
  blueBorder: [191, 219, 254] as Rgb,
  purple: [124, 58, 237] as Rgb,
  purpleSoft: [245, 243, 255] as Rgb,
  purpleBorder: [221, 214, 254] as Rgb,
  teal: [13, 148, 136] as Rgb,
  tealSoft: [240, 253, 250] as Rgb,
  cyan: [6, 182, 212] as Rgb,
  cyanSoft: [236, 254, 255] as Rgb,
  green: [22, 163, 74] as Rgb,
  greenDark: [21, 128, 61] as Rgb,
  greenSoft: [240, 253, 244] as Rgb,
  greenBorder: [187, 247, 208] as Rgb,
  orange: [234, 88, 12] as Rgb,
  orangeSoft: [255, 247, 237] as Rgb,
  orangeBorder: [254, 215, 170] as Rgb,
  amber: [217, 119, 6] as Rgb,
  amberSoft: [254, 243, 199] as Rgb,
  yellow: [202, 138, 4] as Rgb,
  yellowSoft: [254, 252, 232] as Rgb,
  yellowBorder: [253, 230, 138] as Rgb,
  red: [220, 38, 38] as Rgb,
  redSoft: [254, 242, 242] as Rgb,
  redBorder: [254, 202, 202] as Rgb,
  slate900: [15, 23, 42] as Rgb,
  slate700: [51, 65, 85] as Rgb,
  slate500: [100, 116, 139] as Rgb,
  slate300: [203, 213, 225] as Rgb,
  slate200: [226, 232, 240] as Rgb,
  slate100: [241, 245, 249] as Rgb,
  slate50: [248, 250, 252] as Rgb,
  white: [255, 255, 255] as Rgb,
};

const CATEGORY_RGB: Record<FilingCategory, Rgb> = {
  Incorporation: PALETTE.blue,
  Leadership: PALETTE.purple,
  Financials: PALETTE.green,
  'Annual Return': [8, 145, 178],
  'Capital & Shares': PALETTE.teal,
  'Debt & Charges': PALETTE.orange,
  Other: PALETTE.slate500,
};

/**
 * Standard PDF Helvetica uses WinAnsiEncoding which does not contain ₹, −, –, —, ×, →, or smart quotes.
 * Normalize text so every exported PDF string renders crisply with zero garbled glyphs.
 */
export function sanitizePdfText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/\u2212/g, '-')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00F7/g, '/')
    .replace(/\u2192/g, '->')
    .replace(/\u2026/g, '...')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00B7/g, '|')
    .replace(/[\u2022\u25CF]/g, '-')
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function formatPdfCurrency(inr: number | null, unit: DisplayUnit): string {
  if (inr === null || !Number.isFinite(inr)) return 'N/A';
  return sanitizePdfText(formatCurrencyInr(inr, unit));
}

export function getTreatmentModeLabel(mode: DataTreatmentMode): string {
  if (mode === 'hold_suspect') return 'Suspect unit held out (default)';
  if (mode === 'adjusted_crores') return 'Suspect unit viewed as crores (hypothetical)';
  return 'Strictly as recorded in JSON';
}

export interface PdfKpiCard {
  label: string;
  period: string;
  value: string;
  delta: string;
  accent: Rgb;
  bg: Rgb;
  border: Rgb;
  sparkValues: number[];
  sparkIncludeZero?: boolean;
}

export interface PdfFindingModel {
  title: string;
  tone: Severity | 'positive';
  badge: string;
  whatHappened: string;
  whyItMatters: string;
  evidence: string;
  howHandled: string;
  affectedYears: string;
  affectedFilingIds: string;
}

export interface PdfTimelineRow {
  fyGroup: string;
  date: string;
  category: FilingCategory;
  accent: Rgb;
  formAndId: string;
  title: string;
  notes: string;
  isGap: boolean;
}

export interface PdfReportModel {
  filename: string;
  companyName: string;
  sourceLabel: string;
  generatedDate: string;
  displayUnit: DisplayUnit;
  treatmentMode: DataTreatmentMode;
  treatmentModeLabel: string;
  executiveSummary: string[];
  dataWarnings: string[];
  facts: Array<{ label: string; value: string }>;
  kpis: PdfKpiCard[];
  metrics: FinancialYearMetrics[];
  financialTableRows: string[][];
  takeawayNote: string;
  findings: PdfFindingModel[];
  dqSummary: {
    totalExamined: number;
    validRecords: number;
    missingInfo: number;
    duplicates: number;
    inconsistent: number;
  };
  dqRows: string[][];
  timelineRows: PdfTimelineRow[];
  assumptions: string[];
}

function getFindingTone(item: FindingItem): Severity | 'positive' {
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

function shortFyLabel(fy: string): string {
  const m = fy.match(/^(\d{4})-(\d{2})$/);
  if (!m) return sanitizePdfText(fy);
  return `'${m[1].slice(-2)}-${m[2]}`;
}

export function buildPdfReportModel(
  story: ProcessedCompanyStory,
  displayUnit: DisplayUnit,
  mode: DataTreatmentMode,
  sourceLabel = 'filings.json'
): PdfReportModel {
  const metrics = computeMetricsForMode(story.financialYears, mode);
  const valid = metrics.filter((m) => !m.isMissing && !m.isExcludedInMode);
  const latest = valid.length > 0 ? valid[valid.length - 1] : null;
  const prev = valid.length > 1 ? valid[valid.length - 2] : null;
  const companyName = sanitizePdfText(story.company.legalName ?? 'Company Story');
  const slug = slugifyCompanyName(story.company.legalName);

  const activeDirectors = story.company.directors
    .filter((d) => d.status === 'Active (per filings)')
    .map((d) => sanitizePdfText(d.name));
  const criticalCount = story.dataQualityIssues.filter(
    (d) => d.severity === 'critical'
  ).length;
  const validFyCount = story.financialYears.filter((f) => !f.isMissing).length;

  const facts: Array<{ label: string; value: string }> = [
    { label: 'CIN / LLPIN', value: sanitizePdfText(story.company.cinOrLlpin ?? 'Not available') },
    {
      label: 'Incorporated',
      value: sanitizePdfText(
        story.company.incorporationDate
          ? formatDateReadable(story.company.incorporationDate)
          : 'Not available'
      ),
    },
    { label: 'Category', value: sanitizePdfText(story.company.companyType ?? 'Not available') },
    { label: 'Status', value: sanitizePdfText(story.company.currentStatus ?? 'Not available') },
    { label: 'Location', value: sanitizePdfText(story.company.registeredState ?? 'Not available') },
    {
      label: 'Last Filing',
      value: sanitizePdfText(
        story.company.lastFilingDate
          ? `${formatDateReadable(story.company.lastFilingDate)}${story.company.lastFilingId ? ` (${story.company.lastFilingId})` : ''}`
          : 'Not available'
      ),
    },
    { label: 'Unique / Raw Filings', value: `${story.uniqueFilingCount} / ${story.rawFilingCount}` },
    {
      label: 'Financial Years',
      value:
        story.missingFinancialYears.length > 0
          ? `${validFyCount} (${story.missingFinancialYears.length} gap)`
          : String(validFyCount),
    },
    { label: 'Critical Flags', value: String(criticalCount) },
    {
      label: 'Equity Raised',
      value:
        story.company.totalEquityRaisedInr !== null
          ? formatPdfCurrency(story.company.totalEquityRaisedInr, 'lakhs')
          : 'Not available',
    },
    {
      label: 'Shareholders',
      value:
        story.company.latestShareholders !== null
          ? `${story.company.latestShareholders} (${story.company.latestShareholdersFy ?? 'latest'})`
          : 'Not available',
    },
    {
      label: 'Active Directors',
      value: activeDirectors.length > 0 ? activeDirectors.join(', ') : 'Not available',
    },
  ];

  // Build KPI sparklines (valid non-excluded points only)
  const revSpark = valid.map((m) => m.revenueInr).filter((v): v is number => v !== null);
  const profitSpark = valid.map((m) => m.profitInr).filter((v): v is number => v !== null);
  const growthSpark = valid
    .map((m) => m.revenueGrowthPct)
    .filter((v): v is number => v !== null);
  const marginSpark = valid
    .map((m) => m.profitMarginPct)
    .filter((v): v is number => v !== null);

  const spanText =
    latest?.comparisonSpanYears && latest.comparisonSpanYears > 1
      ? ` (${latest.comparisonSpanYears}-yr span)`
      : '';

  const latestProfitNeg = latest?.profitInr !== null && (latest?.profitInr ?? 0) < 0;
  const latestGrowthSuspect = mode === 'as_recorded' && Boolean(prev?.hasSuspectUnit);

  const kpis: PdfKpiCard[] = [
    {
      label: 'Revenue',
      period: latest ? `FY ${latest.financialYear}` : 'No period',
      value: formatPdfCurrency(latest?.revenueInr ?? null, displayUnit),
      delta: prev
        ? `Prev ${formatPdfCurrency(prev.revenueInr, displayUnit)} (FY ${shortFyLabel(prev.financialYear)})`
        : 'Earliest valid year',
      accent: PALETTE.blue,
      bg: PALETTE.blueSoft,
      border: PALETTE.blueBorder,
      sparkValues: revSpark,
    },
    {
      label: 'Net Profit',
      period: latest ? `FY ${latest.financialYear}` : 'No period',
      value: formatPdfCurrency(latest?.profitInr ?? null, displayUnit),
      delta:
        latest?.profitGrowthPct !== null && latest?.profitGrowthPct !== undefined && latest.comparisonYear
          ? `${sanitizePdfText(formatPercent(latest.profitGrowthPct, { showPlus: true }))} vs ${shortFyLabel(latest.comparisonYear)}${spanText}`
          : prev
            ? `Prev ${formatPdfCurrency(prev.profitInr, displayUnit)}`
            : 'Earliest valid year',
      accent: latestProfitNeg ? PALETTE.red : PALETTE.green,
      bg: latestProfitNeg ? PALETTE.redSoft : PALETTE.greenSoft,
      border: latestProfitNeg ? PALETTE.redBorder : PALETTE.greenBorder,
      sparkValues: profitSpark,
      sparkIncludeZero: true,
    },
    {
      label: 'Growth',
      period: latest?.comparisonSpanYears && latest.comparisonSpanYears > 1
        ? `${latest.comparisonSpanYears}-yr span`
        : 'YoY change',
      value: sanitizePdfText(formatPercent(latest?.revenueGrowthPct ?? null, { showPlus: true })),
      delta: latest?.comparisonYear
        ? `vs FY ${shortFyLabel(latest.comparisonYear)}${latestGrowthSuspect ? ' (raw unit!)' : ''}`
        : 'Need prior period',
      accent: latestGrowthSuspect ? PALETTE.orange : PALETTE.purple,
      bg: latestGrowthSuspect ? PALETTE.orangeSoft : PALETTE.purpleSoft,
      border: latestGrowthSuspect ? PALETTE.orangeBorder : PALETTE.purpleBorder,
      sparkValues: growthSpark,
      sparkIncludeZero: true,
    },
    {
      label: 'Profit Margin',
      period: latest ? `FY ${latest.financialYear}` : 'No period',
      value: sanitizePdfText(formatPercent(latest?.profitMarginPct ?? null)),
      delta:
        latest?.marginChangePp !== null && latest?.marginChangePp !== undefined && latest.comparisonYear
          ? `${latest.marginChangePp >= 0 ? '+' : ''}${latest.marginChangePp.toFixed(1)} pp vs ${shortFyLabel(latest.comparisonYear)}`
          : 'Profit / Revenue',
      accent: PALETTE.orange,
      bg: PALETTE.orangeSoft,
      border: PALETTE.orangeBorder,
      sparkValues: marginSpark,
      sparkIncludeZero: true,
    },
  ];

  // Financial table rows
  const financialTableRows = metrics.map((m) => {
    const flags: string[] = [];
    if (m.isMissing) flags.push('Missing');
    if (m.isRevised) flags.push('Revised');
    if (m.hasDuplicate) flags.push('Dup. merged');
    if (m.hasSuspectUnit) flags.push(m.isExcludedInMode ? 'Excluded (suspect)' : m.isHypotheticalAdjustment ? 'Est. crores*' : 'Suspect unit');

    return [
      `FY ${sanitizePdfText(m.financialYear)}`,
      sanitizePdfText(m.filingId || '-'),
      m.filedIso ? sanitizePdfText(formatDateReadable(m.filedIso)) : '-',
      m.isMissing ? 'Missing' : formatPdfCurrency(m.revenueInr, displayUnit),
      m.isMissing ? 'Missing' : formatPdfCurrency(m.profitInr, displayUnit),
      m.isMissing ? 'Missing' : formatPdfCurrency(m.expensesInr, displayUnit),
      m.profitMarginPct !== null ? sanitizePdfText(formatPercent(m.profitMarginPct)) : '-',
      m.revenueGrowthPct !== null ? sanitizePdfText(formatPercent(m.revenueGrowthPct, { showPlus: true })) : '-',
      flags.length > 0 ? flags.join(', ') : 'OK',
    ];
  });

  // Dynamic chart takeaway note
  const peakRow = valid.reduce<FinancialYearMetrics | null>((best, curr) => {
    if (curr.revenueInr === null) return best;
    if (!best || best.revenueInr === null || curr.revenueInr > best.revenueInr) return curr;
    return best;
  }, null);
  const lossCount = valid.filter((m) => m.profitInr !== null && m.profitInr < 0).length;
  const takeawayParts: string[] = [];
  if (peakRow && peakRow.revenueInr !== null) {
    takeawayParts.push(
      `Peak reported revenue in this view is ${formatPdfCurrency(peakRow.revenueInr, displayUnit)} (FY ${peakRow.financialYear}).`
    );
  }
  if (valid.length > 0) {
    takeawayParts.push(`Net losses occurred in ${lossCount} of ${valid.length} plotted period${valid.length === 1 ? '' : 's'}.`);
  }
  if (story.missingFinancialYears.length > 0) {
    takeawayParts.push(
      `Missing period${story.missingFinancialYears.length === 1 ? '' : 's'} (${story.missingFinancialYears.map((y) => `FY ${y}`).join(', ')}) shaded red and left blank rather than zero-filled.`
    );
  }
  if (story.suspectUnitCount > 0 && mode === 'hold_suspect') {
    takeawayParts.push(
      'Suspect-unit filing(s) are held out of charts and shaded amber to prevent trend distortion.'
    );
  } else if (story.suspectUnitCount > 0 && mode === 'adjusted_crores') {
    takeawayParts.push(
      'Hypothetical mode active: suspect lakhs entry is displayed in crores (*) for comparison only.'
    );
  }

  // Findings
  const findings: PdfFindingModel[] = story.findings.map((f) => {
    const tone = getFindingTone(f);
    const badge =
      tone === 'critical'
        ? 'CRITICAL'
        : tone === 'attention'
          ? 'ATTENTION'
          : tone === 'positive'
            ? 'POSITIVE'
            : 'INFO';
    return {
      title: sanitizePdfText(f.title),
      tone,
      badge,
      whatHappened: sanitizePdfText(f.whatHappened),
      whyItMatters: sanitizePdfText(f.whyItMatters),
      evidence: sanitizePdfText(f.evidence),
      howHandled: sanitizePdfText(f.howHandled),
      affectedYears:
        f.affectedYears.length === 0
          ? 'General'
          : f.affectedYears.length <= 2
            ? sanitizePdfText(f.affectedYears.join(', '))
            : sanitizePdfText(`${f.affectedYears[0]} to ${f.affectedYears[f.affectedYears.length - 1]}`),
      affectedFilingIds: f.affectedFilingIds.length > 0 ? sanitizePdfText(f.affectedFilingIds.join(', ')) : '-',
    };
  });

  // Data quality summary (matching DataQualitySection logic exactly)
  const validRecords = story.filings.filter(
    (f) => f.issues.length === 0 && !f.isDuplicate && !f.isSuperseded && !f.hasSuspectUnit
  ).length;
  const missingInfo = story.dataQualityIssues.filter(
    (i) => i.category === 'Missing Period' || i.category === 'Missing Metadata'
  ).length;
  const inconsistent = story.filings.filter(
    (f) => f.hasSuspectUnit || f.statusLabel === 'Date conflict' || f.issues.length > 0
  ).length;

  const dqRows = story.dataQualityIssues.map((i) => [
    i.severity === 'informational' ? 'INFO' : i.severity.toUpperCase(),
    sanitizePdfText(i.category),
    sanitizePdfText(i.issue),
    sanitizePdfText(i.affectedRecord),
    sanitizePdfText(i.financialYear || '-'),
    sanitizePdfText(i.treatment),
  ]);

  // Corporate timeline rows
  const timelineRows: PdfTimelineRow[] = [];
  for (const group of story.timelineByYear) {
    for (const ev of group.events) {
      const formLabel = ev.form && ev.form !== ev.category ? `${ev.form} | ${ev.filingId}` : ev.filingId;
      const notes = [...ev.flagNotes, ...ev.metaNotes].filter(Boolean).join(' ; ');
      timelineRows.push({
        fyGroup: sanitizePdfText(group.year),
        date: sanitizePdfText(ev.dateLabel),
        category: ev.category,
        accent: ev.isGapPlaceholder ? PALETTE.red : CATEGORY_RGB[ev.category] ?? PALETTE.slate500,
        formAndId: sanitizePdfText(formLabel || '-'),
        title: sanitizePdfText(ev.title),
        notes: sanitizePdfText(notes || ev.explanation),
        isGap: Boolean(ev.isGapPlaceholder),
      });
    }
  }

  return {
    filename: `${slug}-company-story-report.pdf`,
    companyName,
    sourceLabel: sanitizePdfText(sourceLabel),
    generatedDate: sanitizePdfText(
      new Date().toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    ),
    displayUnit,
    treatmentMode: mode,
    treatmentModeLabel: getTreatmentModeLabel(mode),
    executiveSummary: story.executiveSummary.map(sanitizePdfText),
    dataWarnings: story.dataWarnings.map(sanitizePdfText),
    facts,
    kpis,
    metrics,
    financialTableRows,
    takeawayNote: sanitizePdfText(takeawayParts.join(' ')),
    findings,
    dqSummary: {
      totalExamined: story.rawFilingCount,
      validRecords,
      missingInfo,
      duplicates: story.duplicateCount,
      inconsistent,
    },
    dqRows,
    timelineRows,
    assumptions: story.assumptions.map(sanitizePdfText),
  };
}

// ---------------------------------------------------------------------------
// Native vector drawing helpers (zero html2canvas, razor sharp in every viewer)
// ---------------------------------------------------------------------------

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 14;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const TOP_CONTENT_Y = 20;
const BOTTOM_LIMIT_Y = PAGE_H - 17;

function ensureSpace(doc: jsPDF, currentY: number, neededHeight: number): number {
  if (currentY + neededHeight > BOTTOM_LIMIT_Y) {
    doc.addPage();
    return TOP_CONTENT_Y;
  }
  return currentY;
}

function drawSectionHeading(
  doc: jsPDF,
  y: number,
  kicker: string,
  title: string,
  accent: Rgb
): number {
  const nextY = ensureSpace(doc, y, 16);
  doc.setFillColor(...accent);
  doc.roundedRect(MARGIN_X, nextY, 2.2, 8.5, 0.8, 0.8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...accent);
  doc.text(kicker.toUpperCase(), MARGIN_X + 5, nextY + 2.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...PALETTE.navy);
  doc.text(title, MARGIN_X + 5, nextY + 7.8);

  doc.setDrawColor(...PALETTE.slate200);
  doc.setLineWidth(0.25);
  doc.line(MARGIN_X, nextY + 10.5, PAGE_W - MARGIN_X, nextY + 10.5);

  return nextY + 14.5;
}

function drawMiniSparkline(
  doc: jsPDF,
  values: number[],
  x: number,
  y: number,
  w: number,
  h: number,
  stroke: Rgb,
  includeZero = false
): void {
  if (values.length < 2) return;
  const minVal = includeZero ? Math.min(0, ...values) : Math.min(...values);
  const maxVal = includeZero ? Math.max(0, ...values) : Math.max(...values);
  const span = maxVal - minVal || 1;

  if (includeZero && minVal < 0 && maxVal > 0) {
    const zy = y + h - ((0 - minVal) / span) * h;
    doc.setDrawColor(...PALETTE.slate300);
    doc.setLineWidth(0.18);
    doc.line(x, zy, x + w, zy);
  }

  doc.setDrawColor(...stroke);
  doc.setLineWidth(0.55);
  for (let i = 1; i < values.length; i += 1) {
    const x1 = x + ((i - 1) / (values.length - 1)) * w;
    const y1 = y + h - ((values[i - 1] - minVal) / span) * h;
    const x2 = x + (i / (values.length - 1)) * w;
    const y2 = y + h - ((values[i] - minVal) / span) * h;
    doc.line(x1, y1, x2, y2);
  }

  const lastX = x + w;
  const lastY = y + h - ((values[values.length - 1] - minVal) / span) * h;
  doc.setFillColor(...stroke);
  doc.circle(lastX, lastY, 0.9, 'F');
}

function drawBarChartCard(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  subtitle: string,
  unitLabel: string,
  metrics: FinancialYearMetrics[],
  displayUnit: DisplayUnit,
  kind: 'revenue' | 'profit'
): void {
  // Card shell
  doc.setFillColor(...PALETTE.white);
  doc.setDrawColor(...PALETTE.slate200);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, h, 2.5, 2.5, 'FD');

  // Header
  doc.setFillColor(...(kind === 'revenue' ? PALETTE.blue : PALETTE.green));
  doc.circle(x + 5, y + 6, 1.3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PALETTE.navy);
  doc.text(title, x + 8, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...PALETTE.slate500);
  doc.text(subtitle, x + 8, y + 11);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...(kind === 'revenue' ? PALETTE.blue : PALETTE.greenDark));
  doc.text(unitLabel, x + w - 5, y + 7, { align: 'right' });

  // Plot area
  const plotX = x + 15;
  const plotY = y + 16;
  const plotW = w - 20;
  const plotH = h - 29;

  if (metrics.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...PALETTE.slate500);
    doc.text('No financial data available to plot.', x + w / 2, plotY + plotH / 2, {
      align: 'center',
    });
    return;
  }

  const divisor = displayUnit === 'crores' ? 10_000_000 : 100_000;
  const rawVals = metrics.map((m) => {
    if (m.isMissing || m.isExcludedInMode) return null;
    const v = kind === 'revenue' ? m.revenueInr : m.profitInr;
    return v !== null ? v / divisor : null;
  });
  const numericVals = rawVals.filter((v): v is number => v !== null);
  if (numericVals.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...PALETTE.slate500);
    doc.text('No plottable values in the selected mode.', x + w / 2, plotY + plotH / 2, {
      align: 'center',
    });
    return;
  }

  const minRaw = kind === 'profit' ? Math.min(0, ...numericVals) : 0;
  const maxRaw = Math.max(0, ...numericVals);
  const padTop = (maxRaw - minRaw || 1) * 0.16;
  const padBot = kind === 'profit' && minRaw < 0 ? (maxRaw - minRaw || 1) * 0.14 : 0;
  const domainMin = minRaw - padBot;
  const domainMax = maxRaw + padTop;
  const span = domainMax - domainMin || 1;
  const toY = (v: number) => plotY + plotH - ((v - domainMin) / span) * plotH;
  const zeroY = toY(0);

  // Horizontal grid lines (4 ticks)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...PALETTE.slate500);
  const steps = 4;
  for (let i = 0; i <= steps; i += 1) {
    const val = domainMin + (span * i) / steps;
    const gy = toY(val);
    doc.setDrawColor(...PALETTE.slate100);
    doc.setLineWidth(0.2);
    doc.line(plotX, gy, plotX + plotW, gy);
    const lbl = Math.abs(val) >= 10 ? val.toFixed(0) : val.toFixed(1);
    doc.text(lbl, plotX - 2, gy + 1.1, { align: 'right' });
  }

  // Zero baseline
  doc.setDrawColor(...PALETTE.slate300);
  doc.setLineWidth(0.35);
  doc.line(plotX, zeroY, plotX + plotW, zeroY);

  // Slots per FY
  const slotW = plotW / metrics.length;
  const barW = Math.min(slotW * 0.56, 13);

  metrics.forEach((m, idx) => {
    const cx = plotX + slotW * idx + slotW / 2;
    const val = rawVals[idx];

    // Shaded bands for missing / excluded suspect years
    if (m.isMissing) {
      doc.setFillColor(...PALETTE.redSoft);
      doc.rect(plotX + slotW * idx + 0.5, plotY, slotW - 1, plotH, 'F');
    } else if (m.isExcludedInMode || m.hasSuspectUnit) {
      doc.setFillColor(...PALETTE.yellowSoft);
      doc.rect(plotX + slotW * idx + 0.5, plotY, slotW - 1, plotH, 'F');
    }

    if (val !== null) {
      const topY = val >= 0 ? toY(val) : zeroY;
      const barH = Math.max(Math.abs(toY(val) - zeroY), 0.7);
      const fillColor: Rgb =
        kind === 'revenue'
          ? m.hasSuspectUnit
            ? PALETTE.amber
            : PALETTE.blue
          : val < 0
            ? PALETTE.red
            : PALETTE.green;
      doc.setFillColor(...fillColor);
      doc.roundedRect(cx - barW / 2, topY, barW, barH, 0.8, 0.8, 'F');

      // Compact data label when <= 10 bars
      if (metrics.length <= 10) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.7);
        doc.setTextColor(...(kind === 'profit' && val < 0 ? PALETTE.red : PALETTE.slate700));
        const formatted = Math.abs(val) >= 100 ? val.toFixed(0) : Math.abs(val) >= 1 ? val.toFixed(2) : val.toFixed(2);
        const labelY = val >= 0 ? topY - 1.4 : topY + barH + 2.8;
        doc.text(formatted, cx, labelY, { align: 'center' });
      }
    }

    // X-axis FY label
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...PALETTE.slate500);
    doc.text(shortFyLabel(m.financialYear), cx, plotY + plotH + 4.3, { align: 'center' });
  });

  // Mini legend at bottom of card
  const legY = y + h - 4.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(...PALETTE.slate500);

  let lx = x + 6;
  const legendItems: Array<{ color: Rgb; text: string }> =
    kind === 'revenue'
      ? [
          { color: PALETTE.blue, text: 'Revenue' },
          { color: PALETTE.redSoft, text: 'Missing FY' },
          { color: PALETTE.yellowSoft, text: 'Suspect unit' },
        ]
      : [
          { color: PALETTE.green, text: 'Profit' },
          { color: PALETTE.red, text: 'Loss' },
          { color: PALETTE.redSoft, text: 'Missing FY' },
          { color: PALETTE.yellowSoft, text: 'Suspect unit' },
        ];

  for (const li of legendItems) {
    doc.setFillColor(...li.color);
    doc.setDrawColor(...PALETTE.slate300);
    doc.setLineWidth(0.15);
    doc.roundedRect(lx, legY - 2, 2.5, 2.2, 0.4, 0.4, 'FD');
    doc.text(li.text, lx + 3.5, legY - 0.1);
    lx += doc.getTextWidth(li.text) + 7.5;
  }
}

// ---------------------------------------------------------------------------
// Primary PDF export function
// ---------------------------------------------------------------------------

export function generateCompanyStoryPdf(
  story: ProcessedCompanyStory,
  displayUnit: DisplayUnit,
  mode: DataTreatmentMode,
  sourceLabel = 'filings.json'
): { filename: string; pageCount: number } {
  const model = buildPdfReportModel(story, displayUnit, mode, sourceLabel);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  // -------------------------------------------------------------------------
  // PAGE 1: Hero Banner + Executive Summary + Fact Grid + 4 KPI Cards
  // -------------------------------------------------------------------------
  // Smooth horizontal blue->indigo->purple gradient banner (zero seams)
  const gradSteps = 48;
  const sliceW = PAGE_W / gradSteps + 0.25;
  for (let i = 0; i < gradSteps; i += 1) {
    const t = i / (gradSteps - 1);
    const r = Math.round(29 + (109 - 29) * t);
    const g = Math.round(58 + (40 - 58) * t);
    const b = Math.round(138 + (217 - 138) * t);
    doc.setFillColor(r, g, b);
    doc.rect(i * (PAGE_W / gradSteps), 0, sliceW, 56, 'F');
  }

  // Subtle decorative translucent-like rings
  doc.setDrawColor(6, 182, 212);
  doc.setLineWidth(0.35);
  doc.circle(PAGE_W - 18, 14, 24, 'S');
  doc.setDrawColor(196, 181, 253);
  doc.setLineWidth(0.25);
  doc.circle(PAGE_W - 18, 14, 15, 'S');

  // Cyan top accent stripe
  doc.setFillColor(...PALETTE.cyan);
  doc.rect(0, 0, PAGE_W, 2.2, 'F');

  // FileSure vector emblem
  doc.setFillColor(...PALETTE.blue);
  doc.roundedRect(MARGIN_X, 9.5, 8.5, 8.5, 1.8, 1.8, 'F');
  doc.setDrawColor(...PALETTE.white);
  doc.setLineWidth(0.75);
  doc.line(MARGIN_X + 2, 11.9, MARGIN_X + 6.4, 11.9);
  doc.line(MARGIN_X + 2, 13.7, MARGIN_X + 5.2, 13.7);
  doc.line(MARGIN_X + 2, 15.5, MARGIN_X + 4, 15.5);
  doc.setFillColor(...PALETTE.cyan);
  doc.circle(MARGIN_X + 6.2, 15.5, 0.85, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...PALETTE.white);
  doc.text('FileSure', MARGIN_X + 11, 14.3);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(186, 230, 253);
  doc.text('COMPANY STORY REPORT', MARGIN_X + 11, 17.8);

  // Meta right aligned inside header
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(219, 234, 254);
  doc.text(`Generated: ${model.generatedDate}`, PAGE_W - MARGIN_X, 13.2, { align: 'right' });
  doc.text(`Unit: Rs. ${model.displayUnit === 'crores' ? 'Crores' : 'Lakhs'}`, PAGE_W - MARGIN_X, 17.0, { align: 'right' });

  // Company Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...PALETTE.white);
  const titleLines = doc.splitTextToSize(model.companyName, CONTENT_W - 22);
  doc.text(titleLines.slice(0, 2), MARGIN_X, 30.5);

  const subY = titleLines.length > 1 ? 45.5 : 38.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(224, 242, 254);
  doc.text(
    `Source: ${model.sourceLabel}  |  View mode: ${model.treatmentModeLabel}`,
    MARGIN_X,
    subY
  );

  // Content cursor starts cleanly beneath hero banner
  let y = 64;

  // Executive Summary
  y = drawSectionHeading(doc, y, 'Executive Overview', 'Company Financial Narrative', PALETTE.blue);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(...PALETTE.slate700);
  for (const para of model.executiveSummary) {
    const wrapped = doc.splitTextToSize(para, CONTENT_W);
    y = ensureSpace(doc, y, wrapped.length * 4.5 + 3);
    doc.text(wrapped, MARGIN_X, y);
    y += wrapped.length * 4.5 + 2.8;
  }

  // Data Warning callout (if present)
  if (model.dataWarnings.length > 0) {
    const warningText = model.dataWarnings.join(' ');
    const warnLines = doc.splitTextToSize(warningText, CONTENT_W - 10);
    const boxH = warnLines.length * 4 + 6.5;
    y = ensureSpace(doc, y, boxH + 4);
    doc.setFillColor(...PALETTE.amberSoft);
    doc.setDrawColor(252, 211, 77);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 2, 2, 'FD');
    doc.setFillColor(...PALETTE.amber);
    doc.roundedRect(MARGIN_X, y, 2, boxH, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(146, 64, 14);
    doc.text('DATA NOTICE', MARGIN_X + 5, y + 4.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 53, 15);
    doc.text(warnLines, MARGIN_X + 5, y + 8.5);
    y += boxH + 6;
  } else {
    y += 2;
  }

  // Company Identification & Filing Summary Grid (4 cols x 3 rows)
  y = drawSectionHeading(doc, y, 'Master Snapshot', 'Company Profile & Filing Counts', PALETTE.purple);
  const cols = 4;
  const gap = 3;
  const cellW = (CONTENT_W - gap * (cols - 1)) / cols;
  const cellH = 14.5;
  const rows = Math.ceil(model.facts.length / cols);

  for (let r = 0; r < rows; r += 1) {
    y = ensureSpace(doc, y, cellH + gap);
    for (let c = 0; c < cols; c += 1) {
      const idx = r * cols + c;
      if (idx >= model.facts.length) break;
      const fact = model.facts[idx];
      const cx = MARGIN_X + c * (cellW + gap);
      doc.setFillColor(...PALETTE.slate50);
      doc.setDrawColor(...PALETTE.slate200);
      doc.setLineWidth(0.25);
      doc.roundedRect(cx, y, cellW, cellH, 1.8, 1.8, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(...PALETTE.slate500);
      doc.text(fact.label.toUpperCase(), cx + 3, y + 4.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.1);
      doc.setTextColor(
        ...(fact.value === 'Not available' ? PALETTE.slate500 : PALETTE.navy)
      );
      const valLines = doc.splitTextToSize(fact.value, cellW - 6);
      doc.text(valLines.slice(0, 2), cx + 3, y + 9.2);
    }
    y += cellH + gap;
  }
  y += 4;

  // 4 Colourful Financial KPI Cards
  y = drawSectionHeading(
    doc,
    y,
    'Financial Snapshot',
    `Headline Metrics (Rs. ${displayUnit === 'crores' ? 'Crores' : 'Lakhs'})`,
    PALETTE.teal
  );

  const kpiGap = 3;
  const kpiW = (CONTENT_W - kpiGap * 3) / 4;
  const kpiH = 30;
  y = ensureSpace(doc, y, kpiH + 6);

  model.kpis.forEach((kpi, idx) => {
    const kx = MARGIN_X + idx * (kpiW + kpiGap);
    doc.setFillColor(...kpi.bg);
    doc.setDrawColor(...kpi.border);
    doc.setLineWidth(0.35);
    doc.roundedRect(kx, y, kpiW, kpiH, 2.2, 2.2, 'FD');

    // Accent top bar
    doc.setFillColor(...kpi.accent);
    doc.roundedRect(kx, y, kpiW, 2, 1, 1, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...kpi.accent);
    doc.text(kpi.label.toUpperCase(), kx + 3.2, y + 6.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(...PALETTE.slate500);
    doc.text(kpi.period, kx + 3.2, y + 10);

    // Inline vector sparkline cleanly aligned top-right (never overlaps delta text)
    if (kpi.sparkValues.length >= 2) {
      drawMiniSparkline(
        doc,
        kpi.sparkValues,
        kx + kpiW - 15.5,
        y + 4.4,
        12.3,
        5.5,
        kpi.accent,
        kpi.sparkIncludeZero
      );
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.8);
    doc.setTextColor(...PALETTE.navy);
    doc.text(kpi.value, kx + 3.2, y + 17.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...PALETTE.slate700);
    const deltaLines = doc.splitTextToSize(kpi.delta, kpiW - 6.4);
    doc.text(deltaLines.slice(0, 2), kx + 3.2, y + 23.4);
  });

  y += kpiH + 7;

  // Compact Financial Summary Note on Page 1 (set font BEFORE splitTextToSize!)
  if (model.takeawayNote) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const noteLines = doc.splitTextToSize(`Key takeaway: ${model.takeawayNote}`, CONTENT_W - 9);
    const noteH = noteLines.length * 3.8 + 5.2;
    if (y + noteH <= BOTTOM_LIMIT_Y) {
      doc.setFillColor(...PALETTE.cyanSoft);
      doc.setDrawColor(165, 243, 252);
      doc.setLineWidth(0.25);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, noteH, 1.8, 1.8, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(14, 116, 144);
      doc.text(noteLines, MARGIN_X + 4.5, y + 5);
    }
  }

  // -------------------------------------------------------------------------
  // PAGE 2: Vector Financial Charts + Year-by-Year Financial Table
  // -------------------------------------------------------------------------
  doc.addPage();
  y = TOP_CONTENT_Y;

  y = drawSectionHeading(
    doc,
    y,
    'Financial Analytics',
    'Revenue, Profitability & Year-by-Year Breakdown',
    PALETTE.blue
  );

  const chartGap = 4;
  const chartW = (CONTENT_W - chartGap) / 2;
  const chartH = 66;
  const unitSuffix = `Rs. ${displayUnit === 'crores' ? 'Cr' : 'L'}`;

  drawBarChartCard(
    doc,
    MARGIN_X,
    y,
    chartW,
    chartH,
    'Revenue trend',
    'Reported annual revenue by FY',
    unitSuffix,
    model.metrics,
    displayUnit,
    'revenue'
  );

  drawBarChartCard(
    doc,
    MARGIN_X + chartW + chartGap,
    y,
    chartW,
    chartH,
    'Net profit & loss',
    'Green = profit | Red = loss',
    unitSuffix,
    model.metrics,
    displayUnit,
    'profit'
  );

  y += chartH + 8;

  // Annual Financials Table
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: TOP_CONTENT_Y, bottom: 18 },
    head: [
      [
        'FY',
        'Filing ID',
        'Filed Date',
        `Revenue (${unitSuffix})`,
        `Profit (${unitSuffix})`,
        `Expenses* (${unitSuffix})`,
        'Margin',
        'Growth',
        'Status / Flags',
      ],
    ],
    body:
      model.financialTableRows.length > 0
        ? model.financialTableRows
        : [['-', '-', '-', '-', '-', '-', '-', '-', 'No annual financial records found']],
    theme: 'striped',
    styles: {
      font: 'helvetica',
      fontSize: 7.4,
      cellPadding: 2.3,
      textColor: PALETTE.slate700,
      lineColor: PALETTE.slate200,
      lineWidth: 0.15,
      valign: 'middle',
    },
    headStyles: {
      fillColor: PALETTE.navy,
      textColor: PALETTE.white,
      fontStyle: 'bold',
      fontSize: 7.1,
    },
    alternateRowStyles: {
      fillColor: PALETTE.blueSoft,
    },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: PALETTE.navy, cellWidth: 18 },
      1: { cellWidth: 16 },
      2: { cellWidth: 20 },
      3: { halign: 'right', cellWidth: 22 },
      4: { halign: 'right', cellWidth: 21 },
      5: { halign: 'right', cellWidth: 23 },
      6: { halign: 'right', cellWidth: 14 },
      7: { halign: 'right', cellWidth: 16 },
      8: { cellWidth: 'auto' },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body') {
        const text = String(hookData.cell.raw ?? '');
        if (hookData.column.index === 4 && text.startsWith('-')) {
          hookData.cell.styles.textColor = PALETTE.red;
          hookData.cell.styles.fontStyle = 'bold';
        }
        if (hookData.column.index === 8 && /Missing|Excluded|Suspect/i.test(text)) {
          hookData.cell.styles.textColor = /Missing/i.test(text) ? PALETTE.red : PALETTE.orange;
          hookData.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY ?? y + 40) + 3.5;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.6);
  doc.setTextColor(...PALETTE.slate500);
  doc.text(
    '*Expenses reflect explicitly reported expenses when available; otherwise derived as Revenue minus Net Profit.',
    MARGIN_X,
    y + 2
  );
  y += 10;

  // -------------------------------------------------------------------------
  // Findings, Risks & Milestones
  // -------------------------------------------------------------------------
  y = drawSectionHeading(
    doc,
    y,
    'Risk Review & Highlights',
    `Key Findings, Anomalies & Events (${model.findings.length})`,
    PALETTE.orange
  );

  if (model.findings.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...PALETTE.slate500);
    doc.text('No anomalies or notable findings were flagged for this dataset.', MARGIN_X, y + 2);
    y += 10;
  } else {
    for (const f of model.findings) {
      const toneColors =
        f.tone === 'critical'
          ? { accent: PALETTE.red, bg: PALETTE.redSoft, border: PALETTE.redBorder }
          : f.tone === 'attention'
            ? { accent: PALETTE.orange, bg: PALETTE.orangeSoft, border: PALETTE.orangeBorder }
            : f.tone === 'positive'
              ? { accent: PALETTE.green, bg: PALETTE.greenSoft, border: PALETTE.greenBorder }
              : { accent: PALETTE.blue, bg: PALETTE.blueSoft, border: PALETTE.blueBorder };

      const detailText = `${f.whatHappened} Evidence: ${f.evidence} Handling: ${f.howHandled}`;
      const wrappedDetail = doc.splitTextToSize(detailText, CONTENT_W - 10);
      const cardH = Math.max(15, 10 + wrappedDetail.length * 3.4);

      y = ensureSpace(doc, y, cardH + 3.5);
      doc.setFillColor(...toneColors.bg);
      doc.setDrawColor(...toneColors.border);
      doc.setLineWidth(0.25);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, cardH, 1.8, 1.8, 'FD');

      doc.setFillColor(...toneColors.accent);
      doc.roundedRect(MARGIN_X, y, 2.2, cardH, 0.8, 0.8, 'F');

      // Right-aligned FY tag (measure first so title never collides)
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(...PALETTE.slate500);
      const fyTagW = doc.getTextWidth(f.affectedYears);
      doc.text(f.affectedYears, PAGE_W - MARGIN_X - 3.5, y + 4.3, { align: 'right' });

      // Badge text + title (measured cleanly with badge font & title font)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...toneColors.accent);
      const badgeW = doc.getTextWidth(f.badge);
      doc.text(f.badge, MARGIN_X + 5, y + 4.3);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...PALETTE.navy);
      const titleOffset = badgeW + 8;
      const maxTitleW = Math.max(40, CONTENT_W - titleOffset - fyTagW - 10);
      const truncatedTitle = doc.splitTextToSize(f.title, maxTitleW)[0] ?? f.title;
      doc.text(truncatedTitle, MARGIN_X + titleOffset, y + 4.3);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(...PALETTE.slate700);
      doc.text(wrappedDetail, MARGIN_X + 5, y + 8.3);

      y += cardH + 3;
    }
    y += 4;
  }

  // -------------------------------------------------------------------------
  // Data Quality Audit Summary + Table
  // -------------------------------------------------------------------------
  y = drawSectionHeading(
    doc,
    y,
    'Automated Integrity Checks',
    'Data Quality Audit',
    PALETTE.teal
  );

  const dqStats = [
    { label: 'TOTAL EXAMINED', value: model.dqSummary.totalExamined, accent: PALETTE.blue, bg: PALETTE.blueSoft, border: PALETTE.blueBorder },
    { label: 'VALID RECORDS', value: model.dqSummary.validRecords, accent: PALETTE.green, bg: PALETTE.greenSoft, border: PALETTE.greenBorder },
    { label: 'MISSING INFO', value: model.dqSummary.missingInfo, accent: PALETTE.orange, bg: PALETTE.orangeSoft, border: PALETTE.orangeBorder },
    { label: 'DUPLICATES', value: model.dqSummary.duplicates, accent: PALETTE.yellow, bg: PALETTE.yellowSoft, border: PALETTE.yellowBorder },
    { label: 'INCONSISTENT', value: model.dqSummary.inconsistent, accent: PALETTE.red, bg: PALETTE.redSoft, border: PALETTE.redBorder },
  ];

  const dqW = (CONTENT_W - 2.5 * 4) / 5;
  const dqH = 14.5;
  y = ensureSpace(doc, y, dqH + 6);
  dqStats.forEach((s, idx) => {
    const sx = MARGIN_X + idx * (dqW + 2.5);
    doc.setFillColor(...s.bg);
    doc.setDrawColor(...s.border);
    doc.setLineWidth(0.25);
    doc.roundedRect(sx, y, dqW, dqH, 1.8, 1.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.9);
    doc.setTextColor(...s.accent);
    doc.text(s.label, sx + dqW / 2, y + 4.8, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...PALETTE.navy);
    doc.text(String(s.value), sx + dqW / 2, y + 11.4, { align: 'center' });
  });
  y += dqH + 5;

  if (model.dqRows.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: TOP_CONTENT_Y, bottom: 18 },
      head: [['Severity', 'Category', 'Issue Found', 'Record(s)', 'FY', 'How Handled']],
      body: model.dqRows,
      theme: 'striped',
      styles: {
        font: 'helvetica',
        fontSize: 6.9,
        cellPadding: 2,
        textColor: PALETTE.slate700,
        lineColor: PALETTE.slate200,
        lineWidth: 0.15,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: PALETTE.teal,
        textColor: PALETTE.white,
        fontStyle: 'bold',
        fontSize: 6.8,
      },
      alternateRowStyles: {
        fillColor: PALETTE.tealSoft,
      },
      columnStyles: {
        0: { cellWidth: 18, fontStyle: 'bold' },
        1: { cellWidth: 26 },
        2: { cellWidth: 48 },
        3: { cellWidth: 22 },
        4: { cellWidth: 16 },
        5: { cellWidth: 'auto' },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 0) {
          const v = String(hookData.cell.raw ?? '');
          if (v === 'CRITICAL') hookData.cell.styles.textColor = PALETTE.red;
          else if (v === 'ATTENTION') hookData.cell.styles.textColor = PALETTE.orange;
          else hookData.cell.styles.textColor = PALETTE.blue;
        }
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = ((doc as any).lastAutoTable?.finalY ?? y + 30) + 8;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...PALETTE.greenDark);
    doc.text('All supplied records passed automated integrity checks with zero flagged issues.', MARGIN_X, y + 2);
    y += 10;
  }

  // -------------------------------------------------------------------------
  // Corporate Timeline Table
  // -------------------------------------------------------------------------
  y = drawSectionHeading(
    doc,
    y,
    'Corporate History',
    `Year-by-Year Filing Timeline (${model.timelineRows.length} events)`,
    PALETTE.purple
  );

  if (model.timelineRows.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: TOP_CONTENT_Y, bottom: 18 },
      head: [['FY', 'Date', 'Category', 'Event', 'Form / ID', 'Summary / Flags']],
      body: model.timelineRows.map((r) => [
        r.fyGroup,
        r.date,
        r.category,
        r.title,
        r.formAndId,
        r.notes,
      ]),
      theme: 'striped',
      styles: {
        font: 'helvetica',
        fontSize: 6.8,
        cellPadding: 2,
        textColor: PALETTE.slate700,
        lineColor: PALETTE.slate200,
        lineWidth: 0.15,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: PALETTE.purple,
        textColor: PALETTE.white,
        fontStyle: 'bold',
        fontSize: 6.8,
      },
      alternateRowStyles: {
        fillColor: PALETTE.purpleSoft,
      },
      columnStyles: {
        0: { cellWidth: 16, fontStyle: 'bold', textColor: PALETTE.navy },
        1: { cellWidth: 19 },
        2: { cellWidth: 23, fontStyle: 'bold' },
        3: { cellWidth: 38, fontStyle: 'bold', textColor: PALETTE.navy },
        4: { cellWidth: 25 },
        5: { cellWidth: 'auto' },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body') {
          const rowModel = model.timelineRows[hookData.row.index];
          if (rowModel?.isGap) {
            hookData.cell.styles.fillColor = PALETTE.redSoft;
            if (hookData.column.index === 3) {
              hookData.cell.styles.textColor = PALETTE.red;
            }
          }
          if (hookData.column.index === 2 && rowModel) {
            hookData.cell.styles.textColor = rowModel.accent;
          }
        }
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = ((doc as any).lastAutoTable?.finalY ?? y + 30) + 8;
  }

  // -------------------------------------------------------------------------
  // Methodology Assumptions & Disclaimer
  // -------------------------------------------------------------------------
  if (model.assumptions.length > 0) {
    y = drawSectionHeading(
      doc,
      y,
      'Methodology',
      'Processing Assumptions & Analytical Disclaimer',
      PALETTE.slate500
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...PALETTE.slate700);
    for (const a of model.assumptions) {
      const lines = doc.splitTextToSize(`- ${a}`, CONTENT_W - 2);
      y = ensureSpace(doc, y, lines.length * 3.5 + 1.5);
      doc.text(lines, MARGIN_X, y);
      y += lines.length * 3.5 + 1.4;
    }
    y += 3;
  }

  const disclaimerText =
    'Disclaimer: This report is generated client-side strictly from the supplied JSON filing extract. Missing fields are never fabricated, and original source records remain unaltered. Automated anomaly flags are analytical aids and do not replace professional audit, legal, financial, or regulatory advice.';
  const discLines = doc.splitTextToSize(disclaimerText, CONTENT_W - 8);
  const discH = discLines.length * 3.6 + 6;
  y = ensureSpace(doc, y, discH + 2);
  doc.setFillColor(...PALETTE.slate100);
  doc.setDrawColor(...PALETTE.slate200);
  doc.setLineWidth(0.25);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, discH, 1.8, 1.8, 'FD');
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(...PALETTE.slate500);
  doc.text(discLines, MARGIN_X + 4, y + 4.8);

  // -------------------------------------------------------------------------
  // Stamp running headers (pages 2..N) & footers (all pages)
  // -------------------------------------------------------------------------
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);

    if (p > 1) {
      doc.setFillColor(...PALETTE.white);
      doc.rect(0, 0, PAGE_W, 13, 'F');
      doc.setFillColor(...PALETTE.blue);
      doc.rect(0, 0, PAGE_W * 0.5, 1.2, 'F');
      doc.setFillColor(...PALETTE.purple);
      doc.rect(PAGE_W * 0.5, 0, PAGE_W * 0.5, 1.2, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...PALETTE.navy);
      doc.text(model.companyName, MARGIN_X, 8.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...PALETTE.slate500);
      doc.text('FileSure -- Company Story Report', PAGE_W - MARGIN_X, 8.5, { align: 'right' });

      doc.setDrawColor(...PALETTE.slate200);
      doc.setLineWidth(0.25);
      doc.line(MARGIN_X, 11.2, PAGE_W - MARGIN_X, 11.2);
    }

    // Running footer
    doc.setDrawColor(...PALETTE.slate200);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, PAGE_H - 11.5, PAGE_W - MARGIN_X, PAGE_H - 11.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...PALETTE.slate500);
    doc.text(
      `Source: ${model.sourceLabel}  |  Generated ${model.generatedDate}  |  Processed locally in browser`,
      MARGIN_X,
      PAGE_H - 7.5
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...PALETTE.navy);
    doc.text(`Page ${p} of ${pageCount}`, PAGE_W - MARGIN_X, PAGE_H - 7.5, { align: 'right' });
  }

  doc.save(model.filename);
  return { filename: model.filename, pageCount };
}
