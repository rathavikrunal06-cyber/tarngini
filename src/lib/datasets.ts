// Built-in test fixtures strictly for demonstrating empty, incomplete, invalid, and large-list states.
// Primary company data is always loaded verbatim from /assets/aistudio/filings_ba2e47f2.json.

export const INCOMPLETE_SAMPLE_JSON = JSON.stringify(
  {
    note: 'Synthetic incomplete filing extract for testing missing-data handling.',
    company: 'Deccan Precision Components LLP',
    filings: [
      {
        id: 'D2001',
        form: 'Incorporation',
        filed: '2022-04-14',
        financial_year: null,
        directors: ['Rohan Kulkarni', 'Neha Desai'],
        capital_inr: 500000,
      },
      {
        id: 'D2012',
        form: 'Annual return',
        filed: '2023-05-29',
        financial_year: '2022-23',
        shareholders: 2,
      },
      {
        id: 'D2034',
        form: 'Director joined',
        filed: '2024-01-19',
        financial_year: null,
        name: 'Vikram Menon',
      },
    ],
  },
  null,
  2
);

export const INVALID_SAMPLE_JSON = `{
  "company": "Broken JSON Example",
  "filings": [
    { "id": "E1001", "form": "Incorporation", "filed": "2020-01-10"
  ]
`;

export function buildLargeSampleJson(count = 120): string {
  const filings: Record<string, unknown>[] = [
    {
      id: 'L1000',
      form: 'Incorporation',
      filed: '2017-03-08',
      financial_year: null,
      directors: ['Ananya Iyer', 'Siddharth Verma'],
      capital_inr: 1000000,
    },
  ];

  // Add 8 annual financial years (2017-18 .. 2024-25)
  const revs = [1.4, 2.8, 4.1, 3.6, 5.9, 8.2, 10.6, 13.4];
  const profs = [-0.15, 0.12, 0.34, -0.08, 0.49, 0.74, 1.02, 1.38];

  for (let i = 0; i < revs.length; i += 1) {
    const startYear = 2017 + i;
    const endTwo = String((startYear + 1) % 100).padStart(2, '0');
    const fy = `${startYear}-${endTwo}`;
    filings.push({
      id: `L${1010 + i * 15}`,
      form: 'Accounts',
      filed: `${startYear + 1}-10-${String(20 + (i % 9)).padStart(2, '0')}`,
      financial_year: fy,
      unit: 'crores',
      revenue: revs[i],
      profit: profs[i],
    });
    filings.push({
      id: `L${1011 + i * 15}`,
      form: 'Annual return',
      filed: `${startYear + 1}-11-${String(18 + (i % 10)).padStart(2, '0')}`,
      financial_year: fy,
      shareholders: 2 + Math.floor(i / 2),
    });
  }

  // Fill remaining rows up to `count` with realistic varied filings
  const formTemplates = [
    { form: 'Share allotment', extra: { shares: 5000, raised_inr: 1500000 } },
    { form: 'Loan registered', extra: { lender: 'National Sample Bank', amount_inr: 4000000 } },
    { form: 'Loan repaid', extra: { lender: 'National Sample Bank', amount_inr: 4000000 } },
    { form: 'Office change', extra: { note: 'Registered office updated within city' } },
    { form: 'Auditor appointed', extra: { note: 'Statutory auditor re-appointed' } },
  ];

  let idx = 1;
  while (filings.length < count) {
    const tpl = formTemplates[idx % formTemplates.length];
    const yr = 2018 + (idx % 7);
    const mo = String(1 + (idx % 12)).padStart(2, '0');
    const da = String(1 + (idx % 27)).padStart(2, '0');
    filings.push({
      id: `L${2000 + idx}`,
      form: tpl.form,
      filed: `${yr}-${mo}-${da}`,
      financial_year: null,
      ...tpl.extra,
    });
    idx += 1;
  }

  return JSON.stringify(
    {
      note: 'Synthetic stress-test dataset with 120 filings to verify search, filtering, sorting, and pagination.',
      company: 'Narmada Industrial Automation Private Limited',
      filings,
    },
    null,
    2
  );
}
