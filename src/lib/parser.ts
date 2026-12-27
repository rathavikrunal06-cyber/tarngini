import type {
  DisplayUnit,
  FilingCategory,
  MonetaryUnit,
  ParsedDate,
} from '../types/filings';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function pickFirstString(
  obj: Record<string, unknown>,
  keys: string[]
): string | null {
  for (const key of keys) {
    const v = asNonEmptyString(obj[key]);
    if (v !== null) return v;
  }
  return null;
}

export function pickFirstNumber(
  obj: Record<string, unknown>,
  keys: string[]
): number | null {
  for (const key of keys) {
    const v = asFiniteNumber(obj[key]);
    if (v !== null) return v;
  }
  return null;
}

function buildValidDate(
  year: number,
  month: number,
  day: number,
  raw: string,
  format: ParsedDate['format']
): ParsedDate {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1850 || year > 2100) {
    return { iso: null, raw, format: 'invalid', year: null, month: null, day: null, timestamp: null };
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return { iso: null, raw, format: 'invalid', year: null, month: null, day: null, timestamp: null };
  }
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { iso, raw, format, year, month, day, timestamp: dt.getTime() };
}

export function parseFilingDate(value: unknown): ParsedDate {
  const raw = asNonEmptyString(value);
  if (!raw) {
    return { iso: null, raw: '', format: 'missing', year: null, month: null, day: null, timestamp: null };
  }

  // Strict ISO YYYY-MM-DD (optionally with time suffix)
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (isoMatch) {
    return buildValidDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
      raw,
      'iso'
    );
  }

  // DD/MM/YYYY
  const dmySlash = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmySlash) {
    return buildValidDate(
      Number(dmySlash[3]),
      Number(dmySlash[2]),
      Number(dmySlash[1]),
      raw,
      'dmy-slash'
    );
  }

  // DD-MM-YYYY
  const dmyDash = raw.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (dmyDash) {
    return buildValidDate(
      Number(dmyDash[3]),
      Number(dmyDash[2]),
      Number(dmyDash[1]),
      raw,
      'dmy-dash'
    );
  }

  // Fallback JS date parse (marked as 'other')
  const parsedMs = Date.parse(raw);
  if (Number.isFinite(parsedMs)) {
    const dt = new Date(parsedMs);
    return buildValidDate(
      dt.getUTCFullYear(),
      dt.getUTCMonth() + 1,
      dt.getUTCDate(),
      raw,
      'other'
    );
  }

  return { iso: null, raw, format: 'invalid', year: null, month: null, day: null, timestamp: null };
}

export function formatDateReadable(iso: string | null): string {
  if (!iso) return 'Not available';
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return iso;
  return `${day} ${MONTH_NAMES[monthIdx]} ${year}`;
}

export function normalizeFinancialYear(value: unknown): {
  label: string | null;
  startYear: number | null;
} {
  const raw = asNonEmptyString(value);
  if (!raw) return { label: null, startYear: null };

  // Matches "2016-17", "2016-2017", "FY 2016-17", "FY2016-17"
  const match = raw.match(/^(?:FY\s*)?(\d{4})\s*[-–/]\s*(\d{2,4})$/i);
  if (match) {
    const startYear = Number(match[1]);
    const endPart = match[2];
    const endTwo = endPart.length === 4 ? endPart.slice(-2) : endPart.padStart(2, '0');
    const expectedEndTwo = String((startYear + 1) % 100).padStart(2, '0');
    if (endTwo === expectedEndTwo) {
      return { label: `${startYear}-${endTwo}`, startYear };
    }
    return { label: raw, startYear: null };
  }

  return { label: raw, startYear: null };
}

export function makeFinancialYearLabel(startYear: number): string {
  const endTwo = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endTwo}`;
}

export function normalizeMonetaryUnit(value: unknown): MonetaryUnit | null {
  const raw = asNonEmptyString(value);
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (['rupee', 'rupees', 'inr', 'rs', 'rs.', '₹'].includes(lower)) return 'rupees';
  if (['lakh', 'lakhs', 'lac', 'lacs', 'l'].includes(lower)) return 'lakhs';
  if (['crore', 'crores', 'cr', 'cr.'].includes(lower)) return 'crores';
  return null;
}

export function toInr(value: number | null, unit: MonetaryUnit | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  if (unit === 'rupees' || unit === null) return value;
  if (unit === 'lakhs') return value * 100_000;
  if (unit === 'crores') return value * 10_000_000;
  return value;
}

export function inrToDisplayNumber(inr: number | null, unit: DisplayUnit): number | null {
  if (inr === null || !Number.isFinite(inr)) return null;
  return unit === 'crores' ? inr / 10_000_000 : inr / 100_000;
}

export function formatCurrencyInr(
  inr: number | null,
  unit: DisplayUnit,
  options?: { decimals?: number; showPlus?: boolean; compact?: boolean }
): string {
  if (inr === null || !Number.isFinite(inr)) return 'Not available';
  const sign = inr < 0 ? '−' : options?.showPlus && inr > 0 ? '+' : '';
  const abs = Math.abs(inr);

  if (unit === 'crores') {
    const val = abs / 10_000_000;
    const decimals = options?.decimals ?? (val > 0 && val < 0.1 ? 3 : 2);
    const formatted = val.toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return `${sign}₹${formatted} Cr`;
  }

  const val = abs / 100_000;
  const decimals = options?.decimals ?? (val >= 1000 ? 1 : val >= 10 ? 2 : 2);
  const formatted = val.toLocaleString('en-IN', {
    minimumFractionDigits: options?.compact && Number.isInteger(val) ? 0 : decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}₹${formatted} L`;
}

export function formatExactRupees(inr: number | null): string {
  if (inr === null || !Number.isFinite(inr)) return 'Not available';
  const sign = inr < 0 ? '−' : '';
  const formatted = Math.abs(Math.round(inr)).toLocaleString('en-IN');
  return `${sign}₹${formatted}`;
}

export function formatRawAmount(value: number | null, unit: MonetaryUnit | null): string {
  if (value === null) return 'Not available';
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  if (unit === 'rupees') {
    return `${sign}₹${abs.toLocaleString('en-IN')}`;
  }
  if (unit === 'lakhs') {
    return `${sign}${abs.toLocaleString('en-IN', { maximumFractionDigits: 2 })} lakhs`;
  }
  if (unit === 'crores') {
    return `${sign}${abs.toLocaleString('en-IN', { maximumFractionDigits: 2 })} crores`;
  }
  return `${sign}${abs.toLocaleString('en-IN')}`;
}

export function calculateGrowthPct(
  current: number | null,
  previous: number | null
): number | null {
  if (
    current === null ||
    previous === null ||
    !Number.isFinite(current) ||
    !Number.isFinite(previous) ||
    previous === 0
  ) {
    return null;
  }
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function calculateProfitMarginPct(
  profit: number | null,
  revenue: number | null
): number | null {
  if (
    profit === null ||
    revenue === null ||
    !Number.isFinite(profit) ||
    !Number.isFinite(revenue) ||
    revenue === 0
  ) {
    return null;
  }
  return (profit / revenue) * 100;
}

export function formatPercent(
  pct: number | null,
  options?: { decimals?: number; showPlus?: boolean }
): string {
  if (pct === null || !Number.isFinite(pct)) return 'Not available';
  const decimals = options?.decimals ?? 1;
  const sign = pct < 0 ? '−' : options?.showPlus && pct > 0 ? '+' : '';
  return `${sign}${Math.abs(pct).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function classifyFilingCategory(form: string): FilingCategory {
  const f = form.toLowerCase();
  if (f.includes('incorp') || f.includes('spice') || f.includes('inc-')) {
    return 'Incorporation';
  }
  if (
    f.includes('account') ||
    f.includes('financial') ||
    f.includes('aoc-4') ||
    f.includes('balance') ||
    f.includes('p&l')
  ) {
    return 'Financials';
  }
  if (f.includes('annual return') || f.includes('mgt-7')) {
    return 'Annual Return';
  }
  if (
    f.includes('share') ||
    f.includes('allot') ||
    f.includes('capital') ||
    f.includes('pas-3') ||
    f.includes('sh-7')
  ) {
    return 'Capital & Shares';
  }
  if (
    f.includes('loan') ||
    f.includes('charge') ||
    f.includes('chg-') ||
    f.includes('debt') ||
    f.includes('borrow')
  ) {
    return 'Debt & Charges';
  }
  if (
    f.includes('director') ||
    f.includes('dir-') ||
    f.includes('board') ||
    f.includes('kmp') ||
    f.includes('auditor') ||
    f.includes('adt-')
  ) {
    return 'Leadership';
  }
  return 'Other';
}

export function extractFilingsArray(root: Record<string, unknown>): unknown[] | null {
  const candidates = ['filings', 'records', 'events', 'mca_filings', 'documents'];
  for (const key of candidates) {
    if (Array.isArray(root[key])) {
      return root[key] as unknown[];
    }
  }
  // Check 1 level nested under `data` or `company_data`
  for (const containerKey of ['data', 'company_data', 'payload']) {
    const nested = root[containerKey];
    if (isPlainObject(nested)) {
      for (const key of candidates) {
        if (Array.isArray(nested[key])) {
          return nested[key] as unknown[];
        }
      }
    }
  }
  return null;
}
