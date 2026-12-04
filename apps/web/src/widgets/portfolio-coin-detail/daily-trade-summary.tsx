'use client';

import { useEffect, useState } from 'react';

import type { CoinTransaction } from '@web/shared/api/types';
import { formatCryptoPrice } from '@web/shared/lib/format';
import { isTransferTransaction } from '@web/shared/lib/transfer';

/** Re-evaluate every minute so the day rolls over at local midnight without a reload. */
const TICK_MS = 60 * 1000;

export type DayKey = 'today' | 'yesterday';
export type SideSummary = { count: number; amount: number; value: number; avgPrice: number | null };
export type DaySummary = { buy: SideSummary; sell: SideSummary; start: Date; end: Date };

/** `[start, end)` of a calendar day in the browser's local timezone. */
export function localDayRange(now: Date, day: DayKey): { start: Date; end: Date } {
  const offset = day === 'today' ? 0 : -1;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset + 1);
  return { start, end };
}

/**
 * Buy / sell totals for trades whose `transactedAt` falls on the given local calendar day.
 * Transfer legs are bookkeeping moves, not trades, so they are skipped.
 * `avgPrice` is volume-weighted: total USD value / total quantity.
 */
export function summarizeDay(transactions: CoinTransaction[], now: Date, day: DayKey): DaySummary {
  const { start, end } = localDayRange(now, day);
  const from = start.getTime();
  const to = end.getTime();
  const acc = { buy: { count: 0, amount: 0, value: 0 }, sell: { count: 0, amount: 0, value: 0 } };
  for (const tx of transactions) {
    if (isTransferTransaction(tx)) continue;
    const t = new Date(tx.transactedAt).getTime();
    if (t < from || t >= to) continue;
    const side = acc[tx.type];
    side.count += 1;
    side.amount += tx.amount;
    side.value += tx.totalValue || tx.price * tx.amount;
  }
  const finish = (s: { count: number; amount: number; value: number }): SideSummary => ({
    ...s,
    avgPrice: s.amount > 0 ? s.value / s.amount : null,
  });
  return { buy: finish(acc.buy), sell: finish(acc.sell), start, end };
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

function SideBlock({ label, color, side, coinId }: { label: string; color: string; side: SideSummary; coinId: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: '0.8rem', fontWeight: 600, color }}>
        {label} · {side.count} lệnh
      </div>
      <div style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '0.2rem' }}>{formatUsd(side.value)}</div>
      <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{formatCrypto(side.amount, coinId)}</div>
      <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: '0.15rem' }}>
        Giá TB: <span style={{ color: 'var(--text, inherit)', fontWeight: 600 }}>{side.avgPrice != null ? formatCryptoPrice(side.avgPrice) : '—'}</span>
      </div>
    </div>
  );
}

function DayTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      style={{
        padding: '0.2rem 0.7rem',
        borderRadius: 999,
        fontSize: '0.78rem',
        cursor: 'pointer',
        border: '1px solid var(--border)',
        background: active ? 'var(--border)' : 'transparent',
        color: active ? 'inherit' : 'var(--muted)',
        fontWeight: active ? 600 : 500,
      }}
    >
      {children}
    </button>
  );
}

export function DailyTradeSummaryCard({ transactions, coinId }: { transactions: CoinTransaction[]; coinId: string }) {
  // `now` is set on mount (not during SSR): the local timezone is only known in the browser.
  const [now, setNow] = useState<Date | null>(null);
  const [day, setDay] = useState<DayKey>('today');
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  if (now == null) return null;
  const { buy, sell, start } = summarizeDay(transactions, now, day);
  const net = buy.value - sell.value;

  return (
    <div
      className="pc-stat-grid__full"
      style={{
        background: 'var(--panel-bg, rgba(255,255,255,0.04))',
        border: '1px solid var(--border)',
        borderRadius: '12px',
        padding: '1.25rem 1.5rem',
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem 1rem', marginBottom: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <DayTab active={day === 'today'} onClick={() => setDay('today')}>Hôm nay</DayTab>
          <DayTab active={day === 'yesterday'} onClick={() => setDay('yesterday')}>Hôm qua</DayTab>
          <span style={{ fontSize: '0.78rem', color: 'var(--muted)', marginLeft: '0.25rem' }}>{formatDay(start)}</span>
        </div>
        <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{buy.count + sell.count} lệnh</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
        <SideBlock label="Đã mua" color="#22c55e" side={buy} coinId={coinId} />
        <SideBlock label="Đã bán" color="#ef4444" side={sell} coinId={coinId} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--muted)' }}>Net (mua − bán)</div>
          <div style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '0.2rem', color: net > 0 ? '#22c55e' : net < 0 ? '#ef4444' : undefined }}>
            {net > 0 ? '+' : net < 0 ? '−' : ''}{formatUsd(Math.abs(net))}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{formatCrypto(buy.amount - sell.amount, coinId)}</div>
        </div>
      </div>
    </div>
  );
}
