# Stock detail pages (`/portfolio/{symbol}/…`) — parity checklist

Go sources: `internal/handlers/{app.go (StockDetail, StockEarningsTranscript), stock_detail_*.go,
stock_chart_builder.go, stock_valuation.go, stock_pressure.go, stock_terminal.go, quote_refresh.go,
stock_ownership.go, market_signals_data.go, earnings_streak.go}`, `internal/pages/stock/*`,
`internal/pages/earningsviz/*`, `assets/stock-analysis.js`.

v2 layout:

- `src/routes/(app)/portfolio/[symbol]/+page.*` — overview (`GET /portfolio/{symbol}`)
- `src/routes/(app)/portfolio/[symbol]/[tab]/+page.*` — every other tab (`{tab}` + the explicit
  gated rows; the per-tab feature gate is applied in the load, as the chi `r.With(require…)` did)
- `src/lib/features/stock/` — loaders, view models and tab components
  (`analysis/`, `builder/`, the rest at the top level)

The twelve tabs of Go are eight here: Overview, Cadence, Financials, Valuation, Earnings, News,
Ownership and Compare (`stockDetailTabs` in `src/lib/nav.ts`). The address of a tab that is no more
answers 308 with the tab that has it now, for every plan, and keeps the query (`oldStockTab`):

| Old          | New                     |
| ------------ | ----------------------- |
| `chart`      | Overview                |
| `builder`    | `financials#charts`     |
| `statements` | `financials#statements` |
| `analysis`   | `valuation#analysis`    |
| `forecast`   | `valuation#forecast`    |
| `sentiment`  | `news#sentiment`        |

## Routes (17/17 done)

- [x] `GET /portfolio/{symbol}` → `[symbol]/+page.server.ts` + `DetailPage.svelte` / `tabs/OverviewTab.svelte`
- [x] `GET /portfolio/{symbol}/{tab}` → `[symbol]/[tab]/+page.*` (404 on an unknown tab). News is free, `#sentiment` on it is part of Pro; `chart` → 308 to Overview
- [x] `GET /portfolio/{symbol}/builder` → 308 to `financials#charts` + gate MarketFundamentals → `builder/ChartBuilderTab.svelte`
- [x] `GET /portfolio/{symbol}/statements` → 308 to `financials#statements` + gate MarketFundamentals → `tabs/StatementsTab.svelte`
- [x] `GET /portfolio/{symbol}/ownership` → `[tab]` + gate MarketFundamentals → `tabs/OwnershipTab.svelte`
- [x] `GET /portfolio/{symbol}/analysis` → 308 to `valuation#analysis` + gate MarketFundamentals → `analysis/AnalysisTab.svelte` (+ scroll-spy)
- [x] `GET /portfolio/{symbol}/forecast` → 308 to `valuation#forecast` + gate MarketFundamentals → `tabs/ForecastTab.svelte`
- [x] `GET /portfolio/{symbol}/compare` → `[tab]` + gate PeerComparison → `tabs/CompareTab.svelte`
- [x] `GET /portfolio/{symbol}/earnings` → `[tab]` + gate EarningsText → `tabs/EarningsTab.svelte` (reuses `features/portfolio/earningsviz`)
- [x] `GET /portfolio/{symbol}/quote` → `[symbol]/quote/+server.ts` (JSON; `StockHeader.svelte` polls it every 20s while visible, once for the header and the position card)
- [x] `GET /portfolio/{symbol}/pressure` → component `tabs/PressureCard.svelte` (TanStack on `/api/v1/market/pressure/{symbol}`; fragment URL retired)
- [x] `GET /portfolio/{symbol}/terminal` → component `tabs/TerminalCard.svelte` (TanStack on `/api/v1/terminal-positions?ticker=`; fragment URL retired)
- [x] `GET /portfolio/{symbol}/earnings/transcript` → `[symbol]/earnings/transcript/+server.ts` (JSON) → `tabs/TranscriptPanel.svelte` in `#transcript-dialog` (speechSynthesis player ported)
- [x] `GET /portfolio/{symbol}/valuation/edit` → `[symbol]/valuation/edit/+server.ts` (JSON) → `tabs/ValuationPanel.svelte`
- [x] `POST /portfolio/{symbol}/valuation` → `POST` in `[symbol]/valuation/edit/+server.ts` (JSON for the dialog, 303 for a plain post); the Go address is the Valuation tab here
- [x] `GET /portfolio/{symbol}/builder/chart` → `[symbol]/builder/chart/+server.ts` (JSON result VM) → `builder/ChartBuilderResult.svelte`
- [x] `GET /portfolio/{symbol}/builder/csv` → `[symbol]/builder/csv/+server.ts`

## Beyond Go parity

- `GET /portfolio/{symbol}/cadence` → `[tab]` (no route gate: Month is free, the server locks Week, Quarter and Year per plan) → `cadence/CadenceTab.svelte`. Mirrors iOS's `CadenceStockTab`; the copy and state rules live in `cadence/model.ts`.
- Share on the Cadence tab opens `/cadence/share?symbols={symbol}`. The backend draws the image and writes the text; `/cadence/share/stocks/{symbol}.png` and `/cadence/share/overview.png` pass the images on with the session.

## Notes

- Position menu (Edit / Sell / Price alert) reuses the portfolio feature's `ActionMenu`, `PositionActionPanel` and `positionAction`; its dialog (`PositionDialog.svelte`) is also what Edit beside the notes opens. A `?portfolio=` in the address is kept for the way back.
- AI consent: no stock route calls an AI-consent-gated endpoint in Go, so no gate is wired.
- Go oddities kept: valuation save treats a backend 4xx/5xx as success (Go checked only the transport error); market cap renders as "$5038567.65M"; the compare chart plots only the primary symbol; the analysis scroll-spy never activates (no section has an id); chart-builder growth losses on currency series show without a minus sign.

## Shared changes

- `ActionMenu` (Holdings) takes an optional `trigger`, and `AssetSearch` and `PinesSearchField` an optional `placeholder`.
- `src/lib/components/shell/StockSubNav.svelte`: optional `activePath` prop (Go passed the lower-cased stock path, so `/portfolio/AAPL` still marks its tab).

## Backend gaps / unverified

- Staging market data is rate limited/sparse: price history ("No price history available"), technicals, statements, insider/13F/congress, income statements and chart-builder CSV (502 "Rate limit exceeded") returned errors, so those tabs were only verified in their empty/error branches.
- Not browser-verified: ECharts rendering, dialogs, quote polling, pressure/terminal client fetches. Valuation save success path not exercised (would write staging data).
