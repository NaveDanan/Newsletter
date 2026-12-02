import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowDown01Icon, Cancel01Icon, FilterHorizontalIcon, Tick02Icon } from '@hugeicons/core-free-icons';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { memo } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { badgeName, groupFieldsByDivision } from '@/lib/editions';
import { useLocale } from '@/contexts/LocaleContext';
import { useOnPremBadges } from '@/hooks/useOnPrem';
import { cn } from '@/lib/utils';
import type { OnPremBadge } from '@/types/onprem';

interface OnPremBadgeFilterProps {
  value: string[];
  onChange: (badgeIds: string[]) => void;
}

const SECTION_LABEL = 'px-2 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]';

/**
 * Narrows the On-Prem feed: "All", or any mix of divisions and fields picked
 * from one menu. Fields are listed under their division.
 */
export const OnPremBadgeFilter = memo(function OnPremBadgeFilter({ value, onChange }: OnPremBadgeFilterProps) {
  const { isRTL, locale, t } = useLocale();
  const { badges } = useOnPremBadges();
  const visible = badges.filter((badge) => !badge.hidden && badge.imageUrl);
  if (visible.length === 0) return null;

  const visibleIds = new Set(visible.map((badge) => badge.id));
  const divisions = visible.filter((badge) => badge.kind === 'division');
  // Group against the whole library so a hidden division still labels its fields.
  const fieldGroups = groupFieldsByDivision(badges)
    .map((group) => ({ ...group, fields: group.fields.filter((field) => visibleIds.has(field.id)) }))
    .filter((group) => group.fields.length > 0);
  const selected = visible.filter((badge) => value.includes(badge.id));

  const toggle = (id: string, checked: boolean) => {
    onChange(checked ? [...value.filter((current) => current !== id), id] : value.filter((current) => current !== id));
  };

  const chip = (active: boolean) => cn(
    'flex shrink-0 items-center gap-2 rounded-full border py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:text-sm',
    active
      ? 'border-[var(--primary-accent)] bg-[var(--primary-accent)] text-[var(--accent-contrast)]'
      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--primary-accent)]/60 hover:text-[var(--text-primary)]',
  );

  const renderOption = (badge: OnPremBadge) => {
    const checked = value.includes(badge.id);
    return (
      <DropdownMenuPrimitive.CheckboxItem
        key={badge.id}
        checked={checked}
        onCheckedChange={(next) => toggle(badge.id, next === true)}
        // Keep the menu open so several entries can be picked in a row.
        onSelect={(event) => event.preventDefault()}
        className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm text-[var(--text-primary)] outline-hidden select-none data-[highlighted]:bg-[var(--bg-pill-hover)]"
      >
        <span
          aria-hidden="true"
          className={cn(
            'flex size-4 shrink-0 items-center justify-center rounded-[5px] border-[1.5px] transition-colors',
            checked ? 'border-[var(--primary-accent)] bg-[var(--primary-accent)] text-[var(--accent-contrast)]' : 'border-[var(--text-muted)]',
          )}
        >
          {checked ? <HugeiconsIcon icon={Tick02Icon} className="size-3" strokeWidth={3} /> : null}
        </span>
        <img src={badge.imageUrl} alt="" className="size-6 shrink-0 object-contain" />
        <span className="min-w-0 flex-1 truncate" dir="auto">{badgeName(badge, locale)}</span>
      </DropdownMenuPrimitive.CheckboxItem>
    );
  };

  return (
    <div role="group" aria-label={t('onprem.filterLabel')} className="flex flex-wrap items-center gap-2">
      <button type="button" aria-pressed={value.length === 0} onClick={() => onChange([])} className={cn(chip(value.length === 0), 'px-4')}>
        {t('onprem.filterAll')}
      </button>

      <DropdownMenu dir={isRTL ? 'rtl' : 'ltr'} modal={false}>
        <DropdownMenuTrigger asChild>
          <button type="button" className={cn(chip(value.length > 0), 'ps-3 pe-2.5')}>
            <HugeiconsIcon icon={FilterHorizontalIcon} className="size-4" />
            {t('onprem.filterMenu')}
            {value.length > 0 ? (
              <span className="flex min-w-5 items-center justify-center rounded-full bg-[var(--accent-contrast)] px-1.5 text-[11px] font-bold leading-5 text-[var(--primary-accent)]">
                {value.length}
              </span>
            ) : null}
            <HugeiconsIcon icon={ArrowDown01Icon} className="size-4 opacity-70" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-[210] w-72 max-w-[calc(100vw-24px)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 shadow-[var(--shadow-card)]"
        >
          {divisions.length > 0 ? (
            <DropdownMenuPrimitive.Group>
              <DropdownMenuPrimitive.Label className={SECTION_LABEL}>{t('onprem.divisions')}</DropdownMenuPrimitive.Label>
              {divisions.map(renderOption)}
            </DropdownMenuPrimitive.Group>
          ) : null}
          {divisions.length > 0 && fieldGroups.length > 0 ? <DropdownMenuSeparator className="my-2 bg-[var(--border-subtle)]" /> : null}
          {fieldGroups.length > 0 ? (
            <DropdownMenuPrimitive.Group>
              <DropdownMenuPrimitive.Label className={SECTION_LABEL}>{t('onprem.fields')}</DropdownMenuPrimitive.Label>
              {fieldGroups.map(({ division, fields }) => (
                <div key={division?.id ?? 'unassigned'} role="presentation">
                  <p className="px-2 pt-1.5 pb-0.5 text-xs font-semibold text-[var(--text-secondary)]" dir="auto">
                    {division ? badgeName(division, locale) : t('onprem.noDivision')}
                  </p>
                  {fields.map(renderOption)}
                </div>
              ))}
            </DropdownMenuPrimitive.Group>
          ) : null}
          {value.length > 0 ? (
            <>
              <DropdownMenuSeparator className="my-2 bg-[var(--border-subtle)]" />
              <DropdownMenuItem onSelect={() => onChange([])} className="rounded-xl px-2 py-1.5 text-sm font-semibold text-[var(--primary-accent)] focus:bg-[var(--bg-pill-hover)] focus:text-[var(--primary-accent)]">
                {t('onprem.filterClear')}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      {selected.map((badge) => {
        const name = badgeName(badge, locale);
        return (
          <span key={badge.id} className="flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--primary-accent)]/40 bg-[var(--primary-accent)]/10 py-1 ps-1.5 pe-1 text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
            <img src={badge.imageUrl} alt="" className="size-5 object-contain" />
            <span dir="auto">{name}</span>
            <button
              type="button"
              aria-label={t('onprem.filterRemove', { name })}
              onClick={() => toggle(badge.id, false)}
              className="flex size-5 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--primary-accent)]/15 hover:text-[var(--text-primary)]"
            >
              <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
            </button>
          </span>
        );
      })}
    </div>
  );
});
