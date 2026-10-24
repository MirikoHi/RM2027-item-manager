'use client';

import { Loader2, PackageMinus, TriangleAlert } from 'lucide-react';
import Modal from './Modal';
import QuantityStepper from './QuantityStepper';
import { LOW_STOCK_THRESHOLD } from '@/lib/format';

export default function OutboundDialog({
  item,
  quantity,
  onQuantityChange,
  onClose,
  onConfirm,
  isSubmitting,
}) {
  if (!item) return null;

  const current = Number(item.数量) || 0;
  const requested = Number(quantity) || 0;
  const remaining = Math.max(0, current - requested);
  const tooMany = requested > current;
  const invalid = requested <= 0 || tooMany;
  const remainingPercent = current > 0 ? (remaining / current) * 100 : 0;
  const quickValues = [...new Set([1, 5, 10].filter((value) => value <= current).concat(current > 0 ? [current] : []))];

  return (
    <Modal
      open
      onClose={onClose}
      title="单项出库"
      description="从当前库存中扣减指定数量"
      icon={<PackageMinus size={18} />}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-default" onClick={onClose} disabled={isSubmitting}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-danger-solid"
            onClick={onConfirm}
            disabled={invalid || isSubmitting}
          >
            {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <PackageMinus size={16} />}
            {isSubmitting ? '出库中' : '确认出库'}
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
        <label htmlFor="outbound-quantity" className="mb-1.5 block text-sm font-medium text-secondary">
          出库数量
        </label>
        <QuantityStepper
          id="outbound-quantity"
          value={quantity}
          onChange={onQuantityChange}
          min={1}
          max={current}
          label="出库数量"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {quickValues.map((value) => (
            <button
              key={value}
              type="button"
              className="chip min-h-7 px-2.5 text-[11px]"
              onClick={() => onQuantityChange(value)}
            >
              {value === current && !([1, 5, 10].includes(current)) ? '全部' : value}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">出库后剩余</span>
          <span className={`font-semibold tabular-nums ${remaining < LOW_STOCK_THRESHOLD ? 'text-warning' : 'text-strong'}`}>
            {invalid ? '—' : remaining}
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${
              remaining < LOW_STOCK_THRESHOLD ? 'bg-[var(--warning)]' : 'bg-[var(--accent)]'
            }`}
            style={{ width: `${invalid ? 0 : Math.max(0, Math.min(100, remainingPercent))}%` }}
          />
        </div>
        {tooMany ? (
          <p className="mt-2 flex items-center gap-1 text-[11px] text-danger">
            <TriangleAlert size={12} />
            出库数量不能超过当前库存
          </p>
        ) : requested > 0 && remaining < LOW_STOCK_THRESHOLD ? (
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
