'use client';

import { PackageOpen } from 'lucide-react';

export default function EmptyState({ filtered = false, onClear }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] text-muted">
        <PackageOpen size={26} strokeWidth={1.6} />
      </div>
      <div>
        <p className="text-sm font-semibold text-strong">
          {filtered ? '未找到匹配的物料' : '物料库还是空的'}
        </p>
        <p className="mt-1 text-xs text-muted">
          {filtered ? '换个关键词，或清除当前筛选条件' : '点击「单条入库」添加第一条物料'}
        </p>
      </div>
      {filtered && onClear ? (
        <button type="button" className="btn btn-default mt-1 min-h-8 px-3 py-1 text-xs" onClick={onClear}>
          清除筛选
        </button>
      ) : null}
    </div>
  );
}
