'use client';

import { Copy, PackageMinus, PackagePlus, TriangleAlert } from 'lucide-react';
import EmptyState from './EmptyState';
import { LOW_STOCK_THRESHOLD, parseModifier, parseTimestamp } from '@/lib/format';

function QuantityBadge({ value }) {
  const quantity = Number(value) || 0;
  const low = quantity < LOW_STOCK_THRESHOLD;

  return (
    <span className={`badge tabular-nums ${low ? 'badge-danger' : 'badge-success'}`}>
      {low ? <TriangleAlert size={11} /> : null}
      {quantity}
    </span>
  );
}

export default function InventoryCardList({
  items,
  loading,
  hasAnyData,
  onInbound,
  onOutbound,
  onCopyCode,
  onClearFilters,
}) {
  return (
    <div className="space-y-3 p-3 md:hidden">
      {loading ? (
        Array.from({ length: 3 }).map((_, index) => (
          <div key={`skeleton-${index}`} className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="skeleton h-5 w-1/2" />
              <div className="skeleton h-6 w-10" />
            </div>
            <div className="mt-3 flex gap-2">
              <div className="skeleton h-5 w-16" />
              <div className="skeleton h-5 w-20" />
            </div>
            <div className="mt-3 skeleton h-4 w-2/3" />
            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="skeleton h-4 w-1/2" />
              <div className="skeleton h-8 w-20" />
            </div>
          </div>
        ))
      ) : items.length === 0 ? (
        <EmptyState filtered={hasAnyData} onClear={onClearFilters} />
      ) : (
        items.map((item, index) => {
          const modifier = parseModifier(item.修改人);
          const timestamp = parseTimestamp(item.修改时间);

          return (
            <article
              key={`${item.编号 || 'row'}-${index}`}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-strong" title={item.名称}>
                  {item.名称 || '—'}
                </h3>
                <QuantityBadge value={item.数量} />
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span
                  className="badge badge-info max-w-full truncate"
                  title={item.一级分类 || '未分类'}
                >
                  {item.一级分类 || '未分类'}
                </span>
                {item.编号 ? (
                  <button
                    type="button"
                    onClick={() => onCopyCode(item.编号)}
                    className="badge badge-neutral gap-1 font-mono font-medium transition-colors hover:text-accent"
                    title={`复制编号 ${item.编号}`}
                  >
                    {item.编号}
                    <Copy size={11} />
                  </button>
                ) : null}
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                <div className="flex min-w-0 items-baseline gap-1">
                  <dt className="shrink-0 text-muted">封装</dt>
                  <dd className="truncate font-mono text-secondary">{item.封装 || '—'}</dd>
                </div>
                <div className="flex min-w-0 items-baseline gap-1">
                  <dt className="shrink-0 text-muted">货架</dt>
                  <dd className="truncate font-mono text-secondary">{item.货架 || '—'}</dd>
                </div>
              </dl>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {modifier.name ? (
                      <>
                        <span className="avatar">{modifier.name.slice(0, 1)}</span>
                        <span className="truncate text-[11px] text-secondary">{modifier.name}</span>
                      </>
                    ) : (
                      <span className="text-[11px] text-muted">—</span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-[10px] tabular-nums text-muted">
                    {timestamp.date || '—'} {timestamp.time}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onInbound(item)}
                    className="btn btn-success min-h-8 px-3 py-1 text-xs"
                  >
                    <PackagePlus size={14} />
                    入库
                  </button>
                  <button
                    type="button"
                    onClick={() => onOutbound(item)}
                    className="btn btn-danger min-h-8 px-3 py-1 text-xs"
                  >
                    <PackageMinus size={14} />
                    出库
                  </button>
                </div>
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}
