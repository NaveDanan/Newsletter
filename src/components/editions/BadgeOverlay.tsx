import { memo } from 'react';
import { useLocale } from '@/contexts/LocaleContext';
import { useOnPremBadges } from '@/hooks/useOnPrem';
import { badgeName } from '@/lib/editions';
import { cn } from '@/lib/utils';

const SIZES = {
  sm: 'size-8 rounded-lg p-1',
  md: 'size-11 rounded-xl p-1.5',
  lg: 'size-14 rounded-2xl p-2',
} as const;

interface BadgeOverlayProps {
  badgeIds: string[];
  size?: keyof typeof SIZES;
  /** Shows each name next to its image; used on the large article cover. */
  showNames?: boolean;
  className?: string;
}

/**
 * The division/field images of an On-Prem article, pinned to the cover's top
 * end corner: top-right in English, top-left in Hebrew. The parent must be
 * positioned.
 */
export const BadgeOverlay = memo(function BadgeOverlay({ badgeIds, size = 'md', showNames = false, className }: BadgeOverlayProps) {
  const { isRTL, locale } = useLocale();
  const { badges } = useOnPremBadges(badgeIds.length > 0);
  const selected = badgeIds.flatMap((id) => badges.filter((badge) => badge.id === id && badge.imageUrl)).slice(0, 2);
  if (selected.length === 0) return null;

  return (
    <div className={cn('pointer-events-none absolute top-3 z-10 flex gap-2', isRTL ? 'left-3' : 'right-3', className)}>
      {selected.map((badge) => (
        <div
          key={badge.id}
          title={badgeName(badge, locale)}
          className={cn(
            'flex items-center gap-2 border border-white/40 bg-white/85 shadow-lg backdrop-blur-md dark:bg-black/55 dark:border-white/15',
            showNames ? 'rounded-2xl py-1.5 ps-1.5 pe-3' : SIZES[size],
          )}
        >
          <img
            src={badge.imageUrl}
            alt={badgeName(badge, locale)}
            loading="lazy"
            decoding="async"
            className={cn('object-contain', showNames ? cn(SIZES[size], 'p-0') : 'size-full')}
          />
          {showNames ? (
            <span className="text-xs font-bold text-[#171717] dark:text-white" dir="auto">{badgeName(badge, locale)}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
});
