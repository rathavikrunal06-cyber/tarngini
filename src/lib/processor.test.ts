import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateGrowthPct,
  calculateProfitMarginPct,
  parseFilingDate,
} from './parser';
import { computeMetricsForMode, processFilingsJson } from './processor';
import { buildPdfReportModel, sanitizePdfText } from './pdfReport';
import {
  buildLargeSampleJson,
  INCOMPLETE_SAMPLE_JSON,
  INVALID_SAMPLE_JSON,
} from './datasets';

const realJson = fs.readFileSync(
  path.resolve('public/assets/aistudio/filings_ba2e47f2.json'),
  'utf8'
);

test('math helpers handle zero, negative, and missing values safely', () => {
  assert.equal(calculateGrowthPct(100, 0), null);
  assert.equal(calculateGrowthPct(100, null), null);
  // Turnaround from -3.1 to +4.1: (4.1 - (-3.1)) / |-3.1| * 100
  const turnaround = calculateGrowthPct(4.1, -3.1);
  assert.ok(turnaround !== null);
  assert.ok(Math.abs(turnaround - 232.258) < 0.01);

  assert.equal(calculateProfitMarginPct(10, 0), null);
  assert.equal(calculateProfitMarginPct(null, 100), null);
  assert.ok(Math.abs((calculateProfitMarginPct(102.3, 1124.6) ?? 0) - 9.0965) < 0.01);
});

test('date parser normalizes ISO and DD/MM/YYYY formats strictly', () => {
  const iso = parseFilingDate('2019-10-29');
  assert.equal(iso.iso, '2019-10-29');
  assert.equal(iso.format, 'iso');

  const dmy = parseFilingDate('29/10/2019');
  assert.equal(dmy.iso, '2019-10-29');
  assert.equal(dmy.format, 'dmy-slash');

  const invalid = parseFilingDate('not-a-date');
  assert.equal(invalid.iso, null);
  assert.equal(invalid.format, 'invalid');
});

test('processes Tarangini JSON and catches every planted anomaly', () => {
  const result = processFilingsJson(realJson);
  assert.equal(result.ok, true);
  if (!result.ok) return;

  const { story } = result;
  assert.equal(story.company.legalName, 'Tarangini Packaging Private Limited');
  assert.equal(story.company.cinOrLlpin, null);
  assert.equal(story.company.currentStatus, null);
  assert.equal(story.company.registeredState, null);
  assert.equal(story.company.incorporationDate, '2016-07-11');
  assert.equal(story.company.lastFilingDate, '2025-10-30');
  assert.equal(story.rawFilingCount, 19);
  assert.equal(story.duplicateCount, 1);
  assert.equal(story.uniqueFilingCount, 18);
  assert.equal(story.revisedSupersededCount, 1);
  assert.equal(story.suspectUnitCount, 1);
  assert.deepEqual(story.missingFinancialYears, ['2020-21']);

  // Original JSON string preserved verbatim
  assert.equal(story.rawJsonString, realJson);

  // Check duplicate S1081 merged in timeline
  const s1081Timeline = story.timelineByYear
    .flatMap((g) => g.events)
    .filter((e) => e.filingId === 'S1081');
  assert.equal(s1081Timeline.length, 1);

  // Check chronological loan conflict S1190 vs S1102
  const loanConflict = story.dataQualityIssues.find(
    (dq) => dq.category === 'Chronological Conflict'
  );
  assert.ok(loanConflict);
  assert.ok(loanConflict.affectedRecord.includes('S1190'));
  assert.ok(loanConflict.affectedRecord.includes('S1102'));

  // Check revised FY 2021-22 canonical values (S1171, not S1166)
  const fy21 = story.financialYears.find((f) => f.financialYear === '2021-22');
  assert.ok(fy21);
  assert.equal(fy21.filingId, 'S1171');
  assert.equal(fy21.supersededId, 'S1166');
  assert.equal(fy21.revenueInr, 412.9 * 100_000);
  assert.equal(fy21.profitInr, 29.8 * 100_000);

  // Check suspect unit FY 2023-24 detected
  const fy23 = story.financialYears.find((f) => f.financialYear === '2023-24');
  assert.ok(fy23);
  assert.equal(fy23.hasSuspectUnit, true);
  assert.equal(fy23.revenueInr, 8.91 * 100_000); // raw value preserved
  assert.equal(fy23.adjustedRevenueInr, 8.91 * 10_000_000); // crores comparison

  // Check metrics across all 3 data treatment modes
  const holdMode = computeMetricsForMode(story.financialYears, 'hold_suspect');
  const latestHold = holdMode.find((m) => m.financialYear === '2024-25');
  assert.ok(latestHold);
  assert.equal(latestHold.comparisonYear, '2022-23');
  assert.equal(latestHold.comparisonSpanYears, 2);
  assert.ok(Math.abs((latestHold.revenueGrowthPct ?? 0) - 76.2695) < 0.05);
  assert.ok(Math.abs((latestHold.profitMarginPct ?? 0) - 9.0965) < 0.05);

  const adjMode = computeMetricsForMode(story.financialYears, 'adjusted_crores');
  const latestAdj = adjMode.find((m) => m.financialYear === '2024-25');
  assert.ok(latestAdj);
  assert.equal(latestAdj.comparisonYear, '2023-24');
  assert.ok(Math.abs((latestAdj.revenueGrowthPct ?? 0) - 26.2177) < 0.05);

  const rawMode = computeMetricsForMode(story.financialYears, 'as_recorded');
  const fy23Raw = rawMode.find((m) => m.financialYear === '2023-24');
  assert.ok(fy23Raw);
  assert.ok(Math.abs((fy23Raw.revenueGrowthPct ?? 0) - (-98.6034)) < 0.05);

  // Directors state
  const activeDirs = story.company.directors
    .filter((d) => d.status === 'Active (per filings)')
    .map((d) => d.name)
    .sort();
  assert.deepEqual(activeDirs, ['Farah Khan', 'Meera Joshi']);
});

test('handles empty, invalid, incomplete, and large datasets safely', () => {
  const empty = processFilingsJson('');
  assert.equal(empty.ok, false);

  const invalid = processFilingsJson(INVALID_SAMPLE_JSON);
  assert.equal(invalid.ok, false);

  const incomplete = processFilingsJson(INCOMPLETE_SAMPLE_JSON);
  assert.equal(incomplete.ok, true);
  if (incomplete.ok) {
    assert.equal(incomplete.story.financialYears.length, 0);
    assert.ok(incomplete.story.dataWarnings.length > 0);
  }

  const large = processFilingsJson(buildLargeSampleJson(120));
  assert.equal(large.ok, true);
  if (large.ok) {
    assert.equal(large.story.rawFilingCount, 120);
    assert.equal(large.story.financialYears.length, 8);
  }
});

test('audit fixes: dynamic findings, unit-equivalent dupes, invalid FY, neg revenue, late due_date, and 1000-row perf', () => {
  const customJson = JSON.stringify({
    company: 'Kaveri Test Systems Private Limited',
    filings: [
      { id: 'K1', form: 'Accounts', filed: '2019-10-20', financial_year: '2018-19', unit: 'crores', revenue: 10, profit: -1 },
      // Unit-equivalent duplicate (10 crores === 1000 lakhs)
      { id: 'K1', form: 'Accounts', filed: '2019-10-20', financial_year: '2018-19', unit: 'lakhs', revenue: 1000, profit: -100 },
      // Suspect unit on FY 2019-20 (NOT hardcoded 2023-24!)
      { id: 'K2', form: 'Accounts', filed: '2020-10-20', financial_year: '2019-20', unit: 'lakhs', revenue: 9.0, profit: -0.9 },
      // Consecutive revenue decline & continuous losses across 2020-21 -> 2021-22 -> 2022-23
      { id: 'K3', form: 'Accounts', filed: '2021-10-20', financial_year: '2020-21', unit: 'crores', revenue: 8, profit: -0.8 },
      { id: 'K4', form: 'Accounts', filed: '2022-11-15', due_date: '2022-10-30', financial_year: '2021-22', unit: 'crores', revenue: 6, profit: -0.5 },
      { id: 'K5', form: 'Accounts', filed: '2023-10-20', financial_year: '2022-23', unit: 'crores', revenue: 4, profit: 0.4 },
      // Negative revenue & invalid FY & missing FY
      { id: 'K6', form: 'Accounts', filed: '2024-10-20', financial_year: '2020-25', unit: 'crores', revenue: -2, profit: -2 },
      { id: 'K7', form: 'Accounts', filed: '2024-10-22', financial_year: null, unit: 'crores', revenue: 5, profit: 1 },
    ],
  });

  const res = processFilingsJson(customJson);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  const { story } = res;

  // Unit-equivalent duplicate detected
  assert.equal(story.duplicateCount, 1);

  // Suspect-unit finding references FY 2019-20, NEVER hardcoded FY 2023-24
  const suspectFinding = story.findings.find((f) => f.id === 'finding-suspect-K2');
  assert.ok(suspectFinding);
  assert.ok(suspectFinding.howHandled.includes('FY 2019-20'));
  assert.ok(!suspectFinding.howHandled.includes('FY 2023-24'));
  assert.ok(!suspectFinding.evidence.includes('6.38'));

  // Consecutive decline & continuous losses & explicit late filing detected
  assert.ok(story.findings.some((f) => f.id === 'finding-consecutive-decline'));
  assert.ok(story.findings.some((f) => f.id === 'finding-continuous-losses'));
  assert.ok(story.findings.some((f) => f.id === 'finding-explicit-late-filings'));

  // Negative revenue, invalid FY, and missing FY flagged in data quality
  assert.ok(story.dataQualityIssues.some((d) => d.issue.includes('Negative revenue')));
  assert.ok(story.dataQualityIssues.some((d) => d.issue.includes('Inconsistent or malformed financial year')));
  assert.ok(story.dataQualityIssues.some((d) => d.issue.includes('missing financial_year')));

  // 1000-row stress test runs fast (< 500ms)
  const start = Date.now();
  const huge = processFilingsJson(buildLargeSampleJson(1000));
  const elapsed = Date.now() - start;
  assert.equal(huge.ok, true);
  assert.ok(elapsed < 500, `1000-row parse took ${elapsed}ms`);
});

test('pdfReport sanitizer strips non-WinAnsi glyphs and builds accurate report model', () => {
  assert.equal(
    sanitizePdfText('₹11.25 Cr — +76.3% × 2 → “OK” ‘FY 2024–25’'),
    "Rs. 11.25 Cr - +76.3% x 2 -> \"OK\" 'FY 2024-25'"
  );
  assert.equal(sanitizePdfText(null), '');

  const res = processFilingsJson(realJson);
  assert.equal(res.ok, true);
  if (!res.ok) return;

  const model = buildPdfReportModel(res.story, 'crores', 'hold_suspect', 'filings_ba2e47f2.json');
  assert.equal(model.filename, 'tarangini-packaging-private-limited-company-story-report.pdf');
  assert.equal(model.kpis.length, 4);
  assert.equal(model.kpis[0].value, 'Rs. 11.25 Cr');
  assert.equal(model.kpis[1].value, 'Rs. 1.02 Cr');
  assert.equal(model.kpis[2].value, '+76.3%');
  assert.equal(model.kpis[3].value, '9.1%');
  assert.equal(model.dqSummary.totalExamined, 19);
  assert.equal(model.dqSummary.duplicates, 1);
  assert.ok(model.financialTableRows.length >= 8);
  assert.ok(model.timelineRows.length > 0);
  // Ensure no ₹ symbol slips into executive summary or table rows
  for (const para of model.executiveSummary) {
    assert.ok(!para.includes('\u20B9'));
  }
  for (const row of model.financialTableRows) {
    for (const cell of row) {
      assert.ok(!cell.includes('\u20B9'));
    }
  }

  // Adjusted crores mode updates Revenue Growth KPI to 1-year comparison
  const adjModel = buildPdfReportModel(res.story, 'lakhs', 'adjusted_crores', 'filings_ba2e47f2.json');
  assert.equal(adjModel.kpis[2].value, '+26.2%');
  assert.ok(adjModel.kpis[0].value.includes('L'));

  // Incomplete dataset without financials builds cleanly with no crash
  const incRes = processFilingsJson(INCOMPLETE_SAMPLE_JSON);
  assert.equal(incRes.ok, true);
  if (incRes.ok) {
    const incModel = buildPdfReportModel(incRes.story, 'crores', 'hold_suspect', 'incomplete.json');
    assert.equal(incModel.kpis[0].value, 'N/A');
    assert.equal(incModel.financialTableRows.length, 0);
  }
});
