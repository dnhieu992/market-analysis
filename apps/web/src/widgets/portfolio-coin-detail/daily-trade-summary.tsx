'use client';

import type { CoinTransaction } from '@web/shared/api/types';
import { formatCryptoPrice } from '@web/shared/lib/format';
import { isTransferTransaction } from '@web/shared/lib/transfer';

export type DayFilter = 'all' | 'today' | 'yesterday';
export type SideSummary = { count: number; amount: number; value: number; avgPrice: number | null };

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

/**
 * Buy / sell totals. Transfer legs are bookkeeping moves, not trades, so they are skipped.
 * `avgPrice` is volume-weighted: total USD value / total quantity.
 */
export function summarizeSides(transactions: CoinTransaction[]): { buy: SideSummary; sell: SideSummary } {
  const acc = { buy: { count: 0, amount: 0, value: 0 }, sell: { count: 0, amount: 0, value: 0 } };
  for (const tx of transactions) {
    if (isTransferTransaction(tx)) continue;
    const side = acc[tx.type];
    side.count += 1;
    side.amount += tx.amount;
    side.value += tx.totalValue || tx.price * tx.amount;
  }
  const finish = (s: { count: number; amount: number; value: number }): SideSummary => ({
    ...s,
    avgPrice: s.amount > 0 ? s.value / s.amount : null,
  });
  return { buy: finish(acc.buy), sell: finish(acc.sell) };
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

export function DayFilterBar({ value, now, onChange }: { value: DayFilter; now: Date | null; onChange: (day: DayFilter) => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', padding: '0.25rem 0 0' }}>
      {(Object.keys(DAY_FILTER_LABELS) as DayFilter[]).map((day) => {
        const active = value === day;
        return (
          <button
            key={day}
            type="button"
            aria-pressed={active}
            // Day boundaries need the browser clock/timezone, so wait for `now` on mount.
            disabled={day !== 'all' && now == null}
            onClick={() => onChange(day)}
            style={{
              padding: '0.3rem 0.85rem',
              borderRadius: 999,
              fontSize: '0.8rem',
              cursor: 'pointer',
              border: '1px solid var(--border)',
              background: active ? 'var(--border)' : 'transparent',
              color: active ? 'inherit' : 'var(--muted)',
              fontWeight: active ? 600 : 500,
            }}
          >
            {DAY_FILTER_LABELS[day]}
          </button>
        );
      })}
      {value !== 'all' && now != null && (
        <span style={{ fontSize: '0.78rem', color: 'var(--muted)', marginLeft: '0.25rem' }}>
          {formatDay(localDayRange(now, value).start)}
        </span>
      )}
    </div>
  );
}

function TotalCard({ label, color, side, coinId }: { label: string; color: string; side: SideSummary; coinId: string }) {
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
        <span style={{ color, fontWeight: 600 }}>{label}</span>
        <span style={{ color: 'var(--muted)' }}>{side.count} lệnh</span>
      </div>
      <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{formatUsd(side.value)}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.25rem 1rem', marginTop: '0.35rem', fontSize: '0.8rem', color: 'var(--muted)' }}>
        <span>{formatCrypto(side.amount, coinId)}</span>
        <span>
          Avg price: <span style={{ color: 'var(--text, inherit)', fontWeight: 600 }}>{side.avgPrice != null ? formatCryptoPrice(side.avgPrice) : '—'}</span>
        </span>
      </div>
    </div>
  );
}

/** Total Buy / Total Sell cards for the (already day-filtered) transactions. */
export function TradeTotalsCards({ transactions, coinId }: { transactions: CoinTransaction[]; coinId: string }) {
  const { buy, sell } = summarizeSides(transactions);
  return (
    <div className="pc-day-totals">
      <TotalCard label="Total Buy" color="#22c55e" side={buy} coinId={coinId} />
      <TotalCard label="Total Sell" color="#ef4444" side={sell} coinId={coinId} />
    </div>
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

function BuyDayCard({ label, day, coinId }: { label: string; day: BuyDay | null; coinId: string }) {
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
        <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>Chưa có lệnh mua trong chu kỳ hiện tại.</div>
      )}
    </div>
  );
}

/** Biggest / smallest buy day of the given (current-cycle) transactions — not day-filtered. */
export function BuyDayExtremesCards({ transactions, coinId }: { transactions: CoinTransaction[]; coinId: string }) {
  const { most, least } = buyDayExtremes(transactions);
  return (
    <div className="pc-day-totals">
      <BuyDayCard label="Ngày mua nhiều nhất" day={most} coinId={coinId} />
      <BuyDayCard label="Ngày mua ít nhất" day={least} coinId={coinId} />
    </div>
  );
}
