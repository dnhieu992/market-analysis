## Description
A daily buy/sell summary card on the portfolio coin detail page (`/portfolio/[id]/[coinId]`).
A toggle switches between **Hôm nay** (today) and **Hôm qua** (yesterday), where a day is a
calendar day in the **browser's local timezone**. For each day it shows, per side (Đã mua / Đã
bán): number of orders, USD value, quantity and the volume-weighted average price (Giá TB),
plus the net flow (mua − bán).

## Main Flow
1. The coin detail page already passes the full, unfiltered transaction history for the coin
   (`transactions: CoinTransaction[]`) to `PortfolioCoinDetail`.
2. `DailyTradeSummaryCard` sets `now` on mount (refreshed every 60s) and the selected day
   (default `today`).
3. `localDayRange(now, day)` builds `[start, end)` from local midnight to the next local
   midnight (yesterday = shifted back one day).
4. `summarizeDay()` keeps transactions with `transactedAt` in that range and sums per side
   `count`, `amount`, `value` (`totalValue`, falling back to `price × amount`);
   `avgPrice = value / amount` (`null` when no trades on that side).
5. The card spans the full width of `.pc-stat-grid` (`.pc-stat-grid__full`) on its own row
   under the existing stat cards, showing the selected date next to the toggle.

## Edge Cases
- **No trades that day** — card still shows 0 lệnh / $0.00 and Giá TB "—".
- **Transfer legs** (`[transfer]` note prefix) are excluded — not trades.
- **Timezone** — computed client-side only (`now` is null during SSR, so the card renders after
  mount); the day boundaries follow whatever timezone the viewing browser is set to.
- **Midnight rollover** — the 60s tick moves "Hôm nay"/"Hôm qua" to the new day without a reload.
- **DST** — boundaries are built with the `Date(y, m, d)` constructor, so 23h/25h days are handled.

## Related Files (FE / BE / Worker)
- `apps/web/src/widgets/portfolio-coin-detail/daily-trade-summary.tsx` — `localDayRange()`, `summarizeDay()`, `DailyTradeSummaryCard`.
- `apps/web/src/widgets/portfolio-coin-detail/portfolio-coin-detail.tsx` — renders the card inside `pc-stat-grid`.
- `apps/web/src/app/globals.css` — `.pc-stat-grid__full`.
- No API/worker changes — reuses the transactions already loaded by the page.
