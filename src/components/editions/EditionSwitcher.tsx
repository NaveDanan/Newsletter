import { HugeiconsIcon } from '@hugeicons/react';
import { Globe02Icon, ServerStack01Icon, StarIcon } from '@hugeicons/core-free-icons';
import { toast } from 'sonner';
import { useLocale } from '@/contexts/LocaleContext';
import { useDefaultEdition, useEditionSettings } from '@/hooks/useOnPrem';
import { editionName } from '@/lib/editions';
import { cn } from '@/lib/utils';
import { NEWSLETTER_EDITIONS, type NewsletterEdition } from '@/types/onprem';

export const EDITION_ICONS = { internet: Globe02Icon, onprem: ServerStack01Icon } as const;

interface EditionSwitcherProps {
  edition: NewsletterEdition;
  onChange: (edition: NewsletterEdition) => void;
}

/** Switches between the two homepages and pins one as this device's default. */
export function EditionSwitcher({ edition, onChange }: EditionSwitcherProps) {
  const { locale, t } = useLocale();
  const { settings } = useEditionSettings();
  const [defaultEdition, setDefaultEdition] = useDefaultEdition();
  const isDefault = defaultEdition === edition;

  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6 lg:px-0">
      <div role="tablist" aria-label={t('editions.switcherLabel')} className="flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1 shadow-xs">
        {NEWSLETTER_EDITIONS.map((value) => {
          const active = value === edition;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(value)}
              className={cn(
                'flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-all sm:text-sm',
                active
                  ? 'bg-[var(--primary-accent)] text-[var(--accent-contrast)] shadow-md'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-hover)] hover:text-[var(--text-primary)]',
              )}
            >
              <HugeiconsIcon icon={EDITION_ICONS[value]} className="size-4" />
              <span>{editionName(settings, value, locale)}</span>
              {defaultEdition === value ? <HugeiconsIcon icon={StarIcon} className="size-3 fill-current opacity-80" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={isDefault}
        onClick={() => {
          setDefaultEdition(edition);
          toast.success(t('editions.defaultSaved', { name: editionName(settings, edition, locale) }));
        }}
        className={cn(
          'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
          isDefault
            ? 'cursor-default border-transparent text-[var(--text-muted)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--primary-accent)] hover:text-[var(--primary-accent)]',
        )}
      >
        <HugeiconsIcon icon={StarIcon} className={cn('size-3.5', isDefault && 'fill-current text-[var(--primary-accent)]')} />
        {isDefault ? t('editions.isDefault') : t('editions.setDefault')}
      </button>
    </div>
  );
}
