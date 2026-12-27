import type {
  CompanyMetadata,
  DataQualityIssue,
  DataTreatmentMode,
  DirectorRecord,
  FilingCategory,
  FinancialYearMetrics,
  FinancialYearRecord,
  FindingItem,
  MonetaryUnit,
  NormalizedFiling,
  ParseResult,
  ProcessedCompanyStory,
  RawFilingRecord,
  TimelineEvent,
  TimelineYearGroup,
} from '../types/filings';
import {
  asNonEmptyString,
  calculateGrowthPct,
  calculateProfitMarginPct,
  classifyFilingCategory,
  extractFilingsArray,
  formatCurrencyInr,
  formatDateReadable,
  formatExactRupees,
  formatPercent,
  formatRawAmount,
  isPlainObject,
  makeFinancialYearLabel,
  normalizeFinancialYear,
  normalizeMonetaryUnit,
  parseFilingDate,
  pickFirstNumber,
  pickFirstString,
  toInr,
} from './parser';

function buildFilingDescription(f: {
  form: string;
  category: FilingCategory;
  financialYear: string | null;
  revenueInr: number | null;
  profitInr: number | null;
  capitalInr: number | null;
  raisedInr: number | null;
  shares: number | null;
  shareholders: number | null;
  lender: string | null;
  amountInr: number | null;
  directors: string[] | null;
  personName: string | null;
  note: string | null;
}): string {
  const lower = f.form.toLowerCase();
  if (lower.includes('incorp')) {
    const parts = ['Company incorporated'];
    if (f.capitalInr !== null) parts.push(`paid-up capital ${formatCurrencyInr(f.capitalInr, 'lakhs', { compact: true })}`);
    if (f.directors && f.directors.length > 0) parts.push(`initial directors: ${f.directors.join(', ')}`);
    return parts.join(' · ');
  }
  if (f.category === 'Financials') {
    const prefix = f.note ? `${f.note} financial statements` : 'Financial statements filed';
    const fy = f.financialYear ? ` for FY ${f.financialYear}` : '';
    return `${prefix}${fy}`;
  }
  if (f.category === 'Annual Return') {
    const fy = f.financialYear ? ` for FY ${f.financialYear}` : '';
    const sh = f.shareholders !== null ? ` · ${f.shareholders} shareholders` : '';
    return `Annual return filed${fy}${sh}`;
  }
  if (lower.includes('allot') || f.category === 'Capital & Shares') {
    const parts: string[] = [];
    if (f.shares !== null) parts.push(`${f.shares.toLocaleString('en-IN')} shares allotted`);
    else parts.push(f.form);
    if (f.raisedInr !== null) parts.push(`raising ${formatCurrencyInr(f.raisedInr, 'lakhs', { compact: true })}`);
    return parts.join(' · ');
  }
  if (lower.includes('loan repaid') || lower.includes('satisfaction')) {
    const amt = f.amountInr !== null ? formatCurrencyInr(f.amountInr, 'crores') : 'unspecified amount';
    const lender = f.lender ? ` to ${f.lender}` : '';
    return `Loan repayment recorded (${amt}${lender})`;
  }
  if (lower.includes('loan') || f.category === 'Debt & Charges') {
    const amt = f.amountInr !== null ? formatCurrencyInr(f.amountInr, 'crores') : 'unspecified amount';
    const lender = f.lender ? ` from ${f.lender}` : '';
    return `Charge / loan registered (${amt}${lender})`;
  }
  if (lower.includes('director left') || lower.includes('resign')) {
    return `${f.personName ?? 'Director'} stepped down from the board`;
  }
  if (lower.includes('director join') || lower.includes('appoint')) {
    return `${f.personName ?? 'Director'} appointed to the board`;
  }
  return f.note ? `${f.form} — ${f.note}` : f.form;
}

function buildDuplicateFingerprint(f: NormalizedFiling): string {
  return [
    f.id.toLowerCase(),
    f.form.toLowerCase(),
    f.filedDate.iso ?? f.filedRaw.toLowerCase(),
    f.financialYear ?? '',
    f.revenueInr ?? f.revenueRaw ?? '',
    f.profitInr ?? f.profitRaw ?? '',
    f.amountInr ?? '',
    f.personName ?? '',
  ].join('|');
}

function inferCompanyType(name: string | null): { value: string | null; source: CompanyMetadata['companyTypeSource'] } {
  if (!name) return { value: null, source: 'missing' };
  if (/private limited|pvt\.?\s*ltd\.?/i.test(name)) {
    return { value: 'Private Limited', source: 'inferred-from-name' };
  }
  if (/\bllp\b|limited liability partnership/i.test(name)) {
    return { value: 'LLP', source: 'inferred-from-name' };
  }
  if (/limited|\bltd\.?\b/i.test(name)) {
    return { value: 'Public Limited', source: 'inferred-from-name' };
  }
  return { value: null, source: 'missing' };
}

function daysBetweenIso(a: string, b: string): number {
  const ta = Date.parse(`${a}T00:00:00Z`);
  const tb = Date.parse(`${b}T00:00:00Z`);
  return Math.round((tb - ta) / 86_400_000);
}

export function computeMetricsForMode(
  financialYears: FinancialYearRecord[],
  mode: DataTreatmentMode
): FinancialYearMetrics[] {
  const results: FinancialYearMetrics[] = [];
  let prevValid: FinancialYearMetrics | null = null;

  for (const fy of financialYears) {
    if (fy.isMissing) {
      results.push({
        financialYear: fy.financialYear,
        fyStartYear: fy.fyStartYear,
        filingId: fy.filingId,
        filedIso: fy.filedIso,
        isMissing: true,
        isRevised: false,
        hasDuplicate: false,
        hasSuspectUnit: false,
        isExcludedInMode: true,
        isHypotheticalAdjustment: false,
        unitOriginal: null,
        revenueInr: null,
        profitInr: null,
        expensesInr: null,
        expensesSource: null,
        profitMarginPct: null,
        revenueGrowthPct: null,
        profitGrowthPct: null,
        comparisonYear: null,
        comparisonSpanYears: null,
        comparisonNote: 'No Accounts filing present for this year',
        marginChangePp: null,
      });
      continue;
    }

    const useAdjusted = mode === 'adjusted_crores' && fy.hasSuspectUnit && fy.adjustedRevenueInr !== null;
    const excludeSuspect = mode === 'hold_suspect' && fy.hasSuspectUnit;

    const rev = useAdjusted ? fy.adjustedRevenueInr : fy.revenueInr;
    const prof = useAdjusted ? fy.adjustedProfitInr : fy.profitInr;
    const exp = useAdjusted
      ? fy.adjustedImpliedExpensesInr
      : fy.expensesInr ?? fy.impliedExpensesInr;

    const margin = calculateProfitMarginPct(prof, rev);

    if (excludeSuspect) {
      results.push({
        financialYear: fy.financialYear,
        fyStartYear: fy.fyStartYear,
        filingId: fy.filingId,
        filedIso: fy.filedIso,
        isMissing: false,
        isRevised: fy.isRevised,
        hasDuplicate: fy.hasDuplicate,
        hasSuspectUnit: true,
        isExcludedInMode: true,
        isHypotheticalAdjustment: false,
        unitOriginal: fy.unitOriginal,
        revenueInr: fy.revenueInr,
        profitInr: fy.profitInr,
        expensesInr: fy.expensesInr ?? fy.impliedExpensesInr,
        expensesSource: fy.expensesSource,
        profitMarginPct: margin,
        revenueGrowthPct: null,
        profitGrowthPct: null,
        comparisonYear: null,
        comparisonSpanYears: null,
        comparisonNote: 'Held out of scale & growth comparison due to suspected unit mislabel',
        marginChangePp: prevValid && prevValid.profitMarginPct !== null && margin !== null
          ? margin - prevValid.profitMarginPct
          : null,
      });
      continue;
    }

    const span = prevValid ? fy.fyStartYear - prevValid.fyStartYear : null;
    const revGrowth = prevValid ? calculateGrowthPct(rev, prevValid.revenueInr) : null;
    const profGrowth = prevValid ? calculateGrowthPct(prof, prevValid.profitInr) : null;
    const marginDelta =
      prevValid && prevValid.profitMarginPct !== null && margin !== null
        ? margin - prevValid.profitMarginPct
        : null;

    let comparisonNote: string | null = null;
    if (prevValid && span !== null && span > 1) {
      comparisonNote = `vs FY ${prevValid.financialYear} (${span}-year span)`;
    } else if (prevValid) {
      comparisonNote = `vs FY ${prevValid.financialYear}`;
    } else {
      comparisonNote = 'First reported financial year';
    }
    if (mode === 'as_recorded' && fy.hasSuspectUnit) {
      comparisonNote = `Literal unit used — suspect unit mislabel (${fy.unitRaw ?? 'lakhs'})`;
    } else if (mode === 'as_recorded' && prevValid?.hasSuspectUnit) {
      comparisonNote = `Compared against suspect FY ${prevValid.financialYear} literal value`;
    } else if (useAdjusted) {
      comparisonNote = `${comparisonNote} (if FY ${fy.financialYear} read as crores*)`;
    } else if (prevValid?.isHypotheticalAdjustment) {
      comparisonNote = `vs FY ${prevValid.financialYear} (if read as crores*)`;
    }

    const metric: FinancialYearMetrics = {
      financialYear: fy.financialYear,
      fyStartYear: fy.fyStartYear,
      filingId: fy.filingId,
      filedIso: fy.filedIso,
      isMissing: false,
      isRevised: fy.isRevised,
      hasDuplicate: fy.hasDuplicate,
      hasSuspectUnit: fy.hasSuspectUnit,
      isExcludedInMode: false,
      isHypotheticalAdjustment: useAdjusted,
      unitOriginal: fy.unitOriginal,
      revenueInr: rev,
      profitInr: prof,
      expensesInr: exp,
      expensesSource: fy.expensesSource,
      profitMarginPct: margin,
      revenueGrowthPct: revGrowth,
      profitGrowthPct: profGrowth,
      comparisonYear: prevValid ? prevValid.financialYear : null,
      comparisonSpanYears: span,
      comparisonNote,
      marginChangePp: marginDelta,
    };

    results.push(metric);
    prevValid = metric;
  }

  return results;
}

export function processFilingsJson(rawJsonString: string): ParseResult {
  const trimmed = rawJsonString.trim();
  if (!trimmed) {
    return {
      ok: false,
      errorTitle: 'No JSON content provided',
      errorMessage: 'The supplied input is empty. Upload a company filings JSON file or load the sample dataset to continue.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      ok: false,
      errorTitle: 'Invalid JSON syntax',
      errorMessage: 'We could not parse this file as valid JSON. Please check for missing commas, quotes, or truncated braces and try again.',
      details: err instanceof Error ? err.message : String(err),
    };
  }

  // Handle top-level array of filings directly, or object with company + filings
  let rootObj: Record<string, unknown> = {};
  let rawArray: unknown[] | null = null;

  if (Array.isArray(parsed)) {
    rawArray = parsed;
  } else if (isPlainObject(parsed)) {
    rootObj = parsed;
    rawArray = extractFilingsArray(rootObj);
  } else {
    return {
      ok: false,
      errorTitle: 'Unsupported JSON structure',
      errorMessage: 'Expected a JSON object containing a "filings" array, or a top-level JSON array of filing objects.',
    };
  }

  if (rawArray === null) {
    return {
      ok: false,
      errorTitle: 'Missing filings array',
      errorMessage: 'The JSON parsed successfully, but we could not locate a "filings" (or "records" / "events") list inside it.',
    };
  }

  const nestedCompany = isPlainObject(rootObj.company)
    ? (rootObj.company as Record<string, unknown>)
    : null;

  const legalName =
    (nestedCompany ? pickFirstString(nestedCompany, ['name', 'legal_name', 'company_name']) : null) ??
    pickFirstString(rootObj, ['company', 'company_name', 'legal_name', 'name']);

  const cinOrLlpin =
    (nestedCompany ? pickFirstString(nestedCompany, ['cin', 'llpin', 'registration_number', 'id']) : null) ??
    pickFirstString(rootObj, ['cin', 'llpin', 'registration_number']);

  const fieldIncorpDate =
    (nestedCompany ? pickFirstString(nestedCompany, ['incorporation_date', 'incorporated', 'date_of_incorporation']) : null) ??
    pickFirstString(rootObj, ['incorporation_date', 'incorporated', 'date_of_incorporation']);

  const fieldCompanyType =
    (nestedCompany ? pickFirstString(nestedCompany, ['type', 'company_type', 'entity_type', 'category']) : null) ??
    pickFirstString(rootObj, ['company_type', 'entity_type', 'type']);

  const currentStatus =
    (nestedCompany ? pickFirstString(nestedCompany, ['status', 'company_status']) : null) ??
    pickFirstString(rootObj, ['status', 'company_status']);

  const registeredState =
    (nestedCompany ? pickFirstString(nestedCompany, ['state', 'registered_state', 'roc_state', 'roc']) : null) ??
    pickFirstString(rootObj, ['state', 'registered_state', 'roc_state']);

  const datasetNote = pickFirstString(rootObj, ['note', 'disclaimer', 'description']);

  const dataQualityIssues: DataQualityIssue[] = [];
  const findings: FindingItem[] = [];
  const normalizedFilings: NormalizedFiling[] = [];
  const dataWarnings: string[] = [];

  // Step 1: Normalize each raw filing without losing original fields
  rawArray.forEach((item, index) => {
    if (!isPlainObject(item)) {
      dataQualityIssues.push({
        id: `dq-malformed-${index}`,
        issue: `Non-object entry at index ${index}`,
        affectedRecord: `Row ${index + 1}`,
        financialYear: 'Not available',
        severity: 'attention',
        treatment: 'Skipped during analytics; retained count noted in report.',
        originalPreserved: true,
        category: 'Malformed Record',
        rawSnippet: JSON.stringify(item),
      });
      return;
    }

    const raw = item as RawFilingRecord;
    const id = pickFirstString(raw, ['id', 'filing_id', 'srn', 'ref']) ?? `ROW-${index + 1}`;
    const form = pickFirstString(raw, ['form', 'form_name', 'type', 'filing_type']) ?? 'Unspecified filing';
    const formCode = pickFirstString(raw, ['form_code', 'form_number', 'mca_form']);
    const category = classifyFilingCategory(form);
    const filedRawValue = raw.filed ?? raw.filing_date ?? raw.date;
    const filedDate = parseFilingDate(filedRawValue);
    const fyParsed = normalizeFinancialYear(raw.financial_year ?? raw.fy ?? raw.year);
    const unitRaw = pickFirstString(raw, ['unit', 'currency_unit', 'scale']);
    const unitNormalized = normalizeMonetaryUnit(unitRaw);
    const revenueRaw = pickFirstNumber(raw, ['revenue', 'turnover', 'total_revenue', 'income']);
    const profitRaw = pickFirstNumber(raw, ['profit', 'net_profit', 'pat', 'profit_loss']);
    const expensesRaw = pickFirstNumber(raw, ['expenses', 'total_expenses', 'costs']);

    const revenueInr = toInr(revenueRaw, unitNormalized);
    const profitInr = toInr(profitRaw, unitNormalized);
    const expensesInr = toInr(expensesRaw, unitNormalized);

    const capitalInr = pickFirstNumber(raw, ['capital_inr', 'paid_up_capital', 'capital']);
    const raisedInr = pickFirstNumber(raw, ['raised_inr', 'amount_raised']);
    const shares = pickFirstNumber(raw, ['shares', 'shares_allotted']);
    const shareholders = pickFirstNumber(raw, ['shareholders', 'members']);
    const lender = pickFirstString(raw, ['lender', 'bank', 'charge_holder']);
    const amountInr = pickFirstNumber(raw, ['amount_inr', 'amount', 'loan_amount']);
    const personName = pickFirstString(raw, ['name', 'director_name', 'person']);
    const note = pickFirstString(raw, ['note', 'remarks', 'description']);
    const dueDateParsed = parseFilingDate(raw.due_date ?? raw.statutory_due_date);

    let directors: string[] | null = null;
    if (Array.isArray(raw.directors)) {
      directors = raw.directors.filter((d): d is string => typeof d === 'string' && d.trim().length > 0);
    }

    const rowIssues: string[] = [];
    if (filedDate.format === 'dmy-slash' || filedDate.format === 'dmy-dash' || filedDate.format === 'other') {
      rowIssues.push(`Non-ISO date format (${filedDate.raw})`);
      dataQualityIssues.push({
        id: `dq-date-${index}`,
        issue: `Non-ISO filing date format: "${filedDate.raw}"`,
        affectedRecord: `${id} (${form})`,
        financialYear: fyParsed.label ?? 'Not applicable',
        severity: 'informational',
        treatment: `Parsed unambiguously as ${filedDate.iso} (DD/MM/YYYY) for sorting and timelines; original string preserved.`,
        originalPreserved: true,
        category: 'Date Format',
        rawSnippet: JSON.stringify({ id, filed: filedDate.raw }),
      });
    } else if (filedDate.format === 'invalid') {
      rowIssues.push(`Unparseable date (${filedDate.raw})`);
      dataQualityIssues.push({
        id: `dq-date-invalid-${index}`,
        issue: `Invalid filing date: "${filedDate.raw}"`,
        affectedRecord: `${id} (${form})`,
        financialYear: fyParsed.label ?? 'Not applicable',
        severity: 'attention',
        treatment: 'Excluded from chronological date sorting; displayed raw value in register.',
        originalPreserved: true,
        category: 'Date Format',
        rawSnippet: JSON.stringify({ id, filed: filedDate.raw }),
      });
    } else if (filedDate.format === 'missing') {
      rowIssues.push('Missing filing date');
      dataQualityIssues.push({
        id: `dq-date-missing-${index}`,
        issue: 'Missing filing date',
        affectedRecord: `${id} (${form})`,
        financialYear: fyParsed.label ?? 'Not applicable',
        severity: 'attention',
        treatment: 'Shown as "Not available" without fabricating a date.',
        originalPreserved: true,
        category: 'Missing Metadata',
        rawSnippet: JSON.stringify(raw),
      });
    }

    if (category === 'Financials' && unitRaw && !unitNormalized) {
      rowIssues.push(`Unrecognized monetary unit (${unitRaw})`);
      dataQualityIssues.push({
        id: `dq-unit-unknown-${index}`,
        issue: `Unrecognized monetary unit "${unitRaw}"`,
        affectedRecord: `${id} (${form})`,
        financialYear: fyParsed.label ?? 'Not available',
        severity: 'attention',
        treatment: 'Treated as raw numeric rupees without guessing a multiplier.',
        originalPreserved: true,
        category: 'Mixed Units',
        rawSnippet: JSON.stringify({ id, unit: unitRaw, revenue: revenueRaw, profit: profitRaw }),
      });
    }

    if (category === 'Financials' && revenueRaw !== null && !unitRaw) {
      rowIssues.push('Missing monetary unit');
      dataQualityIssues.push({
        id: `dq-unit-missing-${index}`,
        issue: 'Financial record missing explicit unit field',
        affectedRecord: `${id} (${form})`,
        financialYear: fyParsed.label ?? 'Not available',
        severity: 'attention',
        treatment: 'Assumed rupees (INR) because no multiplier was declared.',
        originalPreserved: true,
        category: 'Mixed Units',
        rawSnippet: JSON.stringify({ id, revenue: revenueRaw, profit: profitRaw }),
      });
    }

    if (category === 'Financials' && revenueInr !== null && revenueInr < 0) {
      rowIssues.push(`Negative revenue reported (${formatRawAmount(revenueRaw, unitNormalized)})`);
      dataQualityIssues.push({
        id: `dq-neg-rev-${index}`,
        issue: `Negative revenue reported (${formatRawAmount(revenueRaw, unitNormalized)})`,
        affectedRecord: `${id} (${form})`,
        financialYear: fyParsed.label ?? 'Not available',
        severity: 'critical',
        treatment: 'Preserved raw value without clamping to zero; flagged as unusual financial figure.',
        originalPreserved: true,
        category: 'Malformed Record',
        rawSnippet: JSON.stringify({ id, revenue: revenueRaw, profit: profitRaw, unit: unitRaw }),
      });
    }

    if (category === 'Financials' && !fyParsed.label) {
      rowIssues.push('Missing financial year');
      dataQualityIssues.push({
        id: `dq-fy-missing-${index}`,
        issue: 'Accounts filing missing financial_year field',
        affectedRecord: `${id} (${form})`,
        financialYear: 'Not available',
        severity: 'attention',
        treatment: 'Preserved in the Filings Register; excluded from annual financial charts to avoid assigning an assumed year.',
        originalPreserved: true,
        category: 'Missing Metadata',
        rawSnippet: JSON.stringify({ id, filed: filedDate.raw, revenue: revenueRaw, profit: profitRaw }),
      });
    } else if (fyParsed.label && fyParsed.startYear === null) {
      rowIssues.push(`Inconsistent financial year (${fyParsed.label})`);
      dataQualityIssues.push({
        id: `dq-fy-invalid-${index}`,
        issue: `Inconsistent or malformed financial year: "${fyParsed.label}"`,
        affectedRecord: `${id} (${form})`,
        financialYear: fyParsed.label,
        severity: 'attention',
        treatment: 'Excluded from chronological FY range calculation; original label preserved in the register.',
        originalPreserved: true,
        category: 'Missing Metadata',
        rawSnippet: JSON.stringify({ id, financial_year: fyParsed.label }),
      });
    }

    const isRevised = Boolean(note && /revis|amend|restat/i.test(note));

    const description = buildFilingDescription({
      form,
      category,
      financialYear: fyParsed.label,
      revenueInr,
      profitInr,
      capitalInr,
      raisedInr,
      shares,
      shareholders,
      lender,
      amountInr,
      directors,
      personName,
      note,
    });

    normalizedFilings.push({
      index,
      id,
      form,
      formCode,
      category,
      description,
      filedRaw: filedDate.raw,
      filedDate,
      financialYear: fyParsed.label,
      fyStartYear: fyParsed.startYear,
      unitRaw,
      unitNormalized,
      revenueRaw,
      profitRaw,
      expensesRaw,
      revenueInr,
      profitInr,
      expensesInr,
      capitalInr,
      raisedInr,
      shares,
      shareholders,
      lender,
      amountInr,
      directors,
      personName,
      dueDateIso: dueDateParsed.iso,
      note,
      isDuplicate: false,
      duplicateOfIndex: null,
      isSuperseded: false,
      supersededById: null,
      isRevised,
      hasSuspectUnit: false,
      suspectUnitAlternative: null,
      statusLabel: isRevised ? 'Revised' : 'Processed',
      issues: rowIssues,
      raw,
    });
  });

  // Step 2: Detect exact/near-exact duplicate filings (same ID + form + ISO date + core values)
  const seenFingerprints = new Map<string, NormalizedFiling>();
  let duplicateCount = 0;

  for (const filing of normalizedFilings) {
    const fp = buildDuplicateFingerprint(filing);
    const first = seenFingerprints.get(fp);
    if (first) {
      duplicateCount += 1;
      filing.isDuplicate = true;
      filing.duplicateOfIndex = first.index;
      filing.statusLabel = 'Duplicate';
      filing.issues.push(`Duplicate of row #${first.index + 1} (${first.id})`);
      dataQualityIssues.push({
        id: `dq-dup-${filing.index}`,
        issue: `Duplicate filing record (${filing.id}) — identical figures with ${
          first.filedRaw !== filing.filedRaw ? 'different date format' : 'repeated entry'
        }`,
        affectedRecord: `${filing.id} (${filing.form})`,
        financialYear: filing.financialYear ?? 'Not applicable',
        severity: 'attention',
        treatment: `Deduplicated in timeline and financial charts. Kept row #${first.index + 1} as canonical and retained row #${filing.index + 1} in the register.`,
        originalPreserved: true,
        category: 'Duplicate Filing',
        rawSnippet: `Row #${first.index + 1}: filed="${first.filedRaw}" | Row #${filing.index + 1}: filed="${filing.filedRaw}"`,
      });
    } else {
      seenFingerprints.set(fp, filing);
    }
  }

  const uniqueFilings = normalizedFilings.filter((f) => !f.isDuplicate);

  // Step 3: Check mixed units across Accounts filings
  const accountsFilings = uniqueFilings.filter((f) => f.category === 'Financials');
  const unitsUsed = new Set<MonetaryUnit>();
  for (const af of accountsFilings) {
    if (af.unitNormalized) unitsUsed.add(af.unitNormalized);
  }
  if (unitsUsed.size > 1) {
    const unitSummary = accountsFilings
      .filter((a) => a.financialYear && a.unitRaw)
      .map((a) => `${a.financialYear} (${a.id}): ${a.unitRaw}`)
      .join(', ');
    dataQualityIssues.push({
      id: 'dq-mixed-units',
      issue: `Mixed monetary units across financial filings (${Array.from(unitsUsed).join(', ')})`,
      affectedRecord: `${accountsFilings.length} Accounts filings`,
      financialYear: 'Multiple years',
      severity: 'attention',
      treatment: 'Normalized all amounts into exact INR internally using each filing’s declared unit before charting or calculating growth.',
      originalPreserved: true,
      category: 'Mixed Units',
      rawSnippet: unitSummary,
    });
  }

  // Step 4: Group Accounts by Financial Year & resolve revised filings
  const accountsByFy = new Map<string, NormalizedFiling[]>();
  const shareholdersByFy = new Map<string, number>();

  for (const uf of uniqueFilings) {
    if (uf.category === 'Annual Return' && uf.financialYear && uf.shareholders !== null) {
      shareholdersByFy.set(uf.financialYear, uf.shareholders);
    }
    if (uf.category === 'Financials' && uf.financialYear) {
      const list = accountsByFy.get(uf.financialYear) ?? [];
      list.push(uf);
      accountsByFy.set(uf.financialYear, list);
    }
  }

  let revisedSupersededCount = 0;
  const financialYearsRaw: FinancialYearRecord[] = [];

  for (const [fy, group] of accountsByFy.entries()) {
    const sorted = [...group].sort((a, b) => {
      // Explicit "Revised" wins; otherwise later filing date wins
      if (a.isRevised !== b.isRevised) return a.isRevised ? 1 : -1;
      return (a.filedDate.timestamp ?? 0) - (b.filedDate.timestamp ?? 0);
    });

    const canonical = sorted[sorted.length - 1];
    const supersededList = sorted.slice(0, -1);

    let supersededId: string | null = null;
    let supersededRevenueInr: number | null = null;
    let supersededProfitInr: number | null = null;

    for (const sup of supersededList) {
      revisedSupersededCount += 1;
      sup.isSuperseded = true;
      sup.supersededById = canonical.id;
      sup.statusLabel = 'Superseded';
      sup.issues.push(`Superseded by ${canonical.id}${canonical.isRevised ? ' (Revised)' : ''}`);
      supersededId = sup.id;
      supersededRevenueInr = sup.revenueInr;
      supersededProfitInr = sup.profitInr;

      const revDiff =
        canonical.revenueInr !== null && sup.revenueInr !== null
          ? formatCurrencyInr(canonical.revenueInr - sup.revenueInr, 'lakhs', { showPlus: true })
          : 'Not available';
      const profDiff =
        canonical.profitInr !== null && sup.profitInr !== null
          ? formatCurrencyInr(canonical.profitInr - sup.profitInr, 'lakhs', { showPlus: true })
          : 'Not available';

      dataQualityIssues.push({
        id: `dq-revised-${sup.id}-${canonical.id}`,
        issue: `Multiple Accounts filings for FY ${fy} — ${canonical.id} (${canonical.note ?? 'later filing'}) supersedes ${sup.id}`,
        affectedRecord: `${sup.id} & ${canonical.id}`,
        financialYear: fy,
        severity: 'informational',
        treatment: `Used ${canonical.id} as the canonical figure for FY ${fy} (revenue ${revDiff}, profit ${profDiff}). Preserved ${sup.id} in the register marked Superseded.`,
        originalPreserved: true,
        category: 'Revised Filing',
        rawSnippet: `${sup.id}: rev ${formatRawAmount(sup.revenueRaw, sup.unitNormalized)}, profit ${formatRawAmount(sup.profitRaw, sup.unitNormalized)} → ${canonical.id}: rev ${formatRawAmount(canonical.revenueRaw, canonical.unitNormalized)}, profit ${formatRawAmount(canonical.profitRaw, canonical.unitNormalized)}`,
      });
    }

    const hasDupForFy = normalizedFilings.some(
      (f) => f.isDuplicate && f.category === 'Financials' && f.financialYear === fy
    );

    const impliedExpenses =
      canonical.expensesInr !== null
        ? canonical.expensesInr
        : canonical.revenueInr !== null && canonical.profitInr !== null
        ? canonical.revenueInr - canonical.profitInr
        : null;

    financialYearsRaw.push({
      financialYear: fy,
      fyStartYear: canonical.fyStartYear ?? 0,
      filingId: canonical.id,
      filedIso: canonical.filedDate.iso,
      unitOriginal: canonical.unitNormalized,
      unitRaw: canonical.unitRaw,
      isMissing: false,
      isRevised: canonical.isRevised || supersededList.length > 0,
      supersededId,
      supersededRevenueInr,
      supersededProfitInr,
      hasDuplicate: hasDupForFy,
      hasSuspectUnit: false,
      suspectUnitNote: null,
      revenueInr: canonical.revenueInr,
      profitInr: canonical.profitInr,
      expensesInr: canonical.expensesInr,
      impliedExpensesInr: impliedExpenses,
      expensesSource:
        canonical.expensesInr !== null
          ? 'reported'
          : impliedExpenses !== null
          ? 'derived'
          : null,
      adjustedRevenueInr: null,
      adjustedProfitInr: null,
      adjustedImpliedExpensesInr: null,
      profitMarginPct: calculateProfitMarginPct(canonical.profitInr, canonical.revenueInr),
      shareholders: shareholdersByFy.get(fy) ?? null,
    });
  }

  financialYearsRaw.sort((a, b) => a.fyStartYear - b.fyStartYear);

  // Step 5: Detect missing financial years between earliest and latest FY
  const missingFinancialYears: string[] = [];
  const completeFinancialYears: FinancialYearRecord[] = [];
  const validStartYears = financialYearsRaw
    .map((f) => f.fyStartYear)
    .filter((y) => y >= 1900 && y <= 2100);

  if (validStartYears.length >= 2) {
    const minY = Math.min(...validStartYears);
    const maxY = Math.max(...validStartYears);
    const byYear = new Map<number, FinancialYearRecord>();
    for (const r of financialYearsRaw) byYear.set(r.fyStartYear, r);

    for (let y = minY; y <= maxY; y += 1) {
      const existing = byYear.get(y);
      if (existing) {
        completeFinancialYears.push(existing);
      } else {
        const label = makeFinancialYearLabel(y);
        missingFinancialYears.push(label);
        completeFinancialYears.push({
          financialYear: label,
          fyStartYear: y,
          filingId: 'Missing',
          filedIso: null,
          unitOriginal: null,
          unitRaw: null,
          isMissing: true,
          isRevised: false,
          supersededId: null,
          supersededRevenueInr: null,
          supersededProfitInr: null,
          hasDuplicate: false,
          hasSuspectUnit: false,
          suspectUnitNote: null,
          revenueInr: null,
          profitInr: null,
          expensesInr: null,
          impliedExpensesInr: null,
          expensesSource: null,
          adjustedRevenueInr: null,
          adjustedProfitInr: null,
          adjustedImpliedExpensesInr: null,
          profitMarginPct: null,
          shareholders: shareholdersByFy.get(label) ?? null,
        });
        dataQualityIssues.push({
          id: `dq-missing-fy-${label}`,
          issue: `Missing Accounts filing for FY ${label}`,
          affectedRecord: `No filing record`,
          financialYear: label,
          severity: 'critical',
          treatment: 'Left blank (null) in charts and growth tables — never zero-filled. Multi-year gap explicitly noted in comparisons.',
          originalPreserved: true,
          category: 'Missing Period',
          rawSnippet: `Expected Accounts filing between FY ${makeFinancialYearLabel(y - 1)} and FY ${makeFinancialYearLabel(y + 1)}`,
        });
      }
    }
  } else {
    completeFinancialYears.push(...financialYearsRaw);
  }

  // Step 6: Detect suspect unit mislabel (e.g., 'lakhs' when trajectory strongly matches 'crores')
  let suspectUnitCount = 0;
  const nonMissing = completeFinancialYears.filter((r) => !r.isMissing && r.revenueInr !== null && r.revenueInr > 0);
  for (let i = 1; i < nonMissing.length - 1; i += 1) {
    const prev = nonMissing[i - 1];
    const curr = nonMissing[i];
    const next = nonMissing[i + 1];

    if (
      prev.revenueInr === null ||
      curr.revenueInr === null ||
      next.revenueInr === null ||
      prev.revenueInr <= 0 ||
      curr.revenueInr <= 0 ||
      next.revenueInr <= 0
    ) {
      continue;
    }

    const dropRatio = curr.revenueInr / prev.revenueInr;
    const reboundRatio = next.revenueInr / curr.revenueInr;
    const factor100Inr = curr.revenueInr * 100;
    const neighborGeoMean = Math.sqrt(prev.revenueInr * next.revenueInr);
    const ratioIfCrores = factor100Inr / neighborGeoMean;

    if (
      curr.unitOriginal === 'lakhs' &&
      dropRatio <= 0.15 &&
      reboundRatio >= 5 &&
      ratioIfCrores >= 0.45 &&
      ratioIfCrores <= 2.2
    ) {
      suspectUnitCount += 1;
      curr.hasSuspectUnit = true;
      curr.adjustedRevenueInr = curr.revenueInr * 100;
      curr.adjustedProfitInr = curr.profitInr !== null ? curr.profitInr * 100 : null;
      curr.adjustedImpliedExpensesInr =
        curr.adjustedRevenueInr !== null && curr.adjustedProfitInr !== null
          ? curr.adjustedRevenueInr - curr.adjustedProfitInr
          : null;

      const marginNote =
        curr.profitMarginPct !== null &&
        prev.profitMarginPct !== null &&
        next.profitMarginPct !== null
          ? `Meanwhile, profit margin stays steady (${formatPercent(prev.profitMarginPct)} → ${formatPercent(curr.profitMarginPct)} → ${formatPercent(next.profitMarginPct)}), because margins cancel out a 100× unit error.`
          : '';

      curr.suspectUnitNote = `Recorded as ${formatRawAmount(
        curr.revenueInr / 100_000,
        'lakhs'
      )} (${formatCurrencyInr(curr.revenueInr, 'crores')}) right between ${formatCurrencyInr(
        prev.revenueInr,
        'crores'
      )} and ${formatCurrencyInr(next.revenueInr, 'crores')}. ${marginNote}`.trim();

      const matchingFiling = normalizedFilings.find((f) => f.id === curr.filingId && !f.isDuplicate);
      if (matchingFiling) {
        matchingFiling.hasSuspectUnit = true;
        matchingFiling.suspectUnitAlternative = 'crores';
        matchingFiling.statusLabel = 'Suspect unit';
        matchingFiling.issues.push(
          `Unit labelled "${matchingFiling.unitRaw}" yields a ${formatPercent(
            calculateGrowthPct(curr.revenueInr, prev.revenueInr)
          )} dip and ${formatPercent(
            calculateGrowthPct(next.revenueInr, curr.revenueInr)
          )} rebound; likely crores`
        );
      }

      dataQualityIssues.push({
        id: `dq-suspect-unit-${curr.filingId}`,
        issue: `Suspected unit mislabel in FY ${curr.financialYear}: recorded in "lakhs" instead of "crores"`,
        affectedRecord: `${curr.filingId} (Accounts)`,
        financialYear: curr.financialYear,
        severity: 'critical',
        treatment: `Original value preserved untouched (${formatRawAmount(
          curr.revenueInr / 100_000,
          'lakhs'
        )}). Default view holds FY ${curr.financialYear} out of YoY growth math and marks it clearly. Readers can toggle to view literal values or compare as crores.`,
        originalPreserved: true,
        category: 'Suspect Unit',
        rawSnippet: `rev=${curr.revenueInr / 100_000}, profit=${
          curr.profitInr !== null ? curr.profitInr / 100_000 : 'null'
        }, unit="${curr.unitRaw}"`,
      });
    }
  }

  // Step 7: Detect chronological loan conflict (indexed by lender & amount for O(n) scaling)
  const regByLender = new Map<string, NormalizedFiling[]>();
  const regByAmount = new Map<number, NormalizedFiling[]>();
  const loanRepayments: NormalizedFiling[] = [];

  for (const uf of uniqueFilings) {
    if (uf.category !== 'Debt & Charges' || !uf.filedDate.iso) continue;
    const lower = uf.form.toLowerCase();
    if (lower.includes('repaid') || lower.includes('satisfaction')) {
      loanRepayments.push(uf);
    } else {
      if (uf.lender) {
        const key = uf.lender.toLowerCase();
        const arr = regByLender.get(key) ?? [];
        arr.push(uf);
        regByLender.set(key, arr);
      }
      if (uf.amountInr !== null) {
        const arr = regByAmount.get(uf.amountInr) ?? [];
        arr.push(uf);
        regByAmount.set(uf.amountInr, arr);
      }
    }
  }

  for (const rep of loanRepayments) {
    const candidates = new Set<NormalizedFiling>();
    if (rep.lender) {
      for (const c of regByLender.get(rep.lender.toLowerCase()) ?? []) candidates.add(c);
    }
    if (rep.amountInr !== null) {
      for (const c of regByAmount.get(rep.amountInr) ?? []) candidates.add(c);
    }

    for (const reg of candidates) {
      if (rep.filedDate.iso && reg.filedDate.iso && rep.filedDate.iso < reg.filedDate.iso) {
        // Avoid double-flagging if a later repayment is matched against a newer loan with same lender/amount
        const earlierRegExists = Array.from(candidates).some(
          (other) => other.filedDate.iso && other.filedDate.iso <= rep.filedDate.iso!
        );
        if (earlierRegExists) continue;

        const diffDays = daysBetweenIso(rep.filedDate.iso, reg.filedDate.iso);
        rep.issues.push(`Dated ${diffDays} days before loan registration (${reg.id})`);
        rep.statusLabel = 'Date conflict';
        dataQualityIssues.push({
          id: `dq-loan-order-${rep.id}-${reg.id}`,
          issue: `Chronological conflict: loan repayment (${rep.id}) is dated ${diffDays} days before loan registration (${reg.id})`,
          affectedRecord: `${rep.id} & ${reg.id}`,
          financialYear: 'Not applicable',
          severity: 'critical',
          treatment: `Both original dates preserved as recorded (${rep.filedDate.iso} vs ${reg.filedDate.iso}). Flagged for manual verification against bank/MCA documents — never silently rewritten.`,
          originalPreserved: true,
          category: 'Chronological Conflict',
          rawSnippet: `${reg.id} (${reg.form}): ${reg.filedDate.iso} | ${rep.id} (${rep.form}): ${rep.filedDate.iso}`,
        });
      }
    }
  }

  // Step 8: Detect unusual Accounts filing timing (only compared to peer filings — never falsely claim statutory breach without due_date!)
  const accountsDates = accountsFilings
    .filter((a) => a.filedDate.iso && a.fyStartYear !== null && !a.isSuperseded)
    .map((a) => {
      const endYear = (a.fyStartYear ?? 0) + 1;
      const fyEndIso = `${endYear}-03-31`;
      return {
        filing: a,
        daysAfterFyEnd: daysBetweenIso(fyEndIso, a.filedDate.iso!),
      };
    });

  if (accountsDates.length >= 3) {
    const sortedDays = [...accountsDates].map((d) => d.daysAfterFyEnd).sort((a, b) => a - b);
    const medianDays = sortedDays[Math.floor(sortedDays.length / 2)];
    for (const entry of accountsDates) {
      if (entry.filing.dueDateIso) {
        if (entry.filing.filedDate.iso && entry.filing.filedDate.iso > entry.filing.dueDateIso) {
          const lateDays = daysBetweenIso(entry.filing.dueDateIso, entry.filing.filedDate.iso);
          dataQualityIssues.push({
            id: `dq-late-${entry.filing.id}`,
            issue: `Filed ${lateDays} days after supplied due date (${entry.filing.dueDateIso})`,
            affectedRecord: `${entry.filing.id} (${entry.filing.form})`,
            financialYear: entry.filing.financialYear ?? 'Not available',
            severity: 'attention',
            treatment: 'Calculated strictly from due_date field provided in the JSON.',
            originalPreserved: true,
            category: 'Filing Timing',
            rawSnippet: `filed="${entry.filing.filedDate.iso}", due_date="${entry.filing.dueDateIso}"`,
          });
        }
      } else if (entry.daysAfterFyEnd > medianDays + 45 && !entry.filing.isRevised) {
        const extra = entry.daysAfterFyEnd - medianDays;
        dataQualityIssues.push({
          id: `dq-timing-outlier-${entry.filing.id}`,
          issue: `Accounts filed ${extra} days later than typical filing window (filed ${entry.filing.filedDate.iso})`,
          affectedRecord: `${entry.filing.id} (${entry.filing.form})`,
          financialYear: entry.filing.financialYear ?? 'Not available',
          severity: 'informational',
          treatment: 'Not labelled legally late because the JSON does not include statutory due dates or extensions.',
          originalPreserved: true,
          category: 'Filing Timing',
          rawSnippet: `FY ${entry.filing.financialYear} filed ${entry.filing.filedDate.iso} (${entry.daysAfterFyEnd} days after 31 Mar)`,
        });
      }
    }
  }

  // Step 9: Report missing Annual Return filings where Accounts exist
  const annualReturnYears = new Set(
    uniqueFilings
      .filter((f) => f.category === 'Annual Return' && f.financialYear)
      .map((f) => f.financialYear!)
  );
  const missingAnnualReturnFys = completeFinancialYears
    .filter((fy) => !annualReturnYears.has(fy.financialYear))
    .map((fy) => fy.financialYear);

  if (annualReturnYears.size > 0 && missingAnnualReturnFys.length > 0) {
    dataQualityIssues.push({
      id: 'dq-missing-ar',
      issue: `Annual return filings absent for ${missingAnnualReturnFys.length} financial year(s)`,
      affectedRecord: 'Annual return records',
      financialYear: missingAnnualReturnFys.join(', '),
      severity: 'informational',
      treatment: 'Displayed only verified shareholder counts from years with filings; no counts carried forward silently.',
      originalPreserved: true,
      category: 'Missing Period',
      rawSnippet: `Present: ${Array.from(annualReturnYears).sort().join(', ')} | Absent: ${missingAnnualReturnFys.join(', ')}`,
    });
  }

  // Step 10: Check missing company master metadata
  const missingMasterFields: string[] = [];
  if (!cinOrLlpin) missingMasterFields.push('CIN/LLPIN');
  if (!currentStatus) missingMasterFields.push('Company status');
  if (!registeredState) missingMasterFields.push('Registered state');
  if (missingMasterFields.length > 0) {
    dataQualityIssues.push({
      id: 'dq-missing-master',
      issue: `Master metadata not included in JSON: ${missingMasterFields.join(', ')}`,
      affectedRecord: 'Top-level company object',
      financialYear: 'Not applicable',
      severity: 'informational',
      treatment: 'Displayed explicitly as "Not available" rather than fabricating identifiers or status.',
      originalPreserved: true,
      category: 'Missing Metadata',
      rawSnippet: JSON.stringify({ company: legalName ?? null, cin: cinOrLlpin ?? null, status: currentStatus ?? null, state: registeredState ?? null }),
    });
  }

  // Step 11: Directors ledger & company metadata
  const directorsMap = new Map<string, DirectorRecord>();
  const chronologicalUnique = [...uniqueFilings].sort(
    (a, b) => (a.filedDate.timestamp ?? Number.MAX_SAFE_INTEGER) - (b.filedDate.timestamp ?? Number.MAX_SAFE_INTEGER)
  );
  let initialCapitalInr: number | null = null;
  let totalEquityRaisedInr: number | null = null;
  let incorpFromFiling: string | null = null;

  for (const uf of chronologicalUnique) {
    if (uf.form.toLowerCase().includes('incorp')) {
      if (!incorpFromFiling && uf.filedDate.iso) incorpFromFiling = uf.filedDate.iso;
      if (uf.capitalInr !== null) initialCapitalInr = uf.capitalInr;
      if (uf.directors) {
        for (const name of uf.directors) {
          directorsMap.set(name, {
            name,
            status: 'Active (per filings)',
            appointedDate: uf.filedDate.iso,
            resignedDate: null,
            sourceIds: [uf.id],
          });
        }
      }
    }
    if (uf.raisedInr !== null) {
      totalEquityRaisedInr = (totalEquityRaisedInr ?? 0) + uf.raisedInr;
    }
    if (uf.category === 'Leadership' && uf.personName) {
      const lower = uf.form.toLowerCase();
      const existing = directorsMap.get(uf.personName);
      if (lower.includes('left') || lower.includes('resign')) {
        if (existing) {
          existing.status = 'Resigned';
          existing.resignedDate = uf.filedDate.iso;
          existing.sourceIds.push(uf.id);
        } else {
          directorsMap.set(uf.personName, {
            name: uf.personName,
            status: 'Resigned',
            appointedDate: null,
            resignedDate: uf.filedDate.iso,
            sourceIds: [uf.id],
          });
        }
      } else if (lower.includes('join') || lower.includes('appoint')) {
        directorsMap.set(uf.personName, {
          name: uf.personName,
          status: 'Active (per filings)',
          appointedDate: uf.filedDate.iso,
          resignedDate: null,
          sourceIds: existing ? [...existing.sourceIds, uf.id] : [uf.id],
        });
      }
    }
  }

  let latestShareholders: number | null = null;
  let latestShareholdersFy: string | null = null;
  const arSorted = uniqueFilings
    .filter((f) => f.category === 'Annual Return' && f.shareholders !== null)
    .sort((a, b) => (a.fyStartYear ?? 0) - (b.fyStartYear ?? 0));
  if (arSorted.length > 0) {
    const lastAr = arSorted[arSorted.length - 1];
    latestShareholders = lastAr.shareholders;
    latestShareholdersFy = lastAr.financialYear;
  }

  const datedFilings = uniqueFilings.filter((f) => f.filedDate.iso !== null);
  datedFilings.sort((a, b) => (b.filedDate.timestamp ?? 0) - (a.filedDate.timestamp ?? 0));
  const lastFiling = datedFilings[0] ?? null;

  const inferredType = fieldCompanyType
    ? { value: fieldCompanyType, source: 'field' as const }
    : inferCompanyType(legalName);

  const company: CompanyMetadata = {
    legalName,
    cinOrLlpin,
    incorporationDate: fieldIncorpDate ?? incorpFromFiling,
    incorporationSource: fieldIncorpDate ? 'field' : incorpFromFiling ? 'filing' : 'missing',
    companyType: inferredType.value,
    companyTypeSource: inferredType.source,
    currentStatus,
    registeredState,
    lastFilingDate: lastFiling ? lastFiling.filedDate.iso : null,
    lastFilingId: lastFiling ? lastFiling.id : null,
    datasetNote,
    initialCapitalInr,
    totalEquityRaisedInr,
    latestShareholders,
    latestShareholdersFy,
    directors: Array.from(directorsMap.values()),
  };

  // Step 12: Generate Findings ("What deserves your attention?")
  // 12a. Critical: Suspect unit mislabel (100% dynamically derived from prev/curr/next)
  const validWithRev = completeFinancialYears.filter((f) => !f.isMissing && f.revenueInr !== null && f.revenueInr > 0);
  for (let i = 0; i < validWithRev.length; i += 1) {
    const fy = validWithRev[i];
    if (!fy.hasSuspectUnit) continue;
    const prevFy = i > 0 ? validWithRev[i - 1] : null;
    const nextFy = i < validWithRev.length - 1 ? validWithRev[i + 1] : null;
    const dipPct = prevFy ? calculateGrowthPct(fy.revenueInr, prevFy.revenueInr) : null;
    const reboundPct = nextFy ? calculateGrowthPct(nextFy.revenueInr, fy.revenueInr) : null;

    const swingDesc =
      dipPct !== null && reboundPct !== null
        ? `a ${formatPercent(dipPct)} change followed by a ${formatPercent(reboundPct, { showPlus: true })} jump in FY ${nextFy!.financialYear}`
        : 'an abrupt scale shift relative to neighboring years';

    const evidenceParts: string[] = [];
    if (prevFy) {
      evidenceParts.push(
        `FY ${prevFy.financialYear}: ${formatCurrencyInr(prevFy.revenueInr, 'crores')} (${formatPercent(prevFy.profitMarginPct)} margin)`
      );
    }
    evidenceParts.push(
      `FY ${fy.financialYear}: ${formatRawAmount(
        fy.revenueInr !== null ? fy.revenueInr / 100_000 : null,
        fy.unitOriginal
      )} (${formatPercent(fy.profitMarginPct)} margin)`
    );
    if (nextFy) {
      evidenceParts.push(
        `FY ${nextFy.financialYear}: ${formatCurrencyInr(nextFy.revenueInr, 'crores')} (${formatPercent(nextFy.profitMarginPct)} margin)`
      );
    }

    findings.push({
      id: `finding-suspect-${fy.filingId}`,
      title: `Possible unit mistake in FY ${fy.financialYear} Accounts (${fy.unitRaw} vs crores)`,
      severity: 'critical',
      kind: 'data-quality',
      whatHappened: `Filing ${fy.filingId} reports FY ${fy.financialYear} revenue as ${formatRawAmount(
        fy.revenueInr !== null ? fy.revenueInr / 100_000 : null,
        'lakhs'
      )} and profit as ${formatRawAmount(
        fy.profitInr !== null ? fy.profitInr / 100_000 : null,
        'lakhs'
      )}. Read literally, that looks like ${swingDesc} — even though profit margin held at ${formatPercent(
        fy.profitMarginPct
      )}.`,
      whyItMatters:
        'A single mislabelled unit makes automated growth ratios, credit checks, and valuation trends completely misleading. This looks like a data-entry unit error rather than an actual business collapse.',
      evidence: `${evidenceParts.join(' · ')} — source ${fy.filingId}.`,
      howHandled: `Original figure is preserved untouched. By default, FY ${fy.financialYear} is held out of YoY growth calculations and clearly marked on the charts. You can switch to view the literal value or test reading it as crores.`,
      affectedYears: [fy.financialYear],
      affectedFilingIds: [fy.filingId],
    });
  }

  // 12b. Critical: Missing financial years
  if (missingFinancialYears.length > 0) {
    findings.push({
      id: 'finding-missing-fy',
      title: `Missing Accounts filing${missingFinancialYears.length > 1 ? 's' : ''} for FY ${missingFinancialYears.join(', ')}`,
      severity: 'critical',
      kind: 'data-quality',
      whatHappened: `No financial statement (Accounts) record is present for FY ${missingFinancialYears.join(', ')} between otherwise continuous yearly filings.`,
      whyItMatters:
        'A missing year breaks consecutive revenue tracking and may reflect either an incomplete data extract or an unfiled return that needs verification on MCA.',
      evidence: `Accounts filings jump over FY ${missingFinancialYears.join(', ')} with zero matching entries in the supplied JSON.`,
      howHandled:
        'The gap is shown openly on the chart and timeline instead of plotting zero. Neighboring comparisons explicitly label multi-year spans.',
      affectedYears: missingFinancialYears,
      affectedFilingIds: [],
    });
  }

  // 12c. Critical: Chronological loan conflict
  for (const dq of dataQualityIssues.filter((d) => d.category === 'Chronological Conflict')) {
    findings.push({
      id: `finding-${dq.id}`,
      title: 'Loan repayment dated before loan registration',
      severity: 'critical',
      kind: 'data-quality',
      whatHappened: `${dq.issue}.`,
      whyItMatters:
        'A loan cannot ordinarily be repaid months before it is registered. This points to a date-entry error in the record (such as an incorrect year) and should be checked against the original charge documents.',
      evidence: dq.rawSnippet,
      howHandled:
        'Both original dates are preserved verbatim in the register and marked as a date conflict. No date has been guessed or overwritten.',
      affectedYears: [],
      affectedFilingIds: dq.affectedRecord.split('&').map((s) => s.trim()),
    });
  }

  // 12d. Attention: Loss-making years (genuine company events!)
  const lossYears = completeFinancialYears.filter((f) => !f.isMissing && f.profitInr !== null && f.profitInr < 0);
  if (lossYears.length > 0) {
    const lossList = lossYears.map(
      (l) => `FY ${l.financialYear} (${formatCurrencyInr(l.profitInr, 'lakhs')}, ${formatPercent(l.profitMarginPct)} margin)`
    );
    const recoveredLater =
      completeFinancialYears.filter((f) => !f.isMissing && !f.hasSuspectUnit).slice(-1)[0]?.profitInr ?? 0;
    findings.push({
      id: 'finding-loss-years',
      title: `${lossYears.length === 1 ? 'Net loss recorded in 1 financial year' : `Net losses recorded in ${lossYears.length} financial years`}`,
      severity: 'attention',
      kind: 'company-event',
      whatHappened: `The company reported negative net profit in ${lossList.join(' and ')}.`,
      whyItMatters:
        lossYears.length > 1
          ? 'Early-stage losses can be normal during ramp-up, while a later loss during stable revenue signals cost pressure, one-off charges, or external disruption.'
          : 'Negative earnings reduce reserves and merit checking operating expenses and cash flow context.',
      evidence: lossYears.map((l) => `${l.filingId} (FY ${l.financialYear}): rev ${formatCurrencyInr(l.revenueInr, 'lakhs')}, profit ${formatCurrencyInr(l.profitInr, 'lakhs')}`).join(' · '),
      howHandled:
        recoveredLater > 0
          ? 'Plotted below the zero axis accurately. Subsequent years returned to profitability.'
          : 'Plotted below the zero axis accurately without clamping to zero.',
      affectedYears: lossYears.map((l) => l.financialYear),
      affectedFilingIds: lossYears.map((l) => l.filingId),
    });
  }

  // 12e. Attention: Duplicate filings (dynamically describes date format difference)
  if (duplicateCount > 0) {
    const dupRows = normalizedFilings.filter((f) => f.isDuplicate);
    const hasDiffDateFormat = dupRows.some((d) => {
      const orig = normalizedFilings[d.duplicateOfIndex ?? 0];
      return orig && orig.filedRaw !== d.filedRaw;
    });
    findings.push({
      id: 'finding-duplicates',
      title: `${duplicateCount} duplicate filing entr${duplicateCount === 1 ? 'y' : 'ies'} detected and merged`,
      severity: 'attention',
      kind: 'data-quality',
      whatHappened: `${
        dupRows.length === 1
          ? `Filing ${dupRows[0].id} appears twice in the JSON with identical figures${
              hasDiffDateFormat ? ' and the same underlying date formatted differently' : ''
            }.`
          : `${duplicateCount} duplicate entries (${Array.from(new Set(dupRows.map((d) => d.id))).slice(0, 4).join(', ')}) repeat earlier records with matching core values.`
      }`,
      whyItMatters:
        'Counting duplicate records would distort filing counts, show repeated timeline events, or risk double-counting totals.',
      evidence: dupRows
        .map((d) => {
          const orig = normalizedFilings[d.duplicateOfIndex ?? 0];
          return `${d.id}: row #${(d.duplicateOfIndex ?? 0) + 1} (${orig.filedRaw}) & row #${d.index + 1} (${d.filedRaw})`;
        })
        .join(' · '),
      howHandled:
        'Deduplicated in the timeline and financial calculations. Both raw rows remain visible in the Filings Register for auditability.',
      affectedYears: dupRows.map((d) => d.financialYear).filter((v): v is string => Boolean(v)),
      affectedFilingIds: dupRows.map((d) => d.id),
    });
  }

  // 12e-2. Attention: Consecutive revenue decline or continuous losses (genuine business events)
  const cleanTrend = completeFinancialYears.filter(
    (f) => !f.isMissing && !f.hasSuspectUnit && f.revenueInr !== null
  );
  let declineStreak = 0;
  let maxDeclineStreak = 0;
  let declineYears: string[] = [];
  let bestDeclineYears: string[] = [];
  for (let i = 1; i < cleanTrend.length; i += 1) {
    if (
      cleanTrend[i].revenueInr !== null &&
      cleanTrend[i - 1].revenueInr !== null &&
      cleanTrend[i].revenueInr! < cleanTrend[i - 1].revenueInr!
    ) {
      if (declineStreak === 0) declineYears = [cleanTrend[i - 1].financialYear];
      declineStreak += 1;
      declineYears.push(cleanTrend[i].financialYear);
      if (declineStreak > maxDeclineStreak) {
        maxDeclineStreak = declineStreak;
        bestDeclineYears = [...declineYears];
      }
    } else {
      declineStreak = 0;
      declineYears = [];
    }
  }
  if (maxDeclineStreak >= 2) {
    findings.push({
      id: 'finding-consecutive-decline',
      title: `Revenue declined for ${maxDeclineStreak} consecutive periods`,
      severity: 'attention',
      kind: 'company-event',
      whatHappened: `Annual revenue fell sequentially across FY ${bestDeclineYears.join(' → ')}.`,
      whyItMatters:
        'Multi-year revenue contraction can indicate demand pressure, customer loss, or a strategic business shift.',
      evidence: bestDeclineYears
        .map((fyLabel) => {
          const r = cleanTrend.find((x) => x.financialYear === fyLabel);
          return r ? `FY ${fyLabel}: ${formatCurrencyInr(r.revenueInr, 'lakhs')}` : fyLabel;
        })
        .join(' · '),
      howHandled: 'Calculated strictly across valid, non-suspect financial years.',
      affectedYears: bestDeclineYears,
      affectedFilingIds: bestDeclineYears
        .map((fyLabel) => cleanTrend.find((x) => x.financialYear === fyLabel)?.filingId ?? '')
        .filter(Boolean),
    });
  }

  let lossStreak = 0;
  let maxLossStreak = 0;
  let currLossYears: string[] = [];
  let bestLossYears: string[] = [];
  for (const r of cleanTrend) {
    if (r.profitInr !== null && r.profitInr < 0) {
      lossStreak += 1;
      currLossYears.push(r.financialYear);
      if (lossStreak > maxLossStreak) {
        maxLossStreak = lossStreak;
        bestLossYears = [...currLossYears];
      }
    } else {
      lossStreak = 0;
      currLossYears = [];
    }
  }
  if (maxLossStreak >= 2) {
    findings.push({
      id: 'finding-continuous-losses',
      title: `Continuous net losses for ${maxLossStreak} consecutive years`,
      severity: 'critical',
      kind: 'company-event',
      whatHappened: `Net profit remained negative in consecutive years: FY ${bestLossYears.join(', ')}.`,
      whyItMatters:
        'Sustained losses erode equity reserves and may require external funding or cost restructuring.',
      evidence: bestLossYears
        .map((fyLabel) => {
          const r = cleanTrend.find((x) => x.financialYear === fyLabel);
          return r ? `FY ${fyLabel}: ${formatCurrencyInr(r.profitInr, 'lakhs')}` : fyLabel;
        })
        .join(' · '),
      howHandled: 'Displayed below the zero axis in the profit/loss chart.',
      affectedYears: bestLossYears,
      affectedFilingIds: bestLossYears
        .map((fyLabel) => cleanTrend.find((x) => x.financialYear === fyLabel)?.filingId ?? '')
        .filter(Boolean),
    });
  }

  // 12f. Informational: Revised accounts (dynamic delta direction)
  const revisedYears = completeFinancialYears.filter((f) => f.supersededId !== null);
  if (revisedYears.length > 0) {
    for (const ry of revisedYears) {
      const revDelta =
        ry.revenueInr !== null && ry.supersededRevenueInr !== null
          ? ry.revenueInr - ry.supersededRevenueInr
          : null;
      const profDelta =
        ry.profitInr !== null && ry.supersededProfitInr !== null
          ? ry.profitInr - ry.supersededProfitInr
          : null;
      const revDir =
        revDelta === null ? 'differ from' : revDelta > 0 ? 'understate' : revDelta < 0 ? 'overstate' : 'match';
      const profDir =
        profDelta === null ? 'differ from' : profDelta > 0 ? 'understate' : profDelta < 0 ? 'overstate' : 'match';
      const impactText =
        revDelta !== null && profDelta !== null
          ? `Using the original filing instead of the revision would ${revDir} revenue by ${formatCurrencyInr(
              Math.abs(revDelta),
              'lakhs'
            )} and ${profDir} net profit by ${formatCurrencyInr(Math.abs(profDelta), 'lakhs')}.`
          : 'Using the original filing instead of the revision would misstate the finalized figures for that financial year.';

      findings.push({
        id: `finding-revised-${ry.filingId}`,
        title: `Revised financial statements filed for FY ${ry.financialYear}`,
        severity: 'informational',
        kind: 'company-event',
        whatHappened: `Two different Accounts filings exist for FY ${ry.financialYear}. ${ry.filingId} (marked Revised) replaced earlier filing ${ry.supersededId}.`,
        whyItMatters: impactText,
        evidence: `${ry.supersededId}: rev ${formatCurrencyInr(ry.supersededRevenueInr, 'lakhs')}, profit ${formatCurrencyInr(ry.supersededProfitInr, 'lakhs')} → ${ry.filingId}: rev ${formatCurrencyInr(ry.revenueInr, 'lakhs')}, profit ${formatCurrencyInr(ry.profitInr, 'lakhs')}.`,
        howHandled: `Charts and KPI calculations use ${ry.filingId} (Revised); ${ry.supersededId} is kept in the register with status Superseded.`,
        affectedYears: [ry.financialYear],
        affectedFilingIds: [ry.supersededId!, ry.filingId],
      });
    }
  }

  // 12g. Informational: Leadership change
  const dirEvents = chronologicalUnique.filter((f) => f.category === 'Leadership');
  if (dirEvents.length > 0) {
    const names = dirEvents.map((e) => `${e.form}: ${e.personName ?? 'Unknown'} (${formatDateReadable(e.filedDate.iso)})`);
    findings.push({
      id: 'finding-board-change',
      title: 'Board director transition recorded',
      severity: 'informational',
      kind: 'company-event',
      whatHappened: `Leadership filings show director turnover: ${names.join('; ')}.`,
      whyItMatters:
        'Board changes can accompany a change in operational leadership, investor involvement, or governance oversight.',
      evidence: dirEvents.map((e) => `${e.id} (${e.filedDate.iso})`).join(' · '),
      howHandled: 'Reflected in the timeline and derived directors summary. Note: full DIN history is not present in the JSON.',
      affectedYears: [],
      affectedFilingIds: dirEvents.map((e) => e.id),
    });
  }

  // 12h. Informational: Shareholder expansion
  if (arSorted.length >= 2) {
    const firstAr = arSorted[0];
    const lastAr = arSorted[arSorted.length - 1];
    if (
      firstAr.shareholders !== null &&
      lastAr.shareholders !== null &&
      lastAr.shareholders !== firstAr.shareholders
    ) {
      findings.push({
        id: 'finding-shareholders',
        title: `Shareholder count grew from ${firstAr.shareholders} to ${lastAr.shareholders}`,
        severity: 'informational',
        kind: 'company-event',
        whatHappened: `Annual returns show shareholders moving from ${firstAr.shareholders} (FY ${firstAr.financialYear}) to ${lastAr.shareholders} (FY ${lastAr.financialYear}).`,
        whyItMatters:
          'Wider shareholding typically reflects equity allotments or outside investor participation, matching the share allotment activity if present.',
        evidence: `${firstAr.id}: ${firstAr.shareholders} shareholders · ${lastAr.id}: ${lastAr.shareholders} shareholders.`,
        howHandled: 'Reported strictly for years with Annual return filings; intermediate years are not assumed.',
        affectedYears: [firstAr.financialYear, lastAr.financialYear].filter((v): v is string => Boolean(v)),
        affectedFilingIds: [firstAr.id, lastAr.id],
      });
    }
  }

  // 12i. Informational: Mixed units (dynamic list)
  if (unitsUsed.size > 1) {
    const unitList = Array.from(unitsUsed);
    findings.push({
      id: 'finding-mixed-units',
      title: `Accounts reported in ${unitList.length} different units (${unitList.join(', ')})`,
      severity: 'informational',
      kind: 'data-quality',
      whatHappened: `The JSON switches between ${unitList.join(', ')} across financial years.`,
      whyItMatters: 'Plotting raw numbers directly without unit conversion would make smaller-unit years look artificially huge.',
      evidence: accountsFilings
        .filter((a) => !a.isSuperseded && a.financialYear)
        .map((a) => `${a.financialYear}: ${a.unitRaw ?? 'none'}`)
        .join(' · '),
      howHandled: 'Converted every figure to exact INR internally before rendering charts in a single consistent unit.',
      affectedYears: accountsFilings.map((a) => a.financialYear).filter((v): v is string => Boolean(v)),
      affectedFilingIds: accountsFilings.map((a) => a.id),
    });
  }

  // 12j. Attention: Explicitly late filings (strictly when due_date is supplied)
  const lateFilings = dataQualityIssues.filter(
    (d) => d.category === 'Filing Timing' && d.severity === 'attention'
  );
  if (lateFilings.length > 0) {
    findings.push({
      id: 'finding-explicit-late-filings',
      title: `${lateFilings.length} filing${lateFilings.length === 1 ? '' : 's'} submitted after supplied due date`,
      severity: 'attention',
      kind: 'data-quality',
      whatHappened: lateFilings.map((l) => `${l.affectedRecord}: ${l.issue}`).join('; '),
      whyItMatters: 'Late submissions relative to declared due dates may involve extensions or additional filing fees.',
      evidence: lateFilings.map((l) => l.rawSnippet).join(' · '),
      howHandled: 'Computed strictly from the due_date field provided in the JSON.',
      affectedYears: lateFilings.map((l) => l.financialYear),
      affectedFilingIds: lateFilings.map((l) => l.affectedRecord.split(' ')[0]),
    });
  }

  // Step 13: Build Chronological Timeline grouped by calendar year
  const timelineEvents: TimelineEvent[] = [];

  for (const uf of uniqueFilings) {
    const year = uf.filedDate.year;
    const metaNotes: string[] = [];
    const flagNotes: string[] = [];
    let title = uf.form;
    let explanation = uf.description;
    let severity: TimelineEvent['severity'] = null;

    if (uf.form.toLowerCase().includes('incorp')) {
      title = 'Company incorporated';
      explanation = `Started operations${
        uf.capitalInr !== null ? ` with ${formatExactRupees(uf.capitalInr)} paid-up capital` : ''
      }${uf.directors?.length ? ` and founding directors ${uf.directors.join(' & ')}` : ''}.`;
    } else if (uf.category === 'Financials') {
      const fyLabel = uf.financialYear ? `FY ${uf.financialYear}` : 'Unspecified FY';
      if (uf.isSuperseded) {
        title = `${fyLabel} Accounts (Original)`;
        metaNotes.push(`Superseded by ${uf.supersededById}`);
        severity = 'informational';
      } else if (uf.isRevised) {
        title = `${fyLabel} Accounts (Revised)`;
        metaNotes.push('Revised filing');
      } else {
        title = `${fyLabel} Accounts filed`;
      }

      if (uf.hasSuspectUnit) {
        severity = 'critical';
        flagNotes.push(`Suspect unit: ${uf.unitRaw}`);
        explanation = `Reported ${formatRawAmount(uf.revenueRaw, uf.unitNormalized)} revenue and ${formatRawAmount(
          uf.profitRaw,
          uf.unitNormalized
        )} profit. Margin is ${formatPercent(
          calculateProfitMarginPct(uf.profitInr, uf.revenueInr)
        )}, consistent with neighboring years in crores — flagged as a likely unit mislabel.`;
      } else {
        const revStr = formatCurrencyInr(uf.revenueInr, 'lakhs', { compact: true });
        const profStr = formatCurrencyInr(uf.profitInr, 'lakhs', { compact: true });
        const margin = calculateProfitMarginPct(uf.profitInr, uf.revenueInr);
        explanation = `Revenue ${revStr} · Net ${
          uf.profitInr !== null && uf.profitInr < 0 ? 'loss' : 'profit'
        } ${profStr}${margin !== null ? ` (${formatPercent(margin)} margin)` : ''}.`;
        if (uf.unitRaw) metaNotes.push(`Reported in ${uf.unitRaw}`);
        if (uf.profitInr !== null && uf.profitInr < 0) severity = 'attention';
      }

      const hadDup = normalizedFilings.some((n) => n.isDuplicate && n.duplicateOfIndex === uf.index);
      if (hadDup) {
        flagNotes.push('Duplicate merged');
      }
      if (uf.filedDate.format === 'dmy-slash' || uf.filedDate.format === 'dmy-dash') {
        metaNotes.push(`Date normalized from ${uf.filedRaw}`);
      }
    } else if (uf.category === 'Annual Return') {
      title = `FY ${uf.financialYear ?? '—'} Annual return`;
      explanation =
        uf.shareholders !== null
          ? `Confirmed ${uf.shareholders} shareholder${uf.shareholders === 1 ? '' : 's'} on record.`
          : 'Annual corporate return filed.';
    } else if (uf.form.toLowerCase().includes('allot')) {
      title = 'Equity share allotment';
      const perShare =
        uf.raisedInr !== null && uf.shares !== null && uf.shares > 0
          ? ` (₹${Math.round(uf.raisedInr / uf.shares).toLocaleString('en-IN')}/share)`
          : '';
      explanation = `Allotted ${
        uf.shares !== null ? uf.shares.toLocaleString('en-IN') : '—'
      } shares${uf.raisedInr !== null ? `, raising ${formatCurrencyInr(uf.raisedInr, 'lakhs', { compact: true })}${perShare}` : ''}.`;
    } else if (uf.form.toLowerCase().includes('loan repaid')) {
      title = 'Loan repayment recorded';
      const hasConflict = uf.issues.some((i) => i.includes('before loan registration'));
      if (hasConflict) {
        severity = 'critical';
        flagNotes.push('Date conflict');
      }
      explanation = `${
        uf.amountInr !== null ? formatCurrencyInr(uf.amountInr, 'crores') : 'Amount not available'
      }${uf.lender ? ` to ${uf.lender}` : ''}.${
        hasConflict ? ' Note: dated earlier than the loan registration filing — flagged for verification.' : ''
      }`;
    } else if (uf.form.toLowerCase().includes('loan')) {
      title = 'Loan / charge registered';
      explanation = `${
        uf.amountInr !== null ? formatCurrencyInr(uf.amountInr, 'crores') : 'Amount not available'
      }${uf.lender ? ` with ${uf.lender}` : ''}.`;
    } else if (uf.form.toLowerCase().includes('director left')) {
      title = `Director departed: ${uf.personName ?? 'Not available'}`;
      explanation = `${uf.personName ?? 'Director'} stepped down from the board.`;
    } else if (uf.form.toLowerCase().includes('director join')) {
      title = `Director appointed: ${uf.personName ?? 'Not available'}`;
      explanation = `${uf.personName ?? 'Director'} joined the board.`;
    }

    timelineEvents.push({
      key: `tl-${uf.index}-${uf.id}`,
      filingId: uf.id,
      calendarYear: year,
      sortTimestamp: uf.filedDate.timestamp ?? Number.MAX_SAFE_INTEGER,
      dateLabel: uf.filedDate.iso ? formatDateReadable(uf.filedDate.iso) : uf.filedRaw || 'Date unavailable',
      filedIso: uf.filedDate.iso,
      financialYear: uf.financialYear,
      title,
      explanation,
      form: uf.formCode ? `${uf.form} (${uf.formCode})` : uf.form,
      category: uf.category,
      metaNotes,
      flagNotes,
      severity,
      rawFilingIndex: uf.index,
    });
  }

  // Insert visible missing-FY gap markers inside the timeline
  for (const missFy of missingFinancialYears) {
    const startYear = Number(missFy.slice(0, 4));
    const approxYear = Number.isFinite(startYear) ? startYear + 1 : null;
    timelineEvents.push({
      key: `tl-gap-${missFy}`,
      filingId: '—',
      calendarYear: approxYear,
      sortTimestamp: approxYear ? Date.UTC(approxYear, 9, 1) : Number.MAX_SAFE_INTEGER,
      dateLabel: `FY ${missFy}`,
      filedIso: null,
      financialYear: missFy,
      title: `Missing Accounts filing (FY ${missFy})`,
      explanation: `No financial statements or annual return appear in the dataset for FY ${missFy}. Not filled with zero.`,
      form: 'Gap in filings',
      category: 'Financials',
      metaNotes: [],
      flagNotes: ['Missing period'],
      severity: 'critical',
      rawFilingIndex: -1,
      isGapPlaceholder: true,
    });
  }

  timelineEvents.sort(
    (a, b) => a.sortTimestamp - b.sortTimestamp || a.rawFilingIndex - b.rawFilingIndex
  );

  const groupedByYear = new Map<string, TimelineEvent[]>();
  for (const ev of timelineEvents) {
    const key = ev.calendarYear !== null ? String(ev.calendarYear) : 'Undated';
    const arr = groupedByYear.get(key) ?? [];
    arr.push(ev);
    groupedByYear.set(key, arr);
  }

  const timelineByYear: TimelineYearGroup[] = Array.from(groupedByYear.entries())
    .sort(([a], [b]) => {
      if (a === 'Undated') return 1;
      if (b === 'Undated') return -1;
      return Number(a) - Number(b);
    })
    .map(([year, events]) => ({ year, events }));

  // Step 14: Deterministic, strictly fact-grounded executive summary
  const validNonSuspect = completeFinancialYears.filter(
    (f) => !f.isMissing && !f.hasSuspectUnit && f.revenueInr !== null
  );
  const summaryParagraphs: string[] = [];
  if (normalizedFilings.length === 0) {
    summaryParagraphs.push(
      `No filing records were found for ${legalName ?? 'this company'}. Upload a complete JSON dataset to generate the financial story and timeline.`
    );
  } else if (validNonSuspect.length >= 2) {
    const firstFy = validNonSuspect[0];
    const lastFy = validNonSuspect[validNonSuspect.length - 1];
    const incText = company.incorporationDate
      ? `Incorporated on ${formatDateReadable(company.incorporationDate)}`
      : 'Based on the supplied filings';
    const growthFromStart =
      firstFy.revenueInr && firstFy.revenueInr > 0 && lastFy.revenueInr !== null
        ? Math.round(lastFy.revenueInr / firstFy.revenueInr)
        : null;

    summaryParagraphs.push(
      `${incText}, ${legalName ?? 'this company'} grew revenue from ${formatCurrencyInr(
        firstFy.revenueInr,
        'lakhs',
        { compact: true }
      )} in FY ${firstFy.financialYear} to ${formatCurrencyInr(
        lastFy.revenueInr,
        'crores'
      )} in FY ${lastFy.financialYear}${
        growthFromStart && growthFromStart >= 2 ? ` (about ${growthFromStart}× over the period)` : ''
      }, turning from ${
        firstFy.profitInr !== null && firstFy.profitInr < 0
          ? `a ${formatCurrencyInr(Math.abs(firstFy.profitInr), 'lakhs')} loss`
          : formatCurrencyInr(firstFy.profitInr, 'lakhs')
      } to a ${formatCurrencyInr(lastFy.profitInr, 'crores')} net profit (${formatPercent(
        lastFy.profitMarginPct
      )} margin).`
    );

    const caveats: string[] = [];
    if (missingFinancialYears.length > 0) {
      caveats.push(`FY ${missingFinancialYears.join(', ')} accounts are missing`);
    }
    if (suspectUnitCount > 0) {
      const sFy = completeFinancialYears.filter((f) => f.hasSuspectUnit).map((f) => f.financialYear);
      caveats.push(`FY ${sFy.join(', ')} appears to be mislabelled in lakhs instead of crores`);
    }
    if (dataQualityIssues.some((d) => d.category === 'Chronological Conflict')) {
      caveats.push('one loan repayment is dated before its registration');
    }
    if (duplicateCount > 0) {
      caveats.push(
        `${duplicateCount} duplicate filing${duplicateCount === 1 ? ' was' : 's were'} merged`
      );
    }
    if (caveats.length > 0) {
      summaryParagraphs.push(
        `Before drawing conclusions, review ${caveats.length} data flag${caveats.length === 1 ? '' : 's'}: ${caveats.join('; ')}. Every original record is preserved intact.`
      );
    }
  } else if (validNonSuspect.length === 1) {
    const only = validNonSuspect[0];
    summaryParagraphs.push(
      `Only one financial year (FY ${only.financialYear}) is available in the supplied records, reporting revenue of ${formatCurrencyInr(
        only.revenueInr,
        'lakhs'
      )} and net ${only.profitInr !== null && only.profitInr < 0 ? 'loss' : 'profit'} of ${formatCurrencyInr(
        only.profitInr,
        'lakhs'
      )}. Multi-year growth cannot be calculated until additional Accounts filings are available.`
    );
  } else {
    summaryParagraphs.push(
      `This dataset contains ${uniqueFilings.length} unique corporate filing${
        uniqueFilings.length === 1 ? '' : 's'
      } for ${legalName ?? 'this company'}, but no Accounts filings with revenue or profit figures. Master details and timeline events are displayed where available.`
    );
  }

  const assumptions = [
    'Missing financial years and null fields are never replaced with zero.',
    'Percentage growth uses ((Current − Previous) ÷ |Previous|) × 100 and is skipped whenever the previous value is zero or missing.',
    'Profit margin uses (Net Profit ÷ Revenue) × 100 and is only computed when revenue is non-zero.',
    'Because the JSON does not include a separate expenses field, implied expenses are derived as Revenue − Net Profit and labelled as derived.',
    'All monetary values are normalized internally to exact INR using each filing’s declared unit (1 lakh = ₹1,00,000; 1 crore = ₹1,00,00,000).',
    'Non-ISO dates formatted as DD/MM/YYYY are normalized to YYYY-MM-DD (Indian date convention) while preserving the original string.',
    'Statutory late-filing flags are only asserted when an explicit due_date field is supplied in the JSON.',
    'Indian financial years run 1 April to 31 March and are tracked separately from filing calendar years.',
  ];

  const categoriesPresent = Array.from(new Set(normalizedFilings.map((f) => f.category))).sort();

  const severityRank: Record<string, number> = { critical: 0, attention: 1, informational: 2 };
  findings.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  dataQualityIssues.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  if (normalizedFilings.length === 0) {
    dataWarnings.push('The filings array is empty. No financial metrics or timeline events can be displayed.');
  } else if (completeFinancialYears.filter((f) => !f.isMissing).length === 0) {
    dataWarnings.push('No financial statement (Accounts) filings were found in this dataset.');
  }

  return {
    ok: true,
    story: {
      company,
      rawJsonString,
      rawFilingCount: rawArray.length,
      uniqueFilingCount: uniqueFilings.length,
      duplicateCount,
      revisedSupersededCount,
      suspectUnitCount,
      missingFinancialYears,
      availableFinancialYears: Array.from(
        new Set(normalizedFilings.map((f) => f.financialYear).filter((v): v is string => Boolean(v)))
      ).sort(),
      allCategories: categoriesPresent,
      filings: normalizedFilings,
      financialYears: completeFinancialYears,
      timelineByYear,
      findings,
      dataQualityIssues,
      assumptions,
      executiveSummary: summaryParagraphs,
      dataWarnings,
      processedAtIso: new Date().toISOString(),
    },
  };
}

export function buildFinancialSummaryCsv(
  story: ProcessedCompanyStory,
  mode: DataTreatmentMode
): string {
  const metrics = computeMetricsForMode(story.financialYears, mode);
  const headers = [
    'Financial Year',
    'Filing ID',
    'Filed Date',
    'Original Unit',
    'Revenue (INR)',
    'Net Profit (INR)',
    'Implied Expenses (INR)',
    'Expenses Source',
    'Profit Margin (%)',
    'Revenue Growth (%)',
    'Comparison Basis',
    'Flags',
  ];

  const rows = metrics.map((m) => {
    const flags: string[] = [];
    if (m.isMissing) flags.push('Missing');
    if (m.isRevised) flags.push('Revised');
    if (m.hasDuplicate) flags.push('Duplicate merged');
    if (m.hasSuspectUnit) flags.push('Suspect unit');
    if (m.isHypotheticalAdjustment) flags.push('Viewed as crores*');

    return [
      m.financialYear,
      m.filingId,
      m.filedIso ?? '',
      m.unitOriginal ?? '',
      m.revenueInr !== null ? String(Math.round(m.revenueInr)) : '',
      m.profitInr !== null ? String(Math.round(m.profitInr)) : '',
      m.expensesInr !== null ? String(Math.round(m.expensesInr)) : '',
      m.expensesSource ?? '',
      m.profitMarginPct !== null ? m.profitMarginPct.toFixed(2) : '',
      m.revenueGrowthPct !== null ? m.revenueGrowthPct.toFixed(2) : '',
      m.comparisonNote ?? '',
      flags.join('; '),
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function buildProcessedExportJson(
  story: ProcessedCompanyStory,
  mode: DataTreatmentMode
): string {
  const metrics = computeMetricsForMode(story.financialYears, mode);
  return JSON.stringify(
    {
      exported_by: 'FileSure — Company Story',
      exported_at: new Date().toISOString(),
      treatment_mode: mode,
      company: story.company,
      summary: {
        raw_filing_count: story.rawFilingCount,
        unique_filing_count: story.uniqueFilingCount,
        duplicates_merged: story.duplicateCount,
        superseded_revisions: story.revisedSupersededCount,
        suspect_unit_records: story.suspectUnitCount,
        missing_financial_years: story.missingFinancialYears,
      },
      financials: metrics,
      findings: story.findings,
      data_quality_issues: story.dataQualityIssues,
      assumptions: story.assumptions,
    },
    null,
    2
  );
}
