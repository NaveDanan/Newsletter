import { HugeiconsIcon } from '@hugeicons/react';
import { Tick02Icon } from '@hugeicons/core-free-icons';
import { toast } from 'sonner';
import { BadgeOverlay } from '@/components/editions/BadgeOverlay';
import { badgeName } from '@/lib/editions';
import { useLocale } from '@/contexts/LocaleContext';
import { useOnPremBadges } from '@/hooks/useOnPrem';
import { cn } from '@/lib/utils';

interface DivisionFieldPickerProps {
  value: string[];
  onChange: (badgeIds: string[]) => void;
  coverImage: string;
}

const MAX_BADGES = 2;

/** Picks up to two library images to overlay on an On-Prem cover. */
export function DivisionFieldPicker({ value, onChange, coverImage }: DivisionFieldPickerProps) {
  const { locale, t } = useLocale();
  const { badges, isLoading } = useOnPremBadges();
  // Hidden library entries stay selectable only if an article already uses them.
  const available = badges.filter((badge) => badge.imageUrl && (!badge.hidden || value.includes(badge.id)));

  const toggle = (id: string) => {
    if (value.includes(id)) { onChange(value.filter((current) => current !== id)); return; }
    if (value.length >= MAX_BADGES) { toast.error(t('manager.onprem.picker.limit')); return; }
    onChange([...value, id]);
  };

  return (
    <div className="space-y-4 rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h3 className="text-sm font-semibold text-[#171717]">{t('manager.onprem.picker.title')}</h3>
          <p className="text-xs text-[#737373]">{t('manager.onprem.picker.description')}</p>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold text-[#737373]">
          <span>{t('manager.onprem.picker.selected', { count: value.length })}</span>
          {value.length > 0 ? <button type="button" onClick={() => onChange([])} className="text-[var(--primary-accent)] hover:underline">{t('manager.onprem.picker.clear')}</button> : null}
        </div>
      </div>

      {!isLoading && available.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#E5E5E5] p-4 text-center text-sm text-[#737373]">{t('manager.onprem.picker.emptyLibrary')}</p>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_280px]">
          <div className="space-y-4">
            {(['division', 'field'] as const).map((kind) => {
              const group = available.filter((badge) => badge.kind === kind);
              if (group.length === 0) return null;
              return (
                <div key={kind} className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#737373]">{t(kind === 'division' ? 'onprem.divisions' : 'onprem.fields')}</p>
                  <div className="flex flex-wrap gap-2">
                    {group.map((badge) => {
                      const selected = value.includes(badge.id);
                      return (
                        <button
                          key={badge.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggle(badge.id)}
                          className={cn(
                            'relative flex items-center gap-2 rounded-xl border-2 bg-white py-1.5 ps-1.5 pe-3 text-sm font-semibold text-[#171717] transition-all',
                            selected ? 'border-[var(--primary-accent)] shadow-md' : 'border-transparent shadow-xs hover:border-[#E5E5E5]',
                            !selected && value.length >= MAX_BADGES && 'opacity-50',
                          )}
                        >
                          <img src={badge.imageUrl} alt="" className="size-9 rounded-lg object-contain" />
                          <span dir="auto">{badgeName(badge, locale)}</span>
                          {selected ? (
                            <span className="absolute -end-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-[var(--primary-accent)] text-[var(--accent-contrast)]">
                              <HugeiconsIcon icon={Tick02Icon} className="size-3" />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="relative aspect-video overflow-hidden rounded-xl border border-[#E5E5E5] bg-[#E5E5E5]">
            {coverImage ? <img src={coverImage} alt="" className="size-full object-cover" /> : null}
            <BadgeOverlay badgeIds={value} size="sm" />
          </div>
        </div>
      )}
    </div>
  );
}
