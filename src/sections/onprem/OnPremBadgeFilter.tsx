import { memo } from 'react';
import { badgeName } from '@/lib/editions';
import { useLocale } from '@/contexts/LocaleContext';
import { useOnPremBadges } from '@/hooks/useOnPrem';
import { cn } from '@/lib/utils';

interface OnPremBadgeFilterProps {
  value: string;
  onChange: (badgeId: string) => void;
}

/** Narrows the On-Prem feed to one division or field. */
export const OnPremBadgeFilter = memo(function OnPremBadgeFilter({ value, onChange }: OnPremBadgeFilterProps) {
  const { locale, t } = useLocale();
  const { badges } = useOnPremBadges();
  const visible = badges.filter((badge) => !badge.hidden && badge.imageUrl);
  if (visible.length === 0) return null;

  const chip = (active: boolean) => cn(
    'flex shrink-0 items-center gap-2 rounded-full border py-1 text-xs font-semibold whitespace-nowrap transition-colors sm:text-sm',
    active
      ? 'border-[var(--primary-accent)] bg-[var(--primary-accent)] text-[var(--accent-contrast)]'
      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--primary-accent)]/60 hover:text-[var(--text-primary)]',
  );

  return (
    <div role="group" aria-label={t('onprem.filterLabel')} className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 scrollbar-hide">
      <button type="button" aria-pressed={!value} onClick={() => onChange('')} className={cn(chip(!value), 'px-4')}>
        {t('onprem.filterAll')}
      </button>
      {(['division', 'field'] as const).map((kind) => {
        const group = visible.filter((badge) => badge.kind === kind);
        if (group.length === 0) return null;
        return (
          <div key={kind} className="flex items-center gap-2">
            <span className="mx-1 h-5 w-px shrink-0 bg-[var(--border-subtle)]" aria-hidden="true" />
            <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{t(kind === 'division' ? 'onprem.divisions' : 'onprem.fields')}</span>
            {group.map((badge) => (
              <button
                key={badge.id}
                type="button"
                aria-pressed={value === badge.id}
                onClick={() => onChange(value === badge.id ? '' : badge.id)}
                className={cn(chip(value === badge.id), 'ps-1 pe-3')}
              >
                <img src={badge.imageUrl} alt="" className="size-6 rounded-full bg-white object-contain p-0.5" />
                <span dir="auto">{badgeName(badge, locale)}</span>
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
});
