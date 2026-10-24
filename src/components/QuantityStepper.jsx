'use client';

import { Minus, Plus } from 'lucide-react';

export default function QuantityStepper({
  id,
  value,
  onChange,
  min = 1,
  max = Infinity,
  disabled = false,
  label = '数量',
}) {
  const numeric = Number(value) || 0;
  const clamp = (next) => Math.max(min, Math.min(max, next));

  const step = (delta) => {
    if (disabled) return;
    onChange(clamp(numeric + delta));
  };

  return (
    <div
      className={`flex h-[2.625rem] items-stretch overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] transition-[border-color,box-shadow] focus-within:border-[var(--accent)] focus-within:shadow-[0_0_0_3px_var(--ring)] ${
        disabled ? 'opacity-60' : ''
      }`}
    >
      <button
        type="button"
        onClick={() => step(-1)}
        disabled={disabled || numeric <= min}
        className="flex w-9 shrink-0 items-center justify-center text-muted transition-colors hover:bg-[var(--bg-hover)] hover:text-strong disabled:cursor-not-allowed disabled:opacity-35"
        aria-label={`减少${label}`}
      >
        <Minus size={14} />
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={Number.isFinite(max) ? max : undefined}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        className="no-spinner w-full min-w-0 border-x border-[var(--border)] bg-transparent px-2 text-center text-sm font-semibold tabular-nums text-strong outline-none"
      />
      <button
        type="button"
        onClick={() => step(1)}
        disabled={disabled || numeric >= max}
        className="flex w-9 shrink-0 items-center justify-center text-muted transition-colors hover:bg-[var(--bg-hover)] hover:text-strong disabled:cursor-not-allowed disabled:opacity-35"
        aria-label={`增加${label}`}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}
