'use client';

import { useEffect } from 'react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';

const TONES = {
  success: { icon: CircleCheck, color: 'text-success' },
  error: { icon: CircleAlert, color: 'text-danger' },
  info: { icon: Info, color: 'text-accent' },
};

function Toast({ toast, onDismiss }) {
  useEffect(() => {
    const duration = toast.tone === 'error' ? 6000 : 4200;
    const timer = window.setTimeout(() => onDismiss(toast.id), duration);
    return () => window.clearTimeout(timer);
  }, [toast.id, toast.tone, onDismiss]);

  const tone = TONES[toast.tone] || TONES.info;
  const Icon = tone.icon;

  return (
    <div className="toast" role={toast.tone === 'error' ? 'alert' : 'status'}>
      <Icon size={18} className={`mt-0.5 shrink-0 ${tone.color}`} />
      <p className="min-w-0 flex-1 whitespace-pre-line text-[13px] leading-5 text-strong">
        {toast.message}
      </p>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="icon-btn icon-btn-ghost -mr-1 -mt-1 h-6 w-6 shrink-0 text-muted"
        aria-label="关闭提示"
      >
        <X size={14} />
      </button>
    </div>
  );
}

export default function ToastStack({ toasts, onDismiss }) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-4 top-20 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:top-24 sm:items-end"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <Toast toast={toast} onDismiss={onDismiss} />
        </div>
      ))}
    </div>
  );
}
