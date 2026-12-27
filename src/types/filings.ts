export type MonetaryUnit = 'rupees' | 'lakhs' | 'crores';
export type DisplayUnit = 'crores' | 'lakhs';
export type DataTreatmentMode = 'hold_suspect' | 'as_recorded' | 'adjusted_crores';

export type FilingCategory =
  | 'Incorporation'
  | 'Financials'
  | 'Annual Return'
  | 'Capital & Shares'
  | 'Debt & Charges'
  | 'Leadership'
  | 'Other';

export type Severity = 'critical' | 'attention' | 'informational';

export type IssueKind = 'data-quality' | 'company-event';

export interface RawFilingRecord {
  [key: string]: unknown;
}

export interface ParsedDate {
  iso: string | null; // YYYY-MM-DD when valid
  raw: string;
  format: 'iso' | 'dmy-slash' | 'dmy-dash' | 'other' | 'missing' | 'invalid';
  year: number | null;
  month: number | null;
  day: number | null;
  timestamp: number | null;
}

export interface NormalizedFiling {
  index: number; // Original 0-based position in supplied array
  id: string;
  form: string;
  formCode: string | null;
  category: FilingCategory;
  description: string;
  filedRaw: string;
  filedDate: ParsedDate;
  financialYear: string | null;
  fyStartYear: number | null;
  unitRaw: string | null;
  unitNormalized: MonetaryUnit | null;
  revenueRaw: number | null;
  profitRaw: number | null;
  expensesRaw: number | null;
  revenueInr: number | null;
  profitInr: number | null;
  expensesInr: number | null;
  capitalInr: number | null;
  raisedInr: number | null;
  shares: number | null;
  shareholders: number | null;
  lender: string | null;
  amountInr: number | null;
  directors: string[] | null;
  personName: string | null;
  dueDateIso: string | null;
  note: string | null;
  isDuplicate: boolean;
  duplicateOfIndex: number | null;
  isSuperseded: boolean;
  supersededById: string | null;
  isRevised: boolean;
  hasSuspectUnit: boolean;
  suspectUnitAlternative: MonetaryUnit | null;
  statusLabel: string;
  issues: string[];
  raw: RawFilingRecord;
}

export interface FinancialYearRecord {
  financialYear: string;
  fyStartYear: number;
  filingId: string;
  filedIso: string | null;
  unitOriginal: MonetaryUnit | null;
  unitRaw: string | null;
  isMissing: boolean;
  isRevised: boolean;
  supersededId: string | null;
  supersededRevenueInr: number | null;
  supersededProfitInr: number | null;
  hasDuplicate: boolean;
  hasSuspectUnit: boolean;
  suspectUnitNote: string | null;
  // Raw-stated INR values (strictly obeying the unit printed in JSON)
  revenueInr: number | null;
  profitInr: number | null;
  expensesInr: number | null; // explicit from JSON if available
  impliedExpensesInr: number | null; // revenue - profit when both exist and explicit expenses absent
  expensesSource: 'reported' | 'derived' | null;
  // Alternative INR values if a suspected lakhs->crores typo is read as crores
  adjustedRevenueInr: number | null;
  adjustedProfitInr: number | null;
  adjustedImpliedExpensesInr: number | null;
  // Ratios (unit-invariant when both rev and profit share the same unit)
  profitMarginPct: number | null;
  // Comparison metadata (populated per mode)
  shareholders: number | null;
}

export interface FinancialYearMetrics {
  financialYear: string;
  fyStartYear: number;
  filingId: string;
  filedIso: string | null;
  isMissing: boolean;
  isRevised: boolean;
  hasDuplicate: boolean;
  hasSuspectUnit: boolean;
  isExcludedInMode: boolean;
  isHypotheticalAdjustment: boolean;
  unitOriginal: MonetaryUnit | null;
  revenueInr: number | null;
  profitInr: number | null;
  expensesInr: number | null;
  expensesSource: 'reported' | 'derived' | null;
  profitMarginPct: number | null;
  revenueGrowthPct: number | null;
  profitGrowthPct: number | null;
  comparisonYear: string | null;
  comparisonSpanYears: number | null;
  comparisonNote: string | null;
  marginChangePp: number | null;
}

export interface TimelineEvent {
  key: string;
  filingId: string;
  calendarYear: number | null;
  sortTimestamp: number;
  dateLabel: string;
  filedIso: string | null;
  financialYear: string | null;
  title: string;
  explanation: string;
  form: string;
  category: FilingCategory;
  metaNotes: string[]; // neutral unboxed notes (e.g. reported unit, normalized date)
  flagNotes: string[]; // warning/conflict flags (e.g. suspect unit, date conflict)
  severity: Severity | null;
  rawFilingIndex: number;
  isGapPlaceholder?: boolean;
  isSyntheticSummary?: boolean;
}

export interface TimelineYearGroup {
  year: string;
  events: TimelineEvent[];
}

export interface FindingItem {
  id: string;
  title: string;
  severity: Severity;
  kind: IssueKind;
  whatHappened: string;
  whyItMatters: string;
  evidence: string;
  howHandled: string;
  affectedYears: string[];
  affectedFilingIds: string[];
}

export interface DataQualityIssue {
  id: string;
  issue: string;
  affectedRecord: string;
  financialYear: string;
  severity: Severity;
  treatment: string;
  originalPreserved: boolean;
  category:
    | 'Duplicate Filing'
    | 'Suspect Unit'
    | 'Chronological Conflict'
    | 'Date Format'
    | 'Missing Period'
    | 'Mixed Units'
    | 'Revised Filing'
    | 'Missing Metadata'
    | 'Filing Timing'
    | 'Malformed Record';
  rawSnippet: string;
}

export interface DirectorRecord {
  name: string;
  status: 'Active (per filings)' | 'Resigned';
  appointedDate: string | null;
  resignedDate: string | null;
  sourceIds: string[];
}

export interface CompanyMetadata {
  legalName: string | null;
  cinOrLlpin: string | null;
  incorporationDate: string | null;
  incorporationSource: 'field' | 'filing' | 'missing';
  companyType: string | null;
  companyTypeSource: 'field' | 'inferred-from-name' | 'missing';
  currentStatus: string | null;
  registeredState: string | null;
  lastFilingDate: string | null;
  lastFilingId: string | null;
  datasetNote: string | null;
  initialCapitalInr: number | null;
  totalEquityRaisedInr: number | null;
  latestShareholders: number | null;
  latestShareholdersFy: string | null;
  directors: DirectorRecord[];
}

export interface ProcessedCompanyStory {
  company: CompanyMetadata;
  rawJsonString: string;
  rawFilingCount: number;
  uniqueFilingCount: number;
  duplicateCount: number;
  revisedSupersededCount: number;
  suspectUnitCount: number;
  missingFinancialYears: string[];
  availableFinancialYears: string[];
  allCategories: FilingCategory[];
  filings: NormalizedFiling[];
  financialYears: FinancialYearRecord[];
  timelineByYear: TimelineYearGroup[];
  findings: FindingItem[];
  dataQualityIssues: DataQualityIssue[];
  assumptions: string[];
  executiveSummary: string[];
  dataWarnings: string[];
  processedAtIso: string;
}

export type ParseResult =
  | {
      ok: true;
      story: ProcessedCompanyStory;
    }
  | {
      ok: false;
      errorTitle: string;
      errorMessage: string;
      details?: string;
    };
