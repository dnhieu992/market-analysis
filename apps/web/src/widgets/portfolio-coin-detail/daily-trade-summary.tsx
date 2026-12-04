'use client';

import type { CoinTransaction } from '@web/shared/api/types';
import { formatCryptoPrice } from '@web/shared/lib/format';
import { isTransferTransaction } from '@web/shared/lib/transfer';

export type DayFilter = 'all' | 'today' | 'yesterday';

const DAY_FILTER_LABELS: Record<DayFilter, string> = { all: 'Tất cả', today: 'Hôm nay', yesterday: 'Hôm qua' };

/** `[start, end)` of today / yesterday in the browser's local timezone. */
export function localDayRange(now: Date, day: Exclude<DayFilter, 'all'>): { start: Date; end: Date } {
  const offset = day === 'today' ? 0 : -1;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset + 1);
  return { start, end };
}

/** Transactions whose `transactedAt` falls on the selected local day (all of them for `'all'`). */
export function filterByDay<T extends { transactedAt: string }>(transactions: T[], day: DayFilter, now: Date | null): T[] {
  if (day === 'all' || now == null) return transactions;
  const { start, end } = localDayRange(now, day);
  const from = start.getTime();
  const to = end.getTime();
  return transactions.filter((tx) => {
    const t = new Date(tx.transactedAt).getTime();
    return t >= from && t < to;
  });
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
}

function formatCrypto(value: number, coin: string): string {
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(value)} ${coin}`;
}

function formatDay(d: Date): string {
  return d.toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
}

/**
 * Hôm nay / Hôm qua chips, styled and behaving like the Buy | Sell chips: clicking the active
 * chip clears the filter (back to all days). Rendered inside `.tx-filter-chips`.
 */
export function DayFilterChips({ value, now, onChange }: { value: DayFilter; now: Date | null; onChange: (day: DayFilter) => void }) {
  return (
    <>
      {(['today', 'yesterday'] as const).map((day) => {
        const active = value === day;
        return (
          <button
            key={day}
            type="button"
            className={`tx-filter-chip tx-filter-chip--day${active ? '' : ' tx-filter-chip--off'}`}
            aria-pressed={active}
            // Day boundaries need the browser clock/timezone, so wait for `now` on mount.
            disabled={now == null}
            title={now != null ? formatDay(localDayRange(now, day).start) : undefined}
            onClick={() => onChange(active ? 'all' : day)}
          >
            {DAY_FILTER_LABELS[day]}
          </button>
        );
      })}
    </>
  );
}

export type BuyDay = { date: Date; count: number; amount: number; value: number; avgPrice: number };

/**
 * Buy totals grouped by local calendar day (transfer legs skipped), and the days with the
 * largest / smallest USD bought. On a tie the most recent day wins. `null`s when no buys.
 */
export function buyDayExtremes(transactions: CoinTransaction[]): { most: BuyDay | null; least: BuyDay | null } {
  const byDay = new Map<string, BuyDay>();
  for (const tx of transactions) {
    if (tx.type !== 'buy' || isTransferTransaction(tx)) continue;
    const t = new Date(tx.transactedAt);
    const key = `${t.getFullYear()}-${t.getMonth()}-${t.getDate()}`;
    const day = byDay.get(key) ?? { date: new Date(t.getFullYear(), t.getMonth(), t.getDate()), count: 0, amount: 0, value: 0, avgPrice: 0 };
    day.count += 1;
    day.amount += tx.amount;
    day.value += tx.totalValue || tx.price * tx.amount;
    byDay.set(key, day);
  }
  let most: BuyDay | null = null;
  let least: BuyDay | null = null;
  for (const day of byDay.values()) {
    day.avgPrice = day.amount > 0 ? day.value / day.amount : 0;
    const newer = (other: BuyDay) => day.date.getTime() > other.date.getTime();
    if (!most || day.value > most.value || (day.value === most.value && newer(most))) most = day;
    if (!least || day.value < least.value || (day.value === least.value && newer(least))) least = day;
  }
  return { most, least };
}

function BuyDayCard({ label, day, coinId, emptyText = 'Chưa có lệnh mua trong chu kỳ hiện tại.' }: { label: string; day: BuyDay | null; coinId: string; emptyText?: string }) {
  return (
    <div
      style={{
        background: 'var(--panel-bg, rgba(255,255,255,0.04))',
        border: '1px solid var(--border)',
        borderRadius: '12px',
        padding: '1.25rem 1.5rem',
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', fontSize: '0.8rem', marginBottom: '0.5rem' }}>
        <span style={{ color: '#22c55e', fontWeight: 600 }}>{label}</span>
        <span style={{ color: 'var(--muted)' }}>{day ? `${day.count} lệnh` : ''}</span>
      </div>
      {day ? (
        <>
          <div style={{ fontSize: '0.85rem', color: 'var(--muted)', marginBottom: '0.15rem' }}>{formatDay(day.date)}</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{formatUsd(day.value)}</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.25rem 1rem', marginTop: '0.35rem', fontSize: '0.8rem', color: 'var(--muted)' }}>
            <span>{formatCrypto(day.amount, coinId)}</span>
            <span>
              Avg price: <span style={{ color: 'var(--text, inherit)', fontWeight: 600 }}>{formatCryptoPrice(day.avgPrice)}</span>
            </span>
          </div>
        </>
      ) : (
        <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>{emptyText}</div>
      )}
    </div>
  );
}

/** Biggest / smallest buy day of the given (current-cycle) transactions — not day-filtered. */
export function BuyDayExtremesCards({ transactions, coinId }: { transactions: CoinTransaction[]; coinId: string }) {
  const { most, least } = buyDayExtremes(transactions);
  return (
    <>
      <BuyDayCard label="Ngày mua nhiều nhất" day={most} coinId={coinId} />
      <BuyDayCard label="Ngày mua ít nhất" day={least} coinId={coinId} />
    </>
  );
}

/** Today's buys (local day) of the given (current-cycle) transactions, same layout as the buy-day cards. */
export function TodayBuyCard({ transactions, coinId, now }: { transactions: CoinTransaction[]; coinId: string; now: Date }) {
  const { most } = buyDayExtremes(filterByDay(transactions, 'today', now));
  return <BuyDayCard label="Today Buy" day={most} coinId={coinId} emptyText="Hôm nay chưa có lệnh mua." />;
}
