## Description
A day filter on the portfolio coin detail page (`/portfolio/[id]/[coinId]`) — **Hôm nay / Hôm qua**
chips in the Transactions header, next to the Buy | Sell chips and toggling the same way (click the
active chip to go back to all days); a day is a calendar day in the **browser's local timezone**.
It drives both:
1. Two cards, **Total Buy** and **Total Sell**: number of orders, USD value, quantity and the
   volume-weighted **Avg price** for the selected day — counting **only the current open cycle**
   (closed buy→sell-to-zero cycles are excluded; they are listed in History).
2. The Transactions table below (combined with the existing Buy/Sell type chips).

On the same row as Total Buy / Total Sell (one `.pc-day-totals` grid, 4 cards), two more cards — **Ngày mua nhiều nhất** / **Ngày mua ít nhất** — show the
local calendar day with the largest / smallest USD bought in the **current open cycle** (date,
total USD, quantity, avg price, number of buy orders). They ignore the day filter; buys only.

The top stat cards (Quantity, Avg. buy price, Basic Cost, Total P&L, Sold vs Remaining) are
position-level and are **not** filtered.

## Main Flow
1. The page passes the full, unfiltered transaction history (`transactions`) to `PortfolioCoinDetail`.
2. `PortfolioCoinDetail` holds `dayFilter` (default `'all'`, set by `DayFilterChips`) and `now` (set on mount, refreshed
   every 60s).
3. `filterByDay(transactions, dayFilter, now)` → `dayTransactions`, using `localDayRange()`
   (`[local midnight, next local midnight)`; yesterday = shifted back one day).
4. `currentCycleTransactions(transactions)` (in `coin-history-modal.tsx`, next to
   `buildCyclesForCoin` and using the same replay rules: chronological, a cycle closes when the
   held amount drops to ≤ 1e-8) returns the transactions after the last closed cycle; that set is
   day-filtered the same way, and `TradeTotalsCards` renders Total Buy / Total Sell from
   `summarizeSides(...)` of it;
   `avgPrice = value / amount` (`null` → "—").
5. The table applies the type chip on top of `dayTransactions`; changing either filter resets
   pagination to page 1.

6. `BuyDayExtremesCards` gets the un-day-filtered `currentCycleTransactions(...)`;
   `buyDayExtremes()` groups buys (transfer legs skipped) by local `y-m-d`, sums count / amount /
   value, `avgPrice = value / amount`, and picks max / min by `value` (tie → most recent day).
   Rendered only after mount (local timezone).

## Edge Cases
- **Buy-day cards with no buys in the cycle** (closed position) — both show
  "Chưa có lệnh mua trong chu kỳ hiện tại." With a single buy day, both cards show that day.
- **No trades that day** — cards show 0 lệnh / $0.00 / Avg price "—"; table shows
  "No transactions today/yesterday." (or "No buy/sell transactions …" with a type chip on).
- **Position fully sold (no open cycle)** — cards show zeros for every filter, matching History
  where every cycle is closed. The table is not cycle-restricted and still lists all trades.
- **Transfer legs** (`[transfer]` note prefix) are excluded from the totals (not trades) but still
  listed in the table.
- **SSR / timezone** — `now` is null during SSR, so the Hôm nay / Hôm qua chips are disabled (and
  the buy-day cards hidden) until mount; `'all'` renders identically on server and client.
- **Midnight rollover** — the 60s tick moves Hôm nay / Hôm qua to the new day without a reload.
- **DST** — boundaries built with `new Date(y, m, d)`, so 23h/25h days are handled.

## Related Files (FE / BE / Worker)
- `apps/web/src/widgets/portfolio-coin-detail/daily-trade-summary.tsx` — `localDayRange()`, `filterByDay()`, `summarizeSides()`, `DayFilterChips`, `TradeTotalsCards`, `buyDayExtremes()`, `BuyDayExtremesCards`.
- `apps/web/src/widgets/coin-history/coin-history-modal.tsx` — `currentCycleTransactions()` (shares cycle rules with `buildCyclesForCoin`).
- `apps/web/src/widgets/portfolio-coin-detail/portfolio-coin-detail.tsx` — `dayFilter`/`now` state, filters the table, renders the 4-card row above the Transactions panel and the day chips in its header.
- `apps/web/src/app/globals.css` — `.pc-day-totals` (4-card row), `.tx-filter-chip--day`, `.tx-filter-chips__sep`.
- No API/worker changes — reuses the transactions already loaded by the page.
