'use client';

import { Loader2, PackageMinus, PackagePlus, TriangleAlert } from 'lucide-react';
import Modal from './Modal';
import QuantityStepper from './QuantityStepper';
import { LOW_STOCK_THRESHOLD } from '@/lib/format';

export default function StockAdjustDialog({
  mode,
  item,
  quantity,
  onQuantityChange,
  onClose,
  onConfirm,
  isSubmitting,
}) {
  if (!item) return null;

  const isInbound = mode === 'inbound';
  const current = Number(item.数量) || 0;
  const requested = Number(quantity) || 0;
  const after = isInbound ? current + requested : Math.max(0, current - requested);
  const tooMany = !isInbound && requested > current;
  const invalid = requested <= 0 || tooMany;
  const lowAfter = after < LOW_STOCK_THRESHOLD;

  const quickValues = isInbound
    ? [1, 5, 10, 50]
    : [...new Set([1, 5, 10].filter((value) => value <= current).concat(current > 0 ? [current] : []))];

  const currentPercent = after > 0 ? Math.min(100, (current / after) * 100) : 0;
  const remainingPercent = current > 0 ? (after / current) * 100 : 0;

  return (
    <Modal
      open
      onClose={onClose}
      title={isInbound ? '单项入库' : '单项出库'}
      description={isInbound ? '在当前库存基础上增加指定数量' : '从当前库存中扣减指定数量'}
      icon={isInbound ? <PackagePlus size={18} /> : <PackageMinus size={18} />}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-default" onClick={onClose} disabled={isSubmitting}>
            取消
          </button>
          <button
            type="button"
            className={`btn ${isInbound ? 'btn-primary' : 'btn-danger-solid'}`}
            onClick={onConfirm}
            disabled={invalid || isSubmitting}
          >
            {isSubmitting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : isInbound ? (
              <PackagePlus size={16} />
            ) : (
              <PackageMinus size={16} />
            )}
            {isSubmitting ? (isInbound ? '入库中' : '出库中') : isInbound ? '确认入库' : '确认出库'}
          </button>
        </>
      }
    >
      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-strong" title={item.名称}>
              {item.名称 || '未命名'}
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
              {item.编号 || '无编号'} · {item.封装 || '无封装'}
            </p>
            <p className="mt-1 text-[11px] text-muted">货架 {item.货架 || '未登记'}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[11px] text-muted">当前库存</p>
            <p className="text-lg font-semibold tabular-nums text-strong">{current}</p>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="stock-adjust-quantity" className="mb-1.5 block text-sm font-medium text-secondary">
          {isInbound ? '入库数量' : '出库数量'}
        </label>
        <QuantityStepper
          id="stock-adjust-quantity"
          value={quantity}
          onChange={onQuantityChange}
          min={1}
          max={isInbound ? undefined : current}
          label={isInbound ? '入库数量' : '出库数量'}
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {quickValues.map((value) => (
            <button
              key={value}
              type="button"
              className="chip min-h-7 px-2.5 text-[11px]"
              onClick={() => onQuantityChange(value)}
            >
              {!isInbound && value === current && !([1, 5, 10].includes(current)) ? '全部' : value}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">{isInbound ? '入库后库存' : '出库后剩余'}</span>
          <span
            className={`font-semibold tabular-nums ${
              invalid ? 'text-muted' : lowAfter ? 'text-warning' : isInbound ? 'text-success' : 'text-strong'
            }`}
          >
            {invalid ? '—' : after}
          </span>
        </div>

        {isInbound ? (
          <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
            <div
              className="h-full bg-[var(--accent)] transition-[width] duration-300"
              style={{ width: `${invalid ? 0 : currentPercent}%` }}
            />
            <div
              className="h-full flex-1 bg-[var(--success)] transition-opacity duration-300"
              style={{ opacity: invalid ? 0 : 1 }}
            />
          </div>
        ) : (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${
                lowAfter ? 'bg-[var(--warning)]' : 'bg-[var(--accent)]'
              }`}
              style={{ width: `${invalid ? 0 : Math.max(0, Math.min(100, remainingPercent))}%` }}
            />
          </div>
        )}

        {tooMany ? (
          <p className="mt-2 flex items-center gap-1 text-[11px] text-danger">
            <TriangleAlert size={12} />
            出库数量不能超过当前库存
          </p>
        ) : isInbound ? (
          current < LOW_STOCK_THRESHOLD && !lowAfter ? (
            <p className="mt-2 flex items-center gap-1 text-[11px] text-success">
              <PackagePlus size={12} />
              入库后将脱离低库存状态
            </p>
          ) : lowAfter && requested > 0 ? (
            <p className="mt-2 flex items-center gap-1 text-[11px] text-warning">
              <TriangleAlert size={12} />
              入库后库存仍低于 {LOW_STOCK_THRESHOLD} 件
            </p>
          ) : (
            <p className="mt-2 text-[11px] text-muted">入库会立即写入 item.xlsx，且不可撤销。</p>
          )
        ) : requested > 0 && lowAfter ? (
          <p className="mt-2 flex items-center gap-1 text-[11px] text-warning">
            <TriangleAlert size={12} />
            出库后库存将低于 {LOW_STOCK_THRESHOLD} 件
          </p>
        ) : (
          <p className="mt-2 text-[11px] text-muted">出库会立即写入 item.xlsx，且不可撤销。</p>
        )}
      </div>
    </Modal>
  );
}
