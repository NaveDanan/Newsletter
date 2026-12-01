import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, BookOpen01Icon, PlayCircleIcon } from '@hugeicons/core-free-icons';
import { memo } from 'react';
import { useLocale } from '@/contexts/LocaleContext';
import { useOnPremCards, useOnPremPages } from '@/hooks/useOnPrem';
import { cardDescription, cardTitle } from '@/lib/editions';
import { cn } from '@/lib/utils';
import type { OnPremCard, OnPremPageType } from '@/types/onprem';

const FALLBACK_ICONS: Partial<Record<OnPremPageType, typeof BookOpen01Icon>> = { wiki: BookOpen01Icon, media: PlayCircleIcon };

interface LinkCardProps {
  card: OnPremCard;
  pageType?: OnPremPageType;
  onOpen?: () => void;
}

/** One hyperlink card; also used as the live preview in Manage. */
export function OnPremLinkCard({ card, pageType, onOpen }: LinkCardProps) {
  const { isRTL, locale } = useLocale();
  const color = card.color || 'var(--primary-accent)';
  const icon = pageType ? FALLBACK_ICONS[pageType] : undefined;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex h-full min-h-[132px] flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-start shadow-xs transition-all hover:-translate-y-0.5 hover:border-[color:var(--card-color)] hover:shadow-[var(--shadow-card)]"
      style={{ '--card-color': color } as React.CSSProperties}
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 h-1" style={{ background: color }} />
      <span className="pointer-events-none absolute -end-8 -top-8 size-24 rounded-full opacity-15 blur-2xl transition-opacity group-hover:opacity-30" style={{ background: color }} />
      <span className="relative mb-3 flex size-10 items-center justify-center rounded-xl text-xl" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
        {card.image ? <img src={card.image} alt="" className="size-7 object-contain" /> : card.icon ? <span aria-hidden="true">{card.icon}</span> : icon ? <HugeiconsIcon icon={icon} className="size-5" /> : null}
      </span>
      <span className="relative mb-1 text-sm font-extrabold leading-snug text-[var(--text-primary)]" dir="auto">{cardTitle(card, locale)}</span>
      <span className="relative line-clamp-2 flex-1 text-xs leading-relaxed text-[var(--text-secondary)]" dir="auto">{cardDescription(card, locale)}</span>
      <HugeiconsIcon
        icon={ArrowRight01Icon}
        className={cn('relative mt-3 size-4 text-[var(--text-muted)] transition-transform group-hover:text-[color:var(--card-color)]', isRTL ? 'rtl-rotate-180 group-hover:-translate-x-1' : 'group-hover:translate-x-1')}
      />
    </button>
  );
}

interface OnPremLinkCardsProps {
  onOpenPage: (pageId: string) => void;
}

/** Admin-curated shortcuts to Page Builder pages. Hidden cards and cards whose page is unavailable are skipped. */
export const OnPremLinkCards = memo(function OnPremLinkCards({ onOpenPage }: OnPremLinkCardsProps) {
  const { t } = useLocale();
  const { cards } = useOnPremCards();
  const { pages } = useOnPremPages();
  const pageTypes = new Map(pages.map((page) => [page.id, page.type]));
  const visible = cards.filter((card) => !card.hidden && card.pageId && pageTypes.has(card.pageId));
  if (visible.length === 0) return null;

  return (
    <section aria-labelledby="onprem-quick-links" className="space-y-3">
      <h2 id="onprem-quick-links" className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">{t('onprem.quickLinks')}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {visible.map((card) => (
          <OnPremLinkCard key={card.id} card={card} pageType={pageTypes.get(card.pageId)} onOpen={() => onOpenPage(card.pageId)} />
        ))}
      </div>
    </section>
  );
});
