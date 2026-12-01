import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

// Small building blocks shared by the On-Prem management panels.

export function Panel({ title, description, actions, children, className }: { title: string; description?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('feed-post-card space-y-5 p-5 sm:p-6', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-2xl">
          <h3 className="text-base font-extrabold text-[var(--text-primary)]">{title}</h3>
          {description ? <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={cn('block space-y-1.5', className)}>
      <span className="block text-xs font-bold text-[var(--text-secondary)]">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-[var(--text-muted)]">{hint}</span> : null}
    </label>
  );
}

export const inputClass = 'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--primary-accent)] focus:outline-hidden';

export function StatusPill({ tone, children }: { tone: 'success' | 'muted' | 'warning'; children: ReactNode }) {
  return (
    <span className={cn(
      'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold',
      tone === 'success' && 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
      tone === 'muted' && 'bg-[var(--bg-pill)] text-[var(--text-muted)]',
      tone === 'warning' && 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
    )}>
      {children}
    </span>
  );
}
