export default function StatTile({ icon: Icon, tone = 'accent', label, value, hint, meter }) {
  const hasMeter = typeof meter === 'number';

  return (
    <div className="stat-card fade-up">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-wide text-muted">{label}</p>
          <p className="stat-value mt-1.5">{value}</p>
        </div>
        <span className={`stat-icon stat-icon-${tone}`}>
          <Icon size={18} strokeWidth={1.8} />
        </span>
      </div>

      {hasMeter ? (
        <div className="mt-2.5">
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--warning-soft)]">
            <div
              className="h-full rounded-full bg-[var(--warning)] transition-[width] duration-500"
              style={{ width: `${Math.min(100, Math.max(0, meter))}%` }}
            />
          </div>
          <p className="mt-1.5 truncate text-[11px] text-muted" title={hint}>
            {hint}
          </p>
        </div>
      ) : (
        <p className="mt-2 truncate text-[11px] text-muted" title={hint}>
          {hint}
        </p>
      )}
    </div>
  );
}
