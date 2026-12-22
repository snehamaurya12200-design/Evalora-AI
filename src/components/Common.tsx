import { useEffect, useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { FlaggedExcerpt } from '../types.ts';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none no-print"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.type === 'success'
            ? CheckCircle2
            : toast.type === 'error'
              ? AlertTriangle
              : Info;
        const toneClass =
          toast.type === 'success'
            ? 'border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100'
            : toast.type === 'error'
              ? 'border-red-200 dark:border-red-900/60 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100'
              : 'border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100';
        const iconColor =
          toast.type === 'success'
            ? 'text-[#15803D] dark:text-[#4ADE80]'
            : toast.type === 'error'
              ? 'text-[#B91C1C] dark:text-[#F87171]'
              : 'text-[#2563EB] dark:text-blue-400';

        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-sm transition-all ${toneClass}`}
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
            <span className="flex-1 leading-snug text-xs font-medium">{toast.message}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(toast.id)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 -mr-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
        onClick={() => {
          if (!busy) onCancel();
        }}
        aria-hidden="true"
      />
      <div className="relative z-10 max-w-md w-full bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 shadow-xl">
        <h3
          id="confirm-dialog-title"
          className="text-base font-semibold text-slate-900 dark:text-slate-100"
        >
          {title}
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {description}
        </p>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0B0F17] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className={`px-4 py-2 text-xs font-medium text-white rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${
              destructive
                ? 'bg-[#DC2626] hover:bg-[#B91C1C] focus-visible:ring-[#DC2626]'
                : 'bg-[#2563EB] hover:bg-[#1D4ED8] focus-visible:ring-[#2563EB]'
            }`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Safely highlights problematic verbatim excerpts returned by the evaluator
 * using pure React text nodes and <mark> elements (zero innerHTML).
 */
export function HighlightedResponse({
  text,
  excerpts,
}: {
  text: string;
  excerpts?: FlaggedExcerpt[];
}) {
  const segments = useMemo(() => {
    if (!excerpts || excerpts.length === 0) {
      return [{ text, excerpt: null as FlaggedExcerpt | null }];
    }

    const lowerText = text.toLowerCase();
    const matches: Array<{ start: number; end: number; excerpt: FlaggedExcerpt }> = [];

    for (const excerpt of excerpts) {
      const q = excerpt.quote.trim();
      if (q.length < 6) continue;
      const idx = lowerText.indexOf(q.toLowerCase());
      if (idx === -1) continue;
      const end = idx + q.length;
      const overlaps = matches.some((m) => idx < m.end && end > m.start);
      if (!overlaps) {
        matches.push({ start: idx, end, excerpt });
      }
    }

    if (matches.length === 0) {
      return [{ text, excerpt: null }];
    }

    matches.sort((a, b) => a.start - b.start);
    const out: Array<{ text: string; excerpt: FlaggedExcerpt | null }> = [];
    let cursor = 0;

    for (const match of matches) {
      if (match.start > cursor) {
        out.push({ text: text.slice(cursor, match.start), excerpt: null });
      }
      out.push({ text: text.slice(match.start, match.end), excerpt: match.excerpt });
      cursor = match.end;
    }

    if (cursor < text.length) {
      out.push({ text: text.slice(cursor), excerpt: null });
    }
    return out;
  }, [text, excerpts]);

  return (
    <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
      {segments.map((seg, idx) => {
        if (!seg.excerpt) {
          return <span key={idx}>{seg.text}</span>;
        }
        const styleClass =
          seg.excerpt.severity === 'high'
            ? 'bg-red-100/90 dark:bg-red-950/60 text-red-900 dark:text-red-200 border-b border-red-400 dark:border-red-500'
            : seg.excerpt.severity === 'medium'
              ? 'bg-amber-100/90 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-b border-amber-400 dark:border-amber-500'
              : 'bg-blue-100/80 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 border-b border-blue-400';

        return (
          <mark
            key={idx}
            title={`${seg.excerpt.severity.toUpperCase()}: ${seg.excerpt.issue}`}
            className={`rounded-sm px-0.5 cursor-help ${styleClass}`}
          >
            {seg.text}
          </mark>
        );
      })}
    </div>
  );
}
