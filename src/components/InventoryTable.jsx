'use client';

import {
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Copy,
  PackageMinus,
  PackagePlus,
  TriangleAlert,
} from 'lucide-react';
import EmptyState from './EmptyState';
import { LOW_STOCK_THRESHOLD, parseModifier, parseTimestamp } from '@/lib/format';

const COLUMNS = [
  { label: '名称', key: '名称', width: 'w-[16%]' },
  { label: '封装', key: '封装', width: 'w-[10%]' },
  { label: '数量', key: '数量', width: 'w-[7%]' },
  { label: '编号', key: '编号', width: 'w-[11%]' },
  { label: '分类', key: '一级分类', width: 'w-[14%]' },
  { label: '货架', key: '货架', width: 'w-[8%]' },
  { label: '修改时间', key: '修改时间', width: 'w-[10%]' },
  { label: '修改人', key: '修改人', width: 'w-[10%]' },
];

function QuantityBadge({ value }) {
  const quantity = Number(value) || 0;
  const low = quantity < LOW_STOCK_THRESHOLD;

  return (
    <span
      className={`badge tabular-nums ${low ? 'badge-danger' : 'badge-success'}`}
      title={
        low
          ? `库存偏低（${quantity} < ${LOW_STOCK_THRESHOLD}）`
          : `库存 ${quantity}`
      }
    >
      {low ? <TriangleAlert size={11} /> : null}
      {quantity}
    </span>
  );
}

function Timestamp({ value }) {
  const { date, time, raw } = parseTimestamp(value);
  if (!raw) return <span className="text-muted">—</span>;
  if (!time) {
    return (
      <span className="text-xs text-secondary" title={raw}>
        {date}
      </span>
    );
  }

  return (
    <span className="flex flex-col leading-tight" title={raw}>
      <span className="text-xs text-secondary">{date}</span>
      <span className="text-[11px] tabular-nums text-muted">{time}</span>
    </span>
  );
}

function Modifier({ value }) {
  const { name, hash, raw } = parseModifier(value);
  if (!raw) return <span className="text-muted">—</span>;

  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5" title={hash ? `${name} · ${hash}` : name}>
      <span className="avatar">{name.slice(0, 1)}</span>
      <span className="truncate text-xs text-secondary">{name}</span>
    </span>
  );
}

export default function InventoryTable({
  items,
  loading,
  hasAnyData,
  sortKey,
  sortOrder,
  onSort,
  onInbound,
  onOutbound,
  onCopyCode,
  onClearFilters,
}) {
  return (
    <div className="hidden overflow-hidden md:block">
      <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
        <table className="w-full table-fixed border-collapse text-left" aria-busy={loading}>
          <thead>
            <tr>
              {COLUMNS.map((column) => {
                const active = sortKey === column.key;
                const ariaSort = active
                  ? sortOrder === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : 'none';

                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={ariaSort}
                    className={`table-header ${column.width}`}
                  >
                    <button
                      type="button"
                      onClick={() => onSort(column.key)}
                      className={`inline-flex w-full items-center gap-1 text-left transition-colors ${
                        active ? 'text-accent' : 'hover:text-strong'
                      }`}
                      title={`按${column.label}排序`}
                    >
                      {column.label}
                      {active ? (
                        sortOrder === 'asc' ? (
                          <ChevronUp size={12} />
                        ) : (
                          <ChevronDown size={12} />
                        )
                      ) : (
                        <ChevronsUpDown size={12} className="opacity-40" />
                      )}
                    </button>
                  </th>
                );
              })}
              <th
                scope="col"
                className="table-header sticky right-0 z-20 w-[14%] bg-[var(--bg-subtle)] shadow-[-10px_0_18px_-14px_rgba(0,0,0,0.45)]"
              >
                操作
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 6 }).map((_, rowIndex) => (
                <tr key={`skeleton-${rowIndex}`} className="table-row">
                  {Array.from({ length: 9 }).map((__, cellIndex) => (
                    <td key={cellIndex} className="table-cell">
                      <div
                        className={`skeleton h-4 ${
                          cellIndex === 2 ? 'w-8' : cellIndex === 0 ? 'w-3/4' : 'w-1/2'
                        }`}
                      />
                    </td>
                  ))}
                </tr>
              ))
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-0">
                  <EmptyState filtered={hasAnyData} onClear={onClearFilters} />
                </td>
              </tr>
            ) : (
              items.map((item, index) => (
                <tr key={`${item.编号 || 'row'}-${index}`} className="table-row group">
                  <td className="table-cell font-medium text-strong" title={item.名称}>
                    {item.名称 || '—'}
                  </td>
                  <td className="table-cell">
                    <span className="font-mono text-xs">{item.封装 || '—'}</span>
                  </td>
                  <td className="table-cell">
                    <QuantityBadge value={item.数量} />
                  </td>
                  <td className="table-cell">
                    {item.编号 ? (
                      <button
                        type="button"
                        onClick={() => onCopyCode(item.编号)}
                        className="group/code inline-flex max-w-full items-center gap-1.5 font-mono text-xs text-secondary transition-colors hover:text-accent"
                        title={`复制编号 ${item.编号}`}
                      >
                        <span className="truncate">{item.编号}</span>
                        <Copy
                          size={12}
                          className="shrink-0 opacity-0 transition-opacity group-hover/code:opacity-100"
                        />
                      </button>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="table-cell">
                    <span
                      className="badge badge-neutral max-w-full truncate"
                      title={item.一级分类 || '未分类'}
                    >
                      {item.一级分类 || '未分类'}
                    </span>
                  </td>
                  <td className="table-cell font-mono text-xs">
                    {item.货架 || <span className="text-muted">—</span>}
                  </td>
                  <td className="table-cell">
                    <Timestamp value={item.修改时间} />
                  </td>
                  <td className="table-cell">
                    <Modifier value={item.修改人} />
                  </td>
                  <td className="table-cell sticky right-0 z-10 bg-[var(--bg-surface)] shadow-[-10px_0_18px_-14px_rgba(0,0,0,0.45)] transition-colors group-hover:bg-[var(--bg-hover)]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onInbound(item)}
                        className="btn btn-success min-h-8 whitespace-nowrap px-2 py-1 text-xs"
                        title={`入库 ${item.名称}`}
                      >
                        <PackagePlus size={14} />
                        入库
                      </button>
                      <button
                        type="button"
                        onClick={() => onOutbound(item)}
                        className="btn btn-danger min-h-8 whitespace-nowrap px-2 py-1 text-xs"
                        title={`出库 ${item.名称}`}
                      >
                        <PackageMinus size={14} />
                        出库
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
