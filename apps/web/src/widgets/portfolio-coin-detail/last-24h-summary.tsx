'use client';

import { useEffect, useState } from 'react';

import type { CoinTransaction } from '@web/shared/api/types';
import { isTransferTransaction } from '@web/shared/lib/transfer';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Re-evaluate the rolling window every minute so trades age out without a reload. */
const TICK_MS = 60 * 1000;

export type SideSummary = { count: number; amount: number; value: number };
export type Last24hSummary = { buy: SideSummary; sell: SideSummary };

/**
 * Buy / sell totals for trades whose `transactedAt` falls in the rolling window
 * `(now − 24h, now]`. Transfer legs are bookkeeping moves, not trades, so they are skipped.
 */
export function summarizeLast24h(transactions: CoinTransaction[], now: number): Last24hSummary {
  const empty = (): SideSummary => ({ count: 0, amount: 0, value: 0 });
  const summary: Last24hSummary = { buy: empty(), sell: empty() };
  const from = now - DAY_MS;
  for (const tx of transactions) {
    if (isTransferTransaction(tx)) continue;
    const t = new Date(tx.transactedAt).getTime();
    if (!(t > from && t <= now)) continue;
    const side = summary[tx.type];
    side.count += 1;
    side.amount += tx.amount;
    side.value += tx.totalValue || tx.price * tx.amount;
  }
  return summary;
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
}

function formatCrypto(value: number, coin: string): string {
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(value)} ${coin}`;
}

function SideBlock({ label, color, side, coinId }: { label: string; color: string; side: SideSummary; coinId: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: '0.8rem', fontWeight: 600, color }}>
        {label} · {side.count} {side.count === 1 ? 'order' : 'orders'}
      </div>
      <div style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '0.2rem' }}>{formatUsd(side.value)}</div>
      <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{formatCrypto(side.amount, coinId)}</div>
    </div>
  );
}

export function Last24hSummaryCard({ transactions, coinId }: { transactions: CoinTransaction[]; coinId: string }) {
  // `now` is set on mount (not during SSR) so server and client markup agree.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  if (now == null) return null;
  const { buy, sell } = summarizeLast24h(transactions, now);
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
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', marginBottom: '0.6rem' }}>
        <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>Last 24h activity</span>
        <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{buy.count + sell.count} orders total</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
        <SideBlock label="Bought" color="#22c55e" side={buy} coinId={coinId} />
        <SideBlock label="Sold" color="#ef4444" side={sell} coinId={coinId} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--muted)' }}>Net flow (buy − sell)</div>
          <div style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '0.2rem', color: net > 0 ? '#22c55e' : net < 0 ? '#ef4444' : undefined }}>
            {net > 0 ? '+' : net < 0 ? '−' : ''}{formatUsd(Math.abs(net))}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{formatCrypto(buy.amount - sell.amount, coinId)}</div>
        </div>
      </div>
    </div>
  );
}
