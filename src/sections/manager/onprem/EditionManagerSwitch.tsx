import { HugeiconsIcon } from '@hugeicons/react';
import { EDITION_ICONS } from '@/components/editions/EditionSwitcher';
import { useLocale } from '@/contexts/LocaleContext';
import { useEditionSettings } from '@/hooks/useOnPrem';
import { editionName } from '@/lib/editions';
import { cn } from '@/lib/utils';
import type { NewsletterEdition } from '@/types/onprem';

interface EditionManagerSwitchProps {
  edition: NewsletterEdition;
  onChange: (edition: NewsletterEdition) => void;
}

/** The "Internet Newsletter" / "On-Prem Newsletter" buttons; labels follow the configured names. */
export function EditionManagerSwitch({ edition, onChange }: EditionManagerSwitchProps) {
  const { locale, t } = useLocale();
  const { settings } = useEditionSettings();
  const buttons: { value: NewsletterEdition; key: string }[] = [
    { value: 'internet', key: 'manager.editions.internetButton' },
    { value: 'onprem', key: 'manager.editions.onpremButton' },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {buttons.map(({ value, key }) => {
        const active = value === edition;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            onClick={() => { if (!active) onChange(value); }}
            className={cn(
              'flex items-center gap-3 rounded-2xl border px-4 py-3 text-start transition-all',
              active
                ? 'border-[var(--primary-accent)] bg-[var(--primary-accent)]/12 shadow-xs'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--primary-accent)]/50',
            )}
          >
            <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', active ? 'bg-[var(--primary-accent)] text-[var(--accent-contrast)]' : 'bg-[var(--bg-pill)] text-[var(--text-secondary)]')}>
              <HugeiconsIcon icon={EDITION_ICONS[value]} className="size-5" />
            </span>
            <span className={cn('text-sm font-extrabold', active ? 'text-[var(--primary-accent)]' : 'text-[var(--text-primary)]')}>
              {t(key, { name: editionName(settings, value, locale) })}
            </span>
          </button>
        );
      })}
    </div>
  );
}
