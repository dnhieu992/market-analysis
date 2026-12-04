## Description
A **"Last 24h activity"** card on the portfolio coin detail page (`/portfolio/[id]/[coinId]`)
summarizing how much was bought and sold for that coin in the rolling last 24 hours: number of
orders, USD value and quantity per side, plus the net flow (buy − sell).

## Main Flow
1. The coin detail page already passes the full, unfiltered transaction history for the coin
   (`transactions: CoinTransaction[]`) to `PortfolioCoinDetail`.
2. `Last24hSummaryCard` sets `now` on mount (and refreshes it every 60s) and calls
   `summarizeLast24h(transactions, now)`, which keeps transactions with
   `transactedAt` in `(now − 24h, now]` and sums per side: `count`, `amount`, and
   `value` (`totalValue`, falling back to `price × amount`).
3. The card renders three blocks — Bought (green), Sold (red), Net flow — and spans the full
   width of `.pc-stat-grid` (`.pc-stat-grid__full`, `grid-column: 1 / -1`) on its own row
   under the existing stat cards.

## Edge Cases
- **No trades in the window** — the card still shows, with 0 orders / $0.00, so "no activity"
  is visible at a glance.
- **Transfer legs** (`[transfer]` note prefix) are excluded — they are bookkeeping moves
  between portfolios, not trades.
- **SSR / hydration** — `now` is only set client-side, so the card renders nothing on the
  server and appears after mount; avoids server/client markup mismatch at the window edge.
- **Window aging** — the 60s tick drops trades older than 24h without a page reload.

## Related Files (FE / BE / Worker)
- `apps/web/src/widgets/portfolio-coin-detail/last-24h-summary.tsx` — `summarizeLast24h()` and `Last24hSummaryCard`.
- `apps/web/src/widgets/portfolio-coin-detail/portfolio-coin-detail.tsx` — renders the card inside `pc-stat-grid`.
- `apps/web/src/app/globals.css` — `.pc-stat-grid__full`.
- No API/worker changes — reuses the transactions already loaded by the page.
