import { HugeiconsIcon } from '@hugeicons/react';
import { SparklesIcon } from '@hugeicons/core-free-icons';
import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useLocale } from '@/contexts/LocaleContext';
import { useEditionSettings } from '@/hooks/useOnPrem';
import { dismissEditionAnnouncement, editionName, shouldShowEditionAnnouncement } from '@/lib/editions';
import { NEWSLETTER_EDITIONS } from '@/types/onprem';
import { EDITION_ICONS } from './EditionSwitcher';

/**
 * Announces the two homepages to every visitor. Without "Do not show this
 * again" it returns in the next browser session.
 */
export function EditionAnnouncementDialog() {
  const { locale, t } = useLocale();
  const { settings } = useEditionSettings();
  const [open, setOpen] = useState(shouldShowEditionAnnouncement);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const names = { internet: editionName(settings, 'internet', locale), onprem: editionName(settings, 'onprem', locale) };

  const close = () => {
    dismissEditionAnnouncement(dontShowAgain);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
      <DialogContent
        showCloseButton={false}
        className="overflow-hidden rounded-3xl border-[var(--border-subtle)] bg-[var(--bg-card)] p-0 text-[var(--text-primary)] sm:max-w-md"
      >
        <div className="relative overflow-hidden bg-[var(--primary-accent)]/12 px-6 pt-7 pb-6">
          <div className="pointer-events-none absolute -top-10 -end-10 size-40 rounded-full bg-[var(--primary-accent-glow)] blur-3xl" />
          <span className="relative inline-flex items-center gap-1.5 rounded-full bg-[var(--primary-accent)] px-3 py-1 text-xs font-bold text-[var(--accent-contrast)]">
            <HugeiconsIcon icon={SparklesIcon} className="size-3.5" />
            {t('editions.announcement.badge')}
          </span>
          <div className="relative mt-5 grid grid-cols-2 gap-3">
            {NEWSLETTER_EDITIONS.map((edition) => (
              <div key={edition} className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-4 text-center shadow-xs">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--primary-accent)]/15 text-[var(--primary-accent)]">
                  <HugeiconsIcon icon={EDITION_ICONS[edition]} className="size-5" />
                </span>
                <span className="text-sm font-extrabold leading-tight">{names[edition]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 px-6 pt-5 text-start">
          <DialogTitle className="text-xl font-extrabold leading-snug">{t('editions.announcement.title')}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {t('editions.announcement.body', names)}
          </DialogDescription>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{t('editions.announcement.onpremHint', names)}</p>
        </div>

        <div className="flex flex-col-reverse items-stretch gap-4 px-6 pt-2 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--text-secondary)] select-none">
            <Checkbox checked={dontShowAgain} onCheckedChange={(checked) => setDontShowAgain(checked === true)} />
            {t('editions.announcement.dontShow')}
          </label>
          <button type="button" autoFocus onClick={close} className="btn-hire-me px-6 py-2.5 text-sm">
            {t('editions.announcement.confirm')}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
