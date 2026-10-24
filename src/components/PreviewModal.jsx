'use client';

import { ArrowDownToLine, ArrowUpFromLine, Loader2 } from 'lucide-react';
import Modal from './Modal';

function PreviewField({ label, children }) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-[11px] text-muted">{label}</span>
      {children}
    </label>
  );
}

function deltaText(item) {
  if (item.status === 'insufficient') {
    return `需求 ${Number(item.数量) || 0} · 现有 ${item.currentQty}`;
  }
  if (item.status === 'notfound') return '库存中未找到';
  return `${item.currentQty} → ${item.afterQty}`;
}

export default function PreviewModal({
  preview,
  onClose,
  onToggleItem,
  onToggleAll,
  onUpdateField,
  onConfirm,
  isSubmitting,
}) {
  if (!preview) return null;

  const inbound = preview.action === 'inbound';
  const items = preview.items;
  const total = items.length;
  const checked = items.filter((item) => item.checked).length;
  const allOn = items.every((item) => item.disabled || item.checked);
  const someOn = items.some((item) => item.checked);
  const counts = {
    new: items.filter((item) => item.status === 'new').length,
    ok: items.filter((item) => item.status === 'ok').length,
    insufficient: items.filter((item) => item.status === 'insufficient').length,
    notfound: items.filter((item) => item.status === 'notfound').length,
  };

  const isEditable = (field) => inbound || field === '数量';
  const fieldClass = (field) =>
    `input-dark min-h-9 px-2 py-1 text-xs${
      isEditable(field) ? '' : ' cursor-not-allowed text-muted'
    }`;

  return (
    <Modal
      open
      onClose={onClose}
      title={preview.title}
      description={inbound ? '核对后将合并到现有库存' : '核对数量与库存后再确认出库'}
      icon={inbound ? <ArrowDownToLine size={18} /> : <ArrowUpFromLine size={18} />}
      size="xl"
      footer={
        <>
          <span className="mr-auto text-xs text-muted">
            已勾选 <span className="font-semibold text-strong">{checked}</span> / {total}
          </span>
          <button type="button" className="btn btn-default" onClick={onClose} disabled={isSubmitting}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={checked === 0 || isSubmitting}
            onClick={onConfirm}
          >
            {isSubmitting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : inbound ? (
              <ArrowDownToLine size={16} />
            ) : (
              <ArrowUpFromLine size={16} />
            )}
            确认{inbound ? '入库' : '出库'}（{checked}）
          </button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-secondary">
          <input
            type="checkbox"
            className="size-4 accent-[var(--accent)]"
            checked={allOn}
            ref={(element) => {
              if (element) element.indeterminate = someOn && !allOn;
            }}
            onChange={onToggleAll}
          />
          全选
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          {inbound ? (
            <>
              <span className="badge badge-info">新增 {counts.new}</span>
              <span className="badge badge-success">已存在 {counts.ok}</span>
            </>
          ) : (
            <>
              <span className="badge badge-success">可出库 {counts.ok}</span>
              <span className="badge badge-danger">缺货 {counts.insufficient}</span>
              <span className="badge badge-danger">未找到 {counts.notfound}</span>
            </>
          )}
        </div>
      </div>

      <div className="space-y-2">
        {items.map((item, index) => (
          <div
            key={`${item.名称 || 'item'}-${index}`}
            className={`rounded-xl border border-l-2 p-3 transition-colors ${
              item.disabled
                ? 'border-[var(--danger)]/40 border-l-[var(--danger)] bg-[var(--danger-soft)]'
                : 'border-[var(--border)] border-l-[var(--border-strong)] bg-[var(--bg-inset)]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <label
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center ${
                  item.disabled ? 'cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--accent)]"
                  checked={item.checked}
                  disabled={item.disabled}
                  onChange={() => onToggleItem(index)}
                  aria-label={`选择 ${item.名称 || `第 ${index + 1} 条`}`}
                />
              </label>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-strong">
                      {item.名称 || '未命名'}
                    </span>
                    {item.status === 'new' ? <span className="badge badge-info">新增</span> : null}
                    {item.status === 'insufficient' ? (
                      <span className="badge badge-danger">缺货</span>
                    ) : null}
                    {item.status === 'notfound' ? (
                      <span className="badge badge-danger">未找到</span>
                    ) : null}
                    {item.status === 'ok' ? (
                      <span className="badge badge-success">{inbound ? '已存在' : '可出库'}</span>
                    ) : null}
                  </div>
                  <span className="whitespace-nowrap font-mono text-[11px] text-accent">
                    {deltaText(item)}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2">
                  <PreviewField label="名称">
                    <input
                      className={fieldClass('名称')}
                      value={item.名称 ?? ''}
                      readOnly={!isEditable('名称')}
                      onChange={(event) => onUpdateField(index, '名称', event.target.value)}
                    />
                  </PreviewField>
                  <PreviewField label="数量">
                    <input
                      type="number"
                      min="1"
                      className={`${fieldClass('数量')} tabular-nums`}
                      value={item.数量 ?? ''}
                      onChange={(event) => onUpdateField(index, '数量', event.target.value)}
                    />
                  </PreviewField>
                  <PreviewField label="编号">
                    <input
                      className={`${fieldClass('编号')} font-mono`}
                      value={item.编号 ?? ''}
                      readOnly={!isEditable('编号')}
                      onChange={(event) => onUpdateField(index, '编号', event.target.value)}
                    />
                  </PreviewField>
                  <PreviewField label="封装">
                    <input
                      className={`${fieldClass('封装')} font-mono`}
                      value={item.封装 ?? ''}
                      readOnly={!isEditable('封装')}
                      onChange={(event) => onUpdateField(index, '封装', event.target.value)}
                    />
                  </PreviewField>
                  <PreviewField label="一级分类">
                    <input
                      className={fieldClass('一级分类')}
                      value={item.一级分类 ?? ''}
                      readOnly={!isEditable('一级分类')}
                      onChange={(event) => onUpdateField(index, '一级分类', event.target.value)}
                    />
                  </PreviewField>
                  <PreviewField label="货架">
                    <input
                      className={`${fieldClass('货架')} font-mono`}
                      value={item.货架 ?? ''}
                      readOnly={!isEditable('货架')}
                      onChange={(event) => onUpdateField(index, '货架', event.target.value)}
                    />
                  </PreviewField>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
