import { memo } from 'react';
import { useLocale } from '@/contexts/LocaleContext';
import { useOnPremBadges } from '@/hooks/useOnPrem';
import { badgeName } from '@/lib/editions';
import { cn } from '@/lib/utils';

const SIZES = {
  xs: 'size-6',
  sm: 'size-8',
  md: 'size-11',
  lg: 'size-14',
} as const;

interface BadgeOverlayProps {
  badgeIds: string[];
  size?: keyof typeof SIZES;
  /** Reveals each name when its image is hovered; used on the large covers. */
  showNames?: boolean;
  className?: string;
}

/**
 * The division/field images of an On-Prem article, pinned to the cover's top
 * end corner: top-right in English, top-left in Hebrew. The images sit on the
 * cover without a backdrop. The parent must be positioned.
 */
export const BadgeOverlay = memo(function BadgeOverlay({ badgeIds, size = 'md', showNames = false, className }: BadgeOverlayProps) {
  const { isRTL, locale } = useLocale();
  const { badges } = useOnPremBadges(badgeIds.length > 0);
  const selected = badgeIds.flatMap((id) => badges.filter((badge) => badge.id === id && badge.imageUrl)).slice(0, 2);
  if (selected.length === 0) return null;

  return (
    <div className={cn('absolute top-3 z-10 flex gap-2', !showNames && 'pointer-events-none', isRTL ? 'left-3' : 'right-3', className)}>
      {selected.map((badge) => {
        const name = badgeName(badge, locale);
        const image = (
          <img
            src={badge.imageUrl}
            alt={showNames ? '' : name}
            loading="lazy"
            decoding="async"
            className={cn(SIZES[size], 'shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]')}
          />
        );
        if (!showNames) return <div key={badge.id}>{image}</div>;

        // The name sits on the side facing into the cover, so the image stays
        // in the corner while the name slides open beside it.
        return (
          <div
            key={badge.id}
            className="group/badge flex items-center rounded-full p-0.5 transition-[background-color,box-shadow] duration-300 ease-out hover:bg-black/60 hover:shadow-lg hover:backdrop-blur-md"
          >
            <span className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-300 ease-out group-hover/badge:grid-cols-[1fr]">
              <span className="overflow-hidden">
                <span className="block ps-3 pe-2 text-xs font-bold whitespace-nowrap text-white opacity-0 transition-opacity duration-200 group-hover/badge:opacity-100 group-hover/badge:delay-100">
                  <span dir="auto">{name}</span>
                </span>
              </span>
            </span>
            {image}
          </div>
        );
      })}
    </div>
  );
});
