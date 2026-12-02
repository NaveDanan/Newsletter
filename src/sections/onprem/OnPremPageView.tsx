import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowLeft01Icon, BookOpen01Icon, PlayCircleIcon, SparklesIcon, Video01Icon } from '@hugeicons/core-free-icons';
import { useEffect, useMemo, useState } from 'react';
import { LanguageToggleButton } from '@/components/LanguageToggleButton';
import { NewsletterContent } from '@/components/newsletter/NewsletterContent';
import { useLocale } from '@/contexts/LocaleContext';
import { fetchPage, subscribeToOnPremChanges } from '@/lib/pocketbase/onprem';
import { mediaEmbed } from '@/lib/onprem-media';
import { cn } from '@/lib/utils';
import type { OnPremMediaItem, OnPremPage } from '@/types/onprem';
import '@/components/editor/EditorStyles.css';

interface OnPremPageViewProps {
  pageId: string;
  onBack: () => void;
}

export function OnPremPageView({ pageId, onBack }: OnPremPageViewProps) {
  const { formatDate, isRTL, t } = useLocale();
  const [state, setState] = useState<{ id: string; page: OnPremPage | null; failed: boolean }>({ id: '', page: null, failed: false });
  const [revision, setRevision] = useState(0);

  useEffect(() => subscribeToOnPremChanges(() => setRevision((value) => value + 1)), []);
  useEffect(() => {
    let cancelled = false;
    fetchPage(pageId).then(
      (page) => { if (!cancelled) setState({ id: pageId, page, failed: false }); },
      () => { if (!cancelled) setState({ id: pageId, page: null, failed: true }); },
    );
    return () => { cancelled = true; };
  }, [pageId, revision]);

  const page = state.id === pageId ? state.page : null;
  const failed = state.id === pageId && state.failed;

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-app)]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <button type="button" onClick={onBack} className="flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-pill-hover)] hover:text-[var(--text-primary)]">
            <HugeiconsIcon icon={ArrowLeft01Icon} className={cn('size-4', isRTL && 'rtl-rotate-180')} />
            {t('pages.back')}
          </button>
          <LanguageToggleButton />
        </div>
      </header>

      {failed ? (
        <p className="py-24 text-center text-sm font-semibold text-[var(--text-secondary)]">{t('pages.notFound')}</p>
      ) : !page ? (
        <p role="status" className="py-24 text-center text-sm font-semibold text-[var(--text-secondary)]">{t('pages.loading')}</p>
      ) : (
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          {page.status === 'draft' ? (
            <p className="mb-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-semibold text-amber-600 dark:text-amber-300">{t('pages.draftNotice')}</p>
          ) : null}
          {page.type === 'wiki' ? <WikiPage page={page} updatedLabel={t('manager.onprem.pages.updated', { date: formatDate(page.updated, { month: 'long', day: 'numeric', year: 'numeric' }) })} /> : null}
          {page.type === 'media' ? <MediaPage page={page} /> : null}
          {page.type === 'custom' ? (
            <div className="flex flex-col items-center gap-3 py-24 text-center">
              <HugeiconsIcon icon={SparklesIcon} className="size-10 text-[var(--primary-accent)]" />
              <h1 className="text-2xl font-extrabold" dir="auto">{page.title}</h1>
              <p className="text-sm text-[var(--text-secondary)]">{t('pages.comingSoon')}</p>
            </div>
          ) : null}
        </main>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Wiki
// ---------------------------------------------------------------------------

interface TocEntry { id: string; text: string; level: number }

/** Gives h2/h3 headings stable anchors and lists them for the contents rail. */
function withAnchors(html: string): { html: string; toc: TocEntry[] } {
  if (typeof DOMParser === 'undefined' || !html) return { html, toc: [] };
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const toc: TocEntry[] = [];
  const used = new Set<string>();
  doc.body.querySelectorAll('h2, h3').forEach((heading, index) => {
    const text = heading.textContent?.trim() ?? '';
    if (!text) return;
    let id = heading.id || `section-${index + 1}`;
    while (used.has(id)) id += '-1';
    used.add(id);
    heading.id = id;
    toc.push({ id, text, level: heading.tagName === 'H2' ? 2 : 3 });
  });
  return { html: doc.body.innerHTML, toc };
}

function WikiPage({ page, updatedLabel }: { page: OnPremPage; updatedLabel: string }) {
  const { t } = useLocale();
  const { html, toc } = useMemo(() => withAnchors(page.content), [page.content]);

  return (
    <article>
      <div className="mb-8 overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-[var(--shadow-card)]">
        {page.coverImage ? <img src={page.coverImage} alt="" className="h-48 w-full object-cover sm:h-64" /> : null}
        <div className="p-6 sm:p-8">
          <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--primary-accent)]/12 px-3 py-1 text-xs font-bold text-[var(--primary-accent)]">
            <HugeiconsIcon icon={BookOpen01Icon} className="size-3.5" />
            {t('manager.onprem.pages.type.wiki')}
          </span>
          <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-4xl" dir="auto">{page.title}</h1>
          {page.summary ? <p className="mt-3 max-w-3xl text-base leading-relaxed text-[var(--text-secondary)]" dir="auto">{page.summary}</p> : null}
          <p className="mt-4 text-xs font-medium text-[var(--text-muted)]">{updatedLabel}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_240px]">
        <NewsletterContent html={html} className="newsletter-article min-w-0" dir="auto" />
        {toc.length > 1 ? (
          <nav aria-label={t('pages.contents')} className="order-first lg:order-none">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 lg:sticky lg:top-20">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{t('pages.contents')}</p>
              <ol className="space-y-1.5 text-sm">
                {toc.map((entry) => (
                  <li key={entry.id} className={entry.level === 3 ? 'ps-4' : ''}>
                    <a href={`#${entry.id}`} className="block rounded-md text-[var(--text-secondary)] hover:text-[var(--primary-accent)]" dir="auto"
                      onClick={(event) => { event.preventDefault(); document.getElementById(entry.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
                      {entry.text}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>
        ) : null}
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Media (YouTube-style)
// ---------------------------------------------------------------------------

function Player({ item, page }: { item: OnPremMediaItem; page: OnPremPage }) {
  const embed = mediaEmbed(item, page.mediaFileUrls);
  if (embed.kind === 'youtube') {
    return (
      <iframe
        key={embed.src}
        src={embed.src}
        title={item.title || page.title}
        className="size-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    );
  }
  if (embed.kind === 'video') {
    return <video key={embed.src} src={embed.src} controls playsInline preload="metadata" className="size-full bg-black" />;
  }
  return null;
}

function MediaPage({ page }: { page: OnPremPage }) {
  const { t } = useLocale();
  const [activeId, setActiveId] = useState(page.media[0]?.id ?? '');
  const active = page.media.find((item) => item.id === activeId) ?? page.media[0];

  if (!active) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center">
        <HugeiconsIcon icon={Video01Icon} className="size-10 text-[var(--text-muted)]" />
        <h1 className="text-2xl font-extrabold" dir="auto">{page.title}</h1>
        <p className="text-sm text-[var(--text-secondary)]">{t('pages.noVideos')}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <div className="aspect-video overflow-hidden rounded-2xl bg-black shadow-[var(--shadow-card)]">
          <Player item={active} page={page} />
        </div>
        <h1 className="mt-4 text-xl font-extrabold leading-snug sm:text-2xl" dir="auto">{active.title || page.title}</h1>
        <div className="mt-3 rounded-2xl bg-[var(--bg-card)] p-4 text-sm">
          <p className="mb-1 font-bold text-[var(--text-primary)]" dir="auto">{page.title}</p>
          {active.description || page.summary ? (
            <p className="whitespace-pre-line leading-relaxed text-[var(--text-secondary)]" dir="auto">{active.description || page.summary}</p>
          ) : null}
        </div>
      </div>

      <aside className="min-w-0">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
          <div className="mb-2 flex items-baseline justify-between px-1">
            <p className="text-sm font-extrabold">{t('pages.upNext')}</p>
            <p className="text-xs text-[var(--text-muted)]">{t('pages.videoCount', { count: page.media.length })}</p>
          </div>
          <ol className="space-y-1">
            {page.media.map((item, index) => {
              const embed = mediaEmbed(item, page.mediaFileUrls);
              const isActive = item.id === active.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(item.id)}
                    aria-current={isActive}
                    className={cn('flex w-full gap-3 rounded-xl p-2 text-start transition-colors', isActive ? 'bg-[var(--primary-accent)]/12' : 'hover:bg-[var(--bg-pill-hover)]')}
                  >
                    <span className="w-4 shrink-0 self-center text-center text-xs font-semibold text-[var(--text-muted)]">{index + 1}</span>
                    <span className="relative flex aspect-video w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--bg-card-alt)]">
                      {embed.thumbnail ? <img src={embed.thumbnail} alt="" loading="lazy" className="size-full object-cover" /> : null}
                      <HugeiconsIcon icon={PlayCircleIcon} className={cn('absolute size-7 drop-shadow', embed.thumbnail ? 'text-white' : 'text-[var(--text-muted)]')} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('line-clamp-2 text-sm font-bold leading-snug', isActive ? 'text-[var(--primary-accent)]' : 'text-[var(--text-primary)]')} dir="auto">{item.title || `#${index + 1}`}</span>
                      {item.description ? <span className="mt-0.5 line-clamp-2 block text-xs text-[var(--text-muted)]" dir="auto">{item.description}</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </aside>
    </div>
  );
}
