import { HugeiconsIcon } from '@hugeicons/react';
import { SparklesIcon } from '@hugeicons/core-free-icons';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ACCENT_PRESETS, useTheme } from '@/context/ThemeContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useEditionSettings } from '@/hooks/useOnPrem';
import { dismissEditionAnnouncement, editionName, readDefaultEdition, shouldShowEditionAnnouncement } from '@/lib/editions';
import { cn } from '@/lib/utils';
import { NEWSLETTER_EDITIONS, type NewsletterEdition } from '@/types/onprem';
import { EDITION_ICONS } from './EditionSwitcher';
import './EditionAnnouncementDialog.css';

// The brush crosses the dialog in SWEEP_MS; the accent changes SWAP_MS in, as
// its bright leading stripes pass the middle, and the rim glints for GLINT_MS.
const SWEEP_MS = 600;
const SWAP_MS = 150;
const GLINT_MS = 260;
const FALLBACK_ACCENT = ACCENT_PRESETS.red.color;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function rgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function rgba(hex: string, alpha: number): string {
  return `rgba(${rgb(hex).join(', ')}, ${alpha})`;
}

/** Every accent shade the dialog uses, derived from one #RRGGBB color. */
function accentVars(hex: string): CSSProperties {
  const [r, g, b] = rgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return {
    '--intro-accent': hex,
    '--intro-accent-hover': `color-mix(in srgb, ${hex} 88%, white)`,
    '--intro-accent-bright': `color-mix(in srgb, ${hex} 55%, white)`,
    '--intro-accent-glow': rgba(hex, 0.5),
    '--intro-accent-glow-strong': rgba(hex, 0.68),
    '--intro-accent-soft': rgba(hex, 0.15),
    '--intro-accent-soft-hover': rgba(hex, 0.22),
    '--intro-accent-border': rgba(hex, 0.38),
    '--intro-accent-shadow': rgba(hex, 0.24),
    '--intro-focus': rgba(hex, 0.65),
    '--intro-contrast': luminance > 0.58 ? '#121214' : '#ffffff',
  } as CSSProperties;
}

function heroLayerStyle(hex: string, glowAt: string): CSSProperties {
  return {
    background: `radial-gradient(circle at ${glowAt} 14%, ${rgba(hex, 0.28)} 0%, ${rgba(hex, 0.09)} 42%, transparent 72%), `
      + `linear-gradient(180deg, color-mix(in srgb, ${hex} 13%, var(--bg-card)) 0%, color-mix(in srgb, ${hex} 7%, var(--bg-card)) 100%)`,
  };
}

function brushVars(hex: string): CSSProperties {
  return {
    '--b-core': hex,
    '--b-mid': `color-mix(in srgb, ${hex} 70%, white)`,
    '--b-light': `color-mix(in srgb, ${hex} 45%, white)`,
    '--b-bloom': rgba(hex, 0.72),
    '--b-bloom-deep': rgba(hex, 0.55),
  } as CSSProperties;
}

/** The edition the visitor is looking at, so the dialog opens on its colors. */
function currentEdition(): NewsletterEdition {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/onprem') return 'onprem';
  if (path === '/internet') return 'internet';
  return readDefaultEdition();
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface Sweep {
  id: number;
  edition: NewsletterEdition;
  fromRight: boolean;
}

/**
 * Announces the two homepages to every visitor. Each edition card can be
 * clicked to preview that edition's accent: a bright brush sweeps across the
 * dialog and the colors change as it passes. Without "Do not show this again"
 * the dialog returns in the next browser session.
 */
export function EditionAnnouncementDialog() {
  const { isRTL, locale, t } = useLocale();
  const { accentKey, customHex } = useTheme();
  const { settings } = useEditionSettings();
  const [open, setOpen] = useState(shouldShowEditionAnnouncement);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [selected, setSelected] = useState<NewsletterEdition>(currentEdition);
  const [shown, setShown] = useState<NewsletterEdition>(selected);
  const [sweep, setSweep] = useState<Sweep | null>(null);
  const [glinting, setGlinting] = useState(false);
  const timers = useRef<number[]>([]);
  const sweepCount = useRef(0);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

  const names = { internet: editionName(settings, 'internet', locale), onprem: editionName(settings, 'onprem', locale) };
  // Internet keeps the visitor's own accent; On-Prem uses the admin's, when set.
  const personalAccent = accentKey === 'custom' ? customHex : ACCENT_PRESETS[accentKey]?.color;
  const visitorAccent = personalAccent && HEX_COLOR.test(personalAccent) ? personalAccent : FALLBACK_ACCENT;
  const accents: Record<NewsletterEdition, string> = { internet: visitorAccent, onprem: settings.onpremAccent ?? visitorAccent };

  const close = () => {
    dismissEditionAnnouncement(dontShowAgain);
    setOpen(false);
  };

  const choose = (edition: NewsletterEdition, index: number) => {
    if (edition === selected) return;
    setSelected(edition);
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
    setGlinting(false);
    if (prefersReducedMotion()) {
      setShown(edition);
      return;
    }
    // The brush starts from the side of the card that was clicked.
    const fromRight = isRTL ? index === 0 : index === NEWSLETTER_EDITIONS.length - 1;
    sweepCount.current += 1;
    setSweep({ id: sweepCount.current, edition, fromRight });
    timers.current.push(window.setTimeout(() => {
      setShown(edition);
      setGlinting(true);
      timers.current.push(window.setTimeout(() => setGlinting(false), GLINT_MS));
    }, SWAP_MS));
    timers.current.push(window.setTimeout(() => setSweep(null), SWEEP_MS + 20));
  };

  const onCardKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const next = (index + 1) % NEWSLETTER_EDITIONS.length;
    cardRefs.current[next]?.focus();
    choose(NEWSLETTER_EDITIONS[next], next);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
      <DialogContent
        showCloseButton={false}
        overlayClassName="edition-intro-scrim"
        className={cn('edition-intro', glinting && 'is-glinting')}
        style={accentVars(accents[shown])}
      >
        <section className="edition-intro-hero">
          {NEWSLETTER_EDITIONS.map((edition) => (
            <div
              key={edition}
              aria-hidden="true"
              className="edition-intro-hero-layer"
              data-active={shown === edition}
              style={heroLayerStyle(accents[edition], isRTL ? '12%' : '88%')}
            />
          ))}
          <div className="edition-intro-hero-content">
            <span className="edition-intro-badge">
              <HugeiconsIcon icon={SparklesIcon} className="size-3.5" />
              {t('editions.announcement.badge')}
            </span>
            <div role="radiogroup" aria-label={t('editions.announcement.preview')} className="edition-intro-grid">
              {NEWSLETTER_EDITIONS.map((edition, index) => (
                <button
                  key={edition}
                  ref={(element) => { cardRefs.current[index] = element; }}
                  type="button"
                  role="radio"
                  aria-checked={selected === edition}
                  tabIndex={selected === edition ? 0 : -1}
                  onClick={() => choose(edition, index)}
                  onKeyDown={(event) => onCardKeyDown(event, index)}
                  className={cn('edition-intro-card', selected === edition && 'is-selected')}
                >
                  <span className="edition-intro-icon">
                    <HugeiconsIcon icon={EDITION_ICONS[edition]} className="size-[22px]" />
                  </span>
                  <span className="edition-intro-card-label" dir="auto">{names[edition]}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="edition-intro-body">
          <DialogTitle className="edition-intro-title">{t('editions.announcement.title')}</DialogTitle>
          <DialogDescription className="edition-intro-text">{t('editions.announcement.body', names)}</DialogDescription>
          <p className="edition-intro-text">{t('editions.announcement.onpremHint', names)}</p>

          <footer className="edition-intro-footer">
            <label className="edition-intro-check">
              <input
                type="checkbox"
                className="edition-intro-check-input"
                checked={dontShowAgain}
                onChange={(event) => setDontShowAgain(event.target.checked)}
              />
              <span className="edition-intro-check-box" aria-hidden="true">
                <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                  <path d="M2.5 6.2L4.9 8.6L9.6 3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="edition-intro-check-label">{t('editions.announcement.dontShow')}</span>
            </label>
            <button type="button" autoFocus onClick={close} className="edition-intro-cta">
              {t('editions.announcement.confirm')}
            </button>
          </footer>
        </section>

        {sweep ? (
          <div
            key={sweep.id}
            aria-hidden="true"
            className={cn('edition-intro-brush', sweep.fromRight ? 'sweep-from-right' : 'sweep-from-left')}
            style={brushVars(accents[sweep.edition])}
          >
            <div className="edition-intro-brush-band">
              <div className="edition-intro-brush-bloom" />
              <div className="edition-intro-brush-stripes">
                {Array.from({ length: 8 }, (_, stripe) => <span key={stripe} />)}
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
