# FileSure — Company Story

A modern, client-side financial intelligence dashboard that transforms raw Indian Ministry of Corporate Affairs (MCA) company filing records (JSON) into a clear, interactive company story.

Built for business owners, Chartered Accountants (CAs), Company Secretaries, lawyers, investors, and financial analysts, the application surfaces multi-year financial performance, chronological corporate history, key events, and automated data-quality findings without modifying the original source records.

---

## Table of Contents

1. [Overview](#overview)
2. [Key Features](#key-features)
3. [Technology Stack](#technology-stack)
4. [Project Structure](#project-structure)
5. [Installation and Setup](#installation-and-setup)
6. [How It Works](#how-it-works)
7. [Data Handling](#data-handling)
8. [Responsive Design](#responsive-design)
9. [Deployment](#deployment)
10. [Limitations](#limitations)
11. [Future Improvements](#future-improvements)
12. [Disclaimer](#disclaimer)
13. [Author](#author)

---

## Overview

### The Problem
Raw MCA filing exports arrive as flat, chronologically unordered JSON arrays containing mixed units (`rupees`, `lakhs`, `crores`), inconsistent date formats (`YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY`), duplicate submissions, revised accounts, missing years, and occasional data-entry errors. Reading these records directly makes it slow and error-prone to assess a company's trajectory.

### How FileSure — Company Story Helps
FileSure — Company Story parses supplied MCA filing JSON entirely in the browser and organizes it into an editorial, scannable report:

- Converts mixed monetary units into a consistent `₹ Crores` or `₹ Lakhs` view.
- Deduplicates identical records and resolves revised filings while preserving raw history.
- Flags potential anomalies (such as missing periods, suspect unit mislabelling, chronological conflicts, and late filings) with clear evidence and explanation of how each issue was handled.
- Preserves the exact unmodified source JSON bytes for verification and download.

---

## Key Features

- **Company Overview (Hero & Summary):** Displays legal name, derived corporate identification details (incorporation date, category from legal name, last filing date, and `Not available` for fields absent in the source), active directors inferred from filings, total filings examined, equity raised, shareholder count, and an upfront data-warning callout.
- **Financial Performance Snapshot:** Four colour-coded KPI cards covering **Revenue**, **Net Profit**, **Revenue Growth**, and **Profit Margin**, each with comparison periods, percentage/basis-point changes, inline area sparklines, and explanatory info tooltips.
- **Interactive Financial Visualizations (Recharts):**
  - **Revenue Trend** (area chart with gradient fill and explicit shading for missing or excluded periods).
  - **Net Profit & Loss Trend** (area chart highlighting profitable periods in green and loss periods in red).
  - **Revenue vs. Implied Expenses** (grouped bar chart using reported expenses when available or `Revenue − Net Profit` when derived).
  - **Growth & Margin (%)** (dual Y-axis composed chart plotting YoY revenue growth bars on the left axis and profit margin line on the right axis).
  - Interactive **range filter**, **currency toggle** (`₹ Crores` / `₹ Lakhs`), and **suspect-unit treatment modes** (`Hold suspect out`, `As recorded`, `Adjusted to crores`).
- **Risks, Anomalies & Key Events:** Evidence-based findings categorized as **Critical**, **Attention**, **Informational**, or positive company milestones, with severity filtering, expandable details, and direct jump links to the matching record in the filings register.
- **Year-by-Year Corporate Timeline:** Reverse/chronological grouping by financial year with colour-coded category badges and icon nodes (**Incorporation**, **Leadership**, **Financials**, **Annual Return**, **Capital & Shares**, **Debt & Charges** / office changes, **Other**), category filters, and expandable event details.
- **Data Quality Audit & Methodology:** Five live summary metric cards (**Total examined**, **Valid records**, **Missing info**, **Duplicates**, **Inconsistent**), an expandable record-by-record audit log, and a collapsible processing assumptions section.
- **MCA Filing Register:** Searchable, filterable, sortable, and paginated table (`10`, `20`, or `50` rows per page) with mobile card layout, colour-coded category badges, duplicate/status indicators, and expandable raw JSON inspection per record.
- **Data Loader & Edge-Case Preview:** Drag-and-drop JSON upload, raw JSON paste modal, empty-state reset, and built-in synthetic fixtures for testing **incomplete**, **invalid**, and **large (120+ record)** datasets.
- **Exports & Byte-Exact Original Download:**
  - **PDF Report** — generates a company story report in the browser.
  - **Original JSON** — downloads the exact unmodified source JSON string.
  - **Normalized JSON** — downloads cleaned records, computed metrics, flags, and audit log.
  - **Financial CSV** — exports annual financial summaries and data flags for Excel or Google Sheets.
- **Responsive Interface:** Tailored layouts for desktop, tablet, and mobile viewports (`375px`, `390px`, `430px`, and widescreen), touch-friendly controls, mobile section rail navigation, and zero horizontal overflow.

---

## Technology Stack

### Core Application
| Technology | Version (`package.json`) | Purpose |
| :--- | :--- | :--- |
| **React** | `^19.0.1` | Component-based UI and state management |
| **TypeScript** | `^7.0.2` | Static typing across parser, processor, and UI |
| **Vite** | `^8.3.0` | Dev server, module bundling, and production builds |
| **Tailwind CSS** | `^4.3.3` (`@tailwindcss/vite`) | Utility-first styling, design tokens, and responsive layouts |
| **Recharts** | `^3.11.3` | Interactive area, bar, sparkline, and dual-axis composed charts |
| **Lucide React** | `^0.546.0` | Consistent UI and category iconography |
| **jsPDF + AutoTable** | `^4.2.1` / `^5.0.9` | In-browser PDF report export |

### Typography & Tooling
- **Google Fonts:** `Plus Jakarta Sans` (display headings), `DM Sans` (body copy), `JetBrains Mono` (filing IDs, raw JSON, tabular figures).
- **Testing:** Built-in Node.js test runner (`node:test` + `node:assert/strict`) executed via `tsx` (`src/lib/processor.test.ts`).

> **Note on starter dependencies:** `package.json` includes `@google/genai`, `express`, and `dotenv` from the initial workspace template, and `.env.example` lists `GEMINI_API_KEY` and `APP_URL`. **None of these are imported or used by the application at runtime.** FileSure — Company Story runs 100% client-side in the browser with no backend server and no API keys required.

---

## Project Structure

```text
.
├── public/
│   └── assets/
│       └── aistudio/
│           └── filings_ba2e47f2.json   # Default fictional MCA dataset (Tarangini Packaging Pvt Ltd)
├── src/
│   ├── components/
│   │   ├── CompanyTimeline.tsx         # Financial-year grouped timeline & category filters
│   │   ├── DataLoaderModal.tsx         # Upload, paste JSON, and edge-case dataset loader modal
│   │   ├── DataQualitySection.tsx      # Summary cards, audit log & methodology accordion
│   │   ├── DownloadSection.tsx         # Original JSON, Normalized JSON & Financial CSV exports
│   │   ├── FilingsRegister.tsx         # Searchable, filterable, sortable, paginated filings table
│   │   ├── FinancialCharts.tsx         # Recharts visualizations & unit/mode/range controls
│   │   ├── FinancialSnapshot.tsx       # 4 colour-coded KPI cards with sparklines & tooltips
│   │   ├── FindingsSection.tsx         # Risks, anomalies & positive milestones cards
│   │   ├── HeroSection.tsx             # Company hero header, summary card & ID strip
│   │   ├── InfoTooltip.tsx             # Accessible hover/tap tooltip component
│   │   ├── StateViews.tsx              # Loading skeleton, empty dropzone & invalid JSON error views
│   │   ├── Toast.tsx                   # Download/export confirmation toast notification
│   │   └── TopNav.tsx                  # Sticky navigation bar, active scroll-spy & mobile rail
│   ├── lib/
│   │   ├── categoryColors.ts           # Shared category-to-colour mapping for timeline & register
│   │   ├── datasets.ts                 # Built-in incomplete, invalid & large synthetic test fixtures
│   │   ├── download.ts                 # Browser Blob file download & filename slug helper
│   │   ├── parser.ts                   # Strict date, FY, unit, currency, math & schema parsers
│   │   ├── pdfReport.ts                # PDF report generator (jsPDF)
│   │   ├── processor.ts                # Normalization, dedupe, anomaly engine, CSV/JSON exporters
│   │   └── processor.test.ts           # Unit tests covering math, dates, anomalies & 1000-row perf
│   ├── types/
│   │   └── filings.ts                  # Shared TypeScript interfaces and union types
│   ├── App.tsx                         # Top-level app state, scroll-spy, layout bands & modal orchestration
│   ├── index.css                       # Tailwind v4 import, theme tokens, gradients & utility classes
│   └── main.tsx                        # React DOM entry point
├── ai-chats/                           # AI conversation history from development
├── bun.lock                            # Locked dependency versions
├── .env.example                        # Template env vars (not required for client-side runtime)
├── .gitignore
├── index.html                          # HTML shell, metadata & Google Fonts links
├── metadata.json                       # App name and description metadata
├── package.json                        # Scripts and dependencies
├── tsconfig.json                       # TypeScript compiler configuration
└── vite.config.ts                      # Vite build configuration (React + Tailwind v4 plugins)
```

---

## Installation and Setup

### Prerequisites
- **Node.js** `>= 20` recommended
- **[Bun](https://bun.sh)** (recommended, uses the committed `bun.lock`) or **npm**

### 1. Clone the repository
```bash
git clone https://github.com/rathavikrunal06-cyber/tarngini.git
cd tarngini
```

### 2. Install dependencies
```bash
bun install
```

With npm, use `npm install --force`. A plain `npm install` currently fails with an `ERESOLVE` peer dependency conflict: the project pins `esbuild@^0.25.0`, while Vite 8 expects `^0.27.0` or `^0.28.0`.

### 3. Environment variables
No environment variables are required to run or build the application. Everything executes locally in the browser.

### 4. Start the development server
```bash
npm run dev
```
The Vite dev server starts on **port 3000** (`vite --port=3000 --host=0.0.0.0`). Open `http://localhost:3000` in your browser.

### 5. Useful scripts
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite development server on port `3000` |
| `npm run build` | Build production static bundle into `dist/` |
| `npm run preview` | Preview the built `dist/` bundle locally |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Remove build artifacts (`dist` and `server.js`) |
| `npx tsx --test src/lib/processor.test.ts` | Run the automated unit test suite |

---

## How It Works

The application follows a deterministic, client-side pipeline from raw JSON to rendered visual story:

1. **JSON Input (`App.tsx`, `DataLoaderModal.tsx`)**
   - On first load, the app fetches the bundled sample dataset at `/assets/aistudio/filings_ba2e47f2.json`.
   - Users can also upload a `.json` file (drag-and-drop or file picker), paste raw JSON, clear to the empty state, or load built-in test fixtures (`incomplete`, `invalid`, `large`).
2. **Schema & Value Parsing (`src/lib/parser.ts`)**
   - Extracts the filings array from top-level keys (`filings`, `records`, `events`, `mca_filings`, `documents`) or nested containers (`data`, `company_data`, `payload`).
   - Strictly validates dates across ISO (`YYYY-MM-DD`), `DD/MM/YYYY`, and `DD-MM-YYYY` formats, rejecting impossible calendar dates.
   - Normalizes financial year labels (e.g. `2016-17`, `FY 2016-17`, `2016-2017`) and verifies consecutive start/end years.
   - Converts monetary units (`rupees`, `lakhs`, `crores` and common variants) into a common base unit (`INR`) before formatting into display units (`₹ Crores` or `₹ Lakhs`).
   - Classifies forms into 7 filing categories: `Incorporation`, `Financials`, `Annual Return`, `Capital & Shares`, `Debt & Charges`, `Leadership`, and `Other`.
3. **Record Normalization & Deduplication (`src/lib/processor.ts`)**
   - Assigns normalized metadata while preserving every record's untouched `raw` JSON object and original array index.
   - Identifies duplicates across both exact IDs and unit-equivalent values (e.g. `10 crores` vs `1000 lakhs`), keeping duplicates visible in the register while excluding them from double-counted metrics and timeline entries.
   - Resolves revised financial filings by promoting the latest canonical filing for a financial year while retaining a pointer to the superseded filing ID.
4. **Financial Calculations (`computeMetricsForMode`)**
   - **Profit Margin (%):** `(Net Profit / Revenue) × 100` (returns `null` if revenue is `0` or missing).
   - **YoY Growth (%):** `((Current − Previous) / |Previous|) × 100` (returns `null` if prior period is `0` or missing; safely expresses loss-to-profit turnarounds).
   - **Implied Expenses:** `Revenue − Net Profit` whenever explicit expenses are absent in the filing JSON.
   - Supports three calculation modes:
     - `hold_suspect` *(default)* — holds suspected unit-mislabeled years out of trend lines and compares against the prior valid period (clearly labelling multi-year spans).
     - `as_recorded` — strictly plots figures in the exact unit printed in the JSON.
     - `adjusted_crores` — shows a hypothetical comparison treating suspected `lakhs` entries as `crores`.
5. **Timeline Generation**
   - Groups unique, non-duplicate events by financial year (and inserts explicit missing-period placeholder nodes where financial years are skipped).
   - Applies consistent colour tokens via `src/lib/categoryColors.ts` (for example, office/address change titles are highlighted in orange alongside debt/charge filings).
6. **Evidence-Based Anomaly Detection**
   - Scans normalized records dynamically (no hardcoded company names or years) to emit data-quality audit items and narrative findings covering: malformed records, invalid/missing dates, missing metadata, missing financial years, mixed units, unit-equivalent duplicates, revised filings, suspect unit scale jumps, negative revenue, chronological loan repayment conflicts (`repaid` before `registered`), explicit late filings (`filed` > `due_date`), consecutive revenue declines, and multi-year loss streaks.
7. **Dashboard Rendering & Export (`src/components/*`, `src/lib/download.ts`)**
   - React renders alternating tinted section bands synced with a scroll-spy `TopNav`.
   - Downloads trigger client-side Blob saves; `Original JSON` always exports the exact unmodified `rawJsonString` captured before parsing.

---

## Data Handling

| Scenario | How the App Handles It |
| :--- | :--- |
| **Missing values & metadata** | Displays `Not available` instead of fabricating placeholders for absent CIN, status, registered state, or numeric fields. |
| **Missing financial years** | Inserts blank gaps with shaded red bands on charts and placeholder nodes on the timeline — never zero-filled. |
| **Duplicate filings** | Detects exact and unit-equivalent duplicates, merges them from timeline/metric counts, tints duplicate rows in the register, and logs them in Data Quality. |
| **Revised filings** | Marks older versions as superseded and computes KPIs/charts from the latest canonical filing while keeping both versions inspectable. |
| **Suspect unit inconsistencies** | Flags drastic unit-scale anomalies, excludes them by default (`hold_suspect`), and lets users toggle `as_recorded` or `adjusted_crores` transparently. |
| **Chronological & filing conflicts** | Detects invalid calendar dates, malformed FY ranges, loan repayments dated before loan registration, and filings past explicit `due_date`. |
| **Empty input** | Shows a dedicated empty dropzone state (`EmptyState`) with upload, sample restore, and paste-JSON actions. |
| **Invalid JSON** | Catches syntax errors and non-matching schemas, displaying an accessible error view (`InvalidJsonState`) with exact diagnostic details and recovery options. |
| **Large datasets** | Parses and sorts 1,000-row datasets efficiently in-memory (verified `< 500ms` in `processor.test.ts`) and paginates the filing register (`10 / 20 / 50` rows per page). |

---

## Responsive Design

The interface is built mobile-first with Tailwind CSS v4 breakpoints and verified across desktop and mobile viewports:

- **Desktop (`>= 1024px`):** Full horizontal sticky navigation bar with active section indicator, side-by-side Hero + frosted Company Summary card, 4-column KPI grid, 2-column chart grid, 5-column data-quality summary row, and multi-column filing register table.
- **Tablet (`640px – 1023px`):** Balanced 2-column KPI and summary grids, responsive chart containers, and compact filter bars.
- **Mobile (`375px`, `390px`, `430px`):** Dedicated horizontal quick section rail with critical-risk badge, stacked single-column cards, touch-friendly controls (`>= 36px` tap height), card-based filing register layout (replacing wide tables), and zero horizontal page overflow.

---

## Deployment

Because this is a pure static Vite + React SPA (`npm run build` outputs `dist/`), it deploys directly to **Vercel**, **Netlify**, or **GitHub Pages** with zero server configuration.

### Deploy to Vercel
1. Push the repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Configure the build settings (usually auto-detected):
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. No environment variables are required. Click **Deploy**.

### Deploy to Netlify
1. Push the repository to GitHub.
2. Create a new site from Git in [Netlify](https://app.netlify.com/).
3. Configure the build settings:
   - **Build Command:** `npm run build`
   - **Publish Directory:** `dist`
4. No environment variables are required. Click **Deploy site**.

---

## Limitations

- **Client-side only:** No live integration with official MCA portals, payment gateways, or backend databases. All data must be supplied as JSON files or loaded from the bundled fictional sample.
- **Heuristic anomaly detection:** Suspect-unit checks, category classifications, and filing-status inferences use deterministic rule-based heuristics tailored to common Indian MCA JSON shapes; unusual custom schemas may fall back to the `Other` category or `Not available`.
- **Single-company view:** Analyzes one company JSON file at a time; there is no side-by-side multi-company comparison or persistent workspace storage across browser reloads.
- **Implied expenses:** When explicit expense figures are absent from the JSON, expenses are derived as `Revenue − Net Profit`, which collapses taxes, depreciation, and other income into a single residual figure.
- **No automated PDF/OCR ingestion:** Only structured `.json` inputs are supported.

---

## Future Improvements

- Direct PDF/XBRL/AOC-4/MGT-7 document parsing to generate structured JSON automatically.
- Side-by-side multi-company benchmarking and peer ratio comparison.
- Saved company watchlists and upload history with persistent cloud storage.
- Live MCA master-data lookup integration (CIN search, registered address, charge status, director DIN linking).
- Shareable read-only report links.
- Keyboard-navigable command palette and deeper cross-filtering between charts, timeline events, and register rows.

---

## Disclaimer

This application is an **analytical presentation built around supplied fictional MCA filing data** (`Tarangini Packaging Private Limited` in the default bundled dataset, plus synthetic test fixtures). Every company name, filing ID, director name, lender, and financial figure in the bundled sample files is made up for demonstration and testing purposes.

The software, calculations, and automated anomaly flags are provided for informational and educational review only and are **not a substitute for professional accounting, audit, financial, legal, tax, or regulatory advice**. Always verify official filings directly against authoritative MCA records and consult qualified professionals before making business or compliance decisions.

---

## Author

- **GitHub:** [https://github.com/rathavikrunal06-cyber](https://github.com/rathavikrunal06-cyber)
