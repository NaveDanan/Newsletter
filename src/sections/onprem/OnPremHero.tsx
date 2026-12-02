import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, ServerStack01Icon } from '@hugeicons/core-free-icons';
import { memo } from 'react';
import { BadgeOverlay } from '@/components/editions/BadgeOverlay';
import { useLocale } from '@/contexts/LocaleContext';
import { cn } from '@/lib/utils';
import type { Newsletter } from '@/types/newsletter';

interface OnPremHeroProps {
  name: string;
  featuredNewsletter: Newsletter | null;
  onArticleClick: (newsletter: Newsletter) => void;
  onArticleIntent?: (newsletter: Newsletter) => void;
}

/** The On-Prem banner: the edition's identity first, then its newest article. */
export const OnPremHero = memo(function OnPremHero({ name, featuredNewsletter, onArticleClick, onArticleIntent }: OnPremHeroProps) {
  const { formatDate, isRTL, t } = useLocale();
  const featured = featuredNewsletter;

  return (
    <section className="mx-auto mb-6 w-full max-w-[1120px] px-4 pt-4 sm:px-6 lg:px-0">
      <div className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-[var(--shadow-card)]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,var(--primary-accent-glow),transparent_55%)] opacity-60" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'linear-gradient(var(--text-primary) 1px, transparent 1px), linear-gradient(90deg, var(--text-primary) 1px, transparent 1px)', backgroundSize: '28px 28px' }}
        />

        <div className="relative grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-12 lg:items-center">
          <div className="flex flex-col items-start text-start lg:col-span-5">
            <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--primary-accent)]/40 bg-[var(--primary-accent)]/10 px-3 py-1 text-xs font-bold text-[var(--primary-accent)]">
              <HugeiconsIcon icon={ServerStack01Icon} className="size-3.5" />
              {t('onprem.heroKicker')}
            </span>
            <h1 className="mb-3 text-3xl font-black leading-tight tracking-tight text-[var(--text-primary)] sm:text-4xl">{name}</h1>
            {featured ? (
              <>
                <p className="mb-1 text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">{t('hero.latestNewsletter')}</p>
                <h2 className="mb-2 text-lg font-extrabold leading-snug text-[var(--text-primary)] sm:text-xl" dir="auto">{featured.title}</h2>
                {featured.subtitle ? <p className="mb-5 line-clamp-3 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]" dir="auto">{featured.subtitle}</p> : null}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onArticleClick(featured)}
                    onPointerEnter={() => onArticleIntent?.(featured)}
                    onFocus={() => onArticleIntent?.(featured)}
                    className="btn-hire-me inline-flex items-center gap-2 text-sm"
                  >
                    {t('hero.readNewsletter')}
                    <HugeiconsIcon icon={ArrowRight01Icon} className={cn('size-4', isRTL && 'rtl-rotate-180')} />
                  </button>
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {formatDate(featured.publishedAt, { month: 'long', day: 'numeric', year: 'numeric' })} · {featured.author}
                  </span>
                </div>
              </>
            ) : (
              <p className="max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">{t('onprem.empty')}</p>
            )}
          </div>

          <div className="lg:col-span-7">
            <button
              type="button"
              disabled={!featured}
              onClick={() => featured && onArticleClick(featured)}
              onPointerEnter={() => featured && onArticleIntent?.(featured)}
              className="post-media-frame group relative block aspect-video w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-start shadow-2xl disabled:cursor-default"
            >
              <img
                fetchPriority="high"
                decoding="async"
                src={featured?.coverImage || '/hero_city_bg.jpg'}
                alt={featured?.title ?? name}
                className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-0 bg-linear-to-t/srgb from-black/60 via-black/10 to-transparent" />
              {featured ? <BadgeOverlay badgeIds={featured.badges} showNames size="sm" /> : null}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
});
