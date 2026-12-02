import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, ArrowDown01Icon, ArrowUp01Icon, Delete02Icon, Edit02Icon, EyeIcon, ViewOffIcon } from '@hugeicons/core-free-icons';
import { useState } from 'react';
import { toast } from 'sonner';
import { FileUploadZone } from '@/components/upload/FileUploadZone';
import { useLocale } from '@/contexts/LocaleContext';
import { useOnPremCards, useOnPremPages } from '@/hooks/useOnPrem';
import { createCard, deleteCard, updateCard, type CardInput } from '@/lib/pocketbase/onprem';
import { cn } from '@/lib/utils';
import { cardTitle } from '@/lib/editions';
import { downscaleImageDataUrl } from '@/lib/image-data-url';
import { OnPremLinkCard } from '@/sections/onprem/OnPremLinkCards';
import type { OnPremCard } from '@/types/onprem';
import { IconButton } from './BadgeLibraryPanel';
import { Field, Panel, StatusPill, inputClass } from './ui';

const COLORS = ['', '#00a3c4', '#2563eb', '#7c3aed', '#059669', '#ea580c', '#e11d48', '#475569'];

const emptyCard = (order: number): CardInput => ({ titleHe: '', titleEn: '', descriptionHe: '', descriptionEn: '', pageId: '', icon: '', color: '', image: '', hidden: false, order });

type CardStyle = 'icon' | 'image';
type Draft = CardInput & { id: string | null; style: CardStyle };

function draftFromCard({ id, ...card }: OnPremCard): Draft {
  return { id, ...card, style: card.image ? 'image' : 'icon' };
}

/** What the draft saves: the icon style keeps no image, so the card shows its icon and color. */
function cardInput(draft: Draft): CardInput {
  const { titleHe, titleEn, descriptionHe, descriptionEn, pageId, icon, color, image, hidden, order, style } = draft;
  return { titleHe, titleEn, descriptionHe, descriptionEn, pageId, icon, color, image: style === 'icon' ? '' : image, hidden, order };
}

/** Homepage hyperlink cards; each one opens a Page Builder page. */
export function LinkCardsPanel() {
  const { locale, t } = useLocale();
  const { cards } = useOnPremCards();
  const { pages } = useOnPremPages();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const pagesById = new Map(pages.map((page) => [page.id, page]));

  const update = (patch: Partial<Draft>) => setDraft((current) => current && ({ ...current, ...patch }));

  const setBackground = async (dataUrl: string) => {
    update({ image: dataUrl ? await downscaleImageDataUrl(dataUrl) : '' });
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.titleHe.trim() || !draft.titleEn.trim() || !draft.pageId) {
      toast.error(t('manager.onprem.cards.required'));
      return;
    }
    if (draft.style === 'image' && !draft.image) {
      toast.error(t('manager.onprem.cards.imageRequired'));
      return;
    }
    const { id } = draft;
    const input = cardInput(draft);
    setSaving(true);
    try {
      if (id) await updateCard(id, input); else await createCard(input);
      toast.success(t('manager.onprem.saved'));
      setDraft(null);
    } catch {
      toast.error(t('manager.onprem.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (card: OnPremCard) => {
    if (confirmDelete !== card.id) {
      setConfirmDelete(card.id);
      window.setTimeout(() => setConfirmDelete((current) => (current === card.id ? null : current)), 3000);
      return;
    }
    try { await deleteCard(card.id); toast.success(t('manager.onprem.deleted')); } catch { toast.error(t('manager.onprem.saveFailed')); }
  };

  const move = async (index: number, offset: -1 | 1) => {
    const current = cards[index], other = cards[index + offset];
    if (!other) return;
    try {
      await Promise.all([updateCard(current.id, { order: index + offset + 1 }), updateCard(other.id, { order: index + 1 })]);
    } catch { toast.error(t('manager.onprem.saveFailed')); }
  };

  const draftPage = draft?.pageId ? pagesById.get(draft.pageId) : undefined;

  return (
    <Panel
      title={t('manager.onprem.cards.title')}
      description={t('manager.onprem.cards.description')}
      actions={!draft ? (
        <button type="button" disabled={pages.length === 0} onClick={() => setDraft({ id: null, ...emptyCard(cards.length + 1), style: 'icon' })} className="btn-hire-me flex items-center gap-2 px-5 py-2 text-sm disabled:opacity-50">
          <HugeiconsIcon icon={Add01Icon} className="size-4" />
          {t('manager.onprem.cards.add')}
        </button>
      ) : null}
    >
      {pages.length === 0 ? <p className="text-sm font-semibold text-amber-600 dark:text-amber-300">{t('manager.onprem.cards.noPages')}</p> : null}

      {draft ? (
        <div className="grid grid-cols-1 gap-5 rounded-2xl border border-[var(--primary-accent)]/40 bg-[var(--bg-card-alt)] p-4 lg:grid-cols-[1fr_240px]">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('manager.onprem.cards.titleHe')}>
              <input dir="rtl" value={draft.titleHe} onChange={(event) => update({ titleHe: event.target.value })} className={inputClass} />
            </Field>
            <Field label={t('manager.onprem.cards.titleEn')}>
              <input dir="ltr" value={draft.titleEn} onChange={(event) => update({ titleEn: event.target.value })} className={inputClass} />
            </Field>
            <Field label={t('manager.onprem.cards.descriptionHe')}>
              <textarea dir="rtl" rows={2} value={draft.descriptionHe} onChange={(event) => update({ descriptionHe: event.target.value })} className={inputClass} />
            </Field>
            <Field label={t('manager.onprem.cards.descriptionEn')}>
              <textarea dir="ltr" rows={2} value={draft.descriptionEn} onChange={(event) => update({ descriptionEn: event.target.value })} className={inputClass} />
            </Field>
            <Field label={t('manager.onprem.cards.page')} className="sm:col-span-2" hint={draftPage?.status === 'draft' ? t('manager.onprem.cards.draftPage') : undefined}>
              <select value={draft.pageId} onChange={(event) => update({ pageId: event.target.value })} className={inputClass}>
                <option value="">{t('manager.onprem.cards.choosePage')}</option>
                {pages.map((page) => (
                  <option key={page.id} value={page.id}>
                    {page.title || page.id} · {t(`manager.onprem.pages.type.${page.type}`)}{page.status === 'draft' ? ` (${t('manager.onprem.pages.status.draft')})` : ''}
                  </option>
                ))}
              </select>
            </Field>
            <div className="space-y-1.5 sm:col-span-2">
              <span className="block text-xs font-bold text-[var(--text-secondary)]">{t('manager.onprem.cards.style')}</span>
              <div role="radiogroup" aria-label={t('manager.onprem.cards.style')} className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1">
                {(['icon', 'image'] as const).map((style) => (
                  <button
                    key={style}
                    type="button"
                    role="radio"
                    aria-checked={draft.style === style}
                    onClick={() => update({ style })}
                    className={cn(
                      'rounded-full px-4 py-1.5 text-sm font-semibold transition-colors',
                      draft.style === style ? 'bg-[var(--primary-accent)] text-[var(--accent-contrast)] shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {t(style === 'icon' ? 'manager.onprem.cards.styleIcon' : 'manager.onprem.cards.styleImage')}
                  </button>
                ))}
              </div>
            </div>
            {draft.style === 'icon' ? (
              <>
                <Field label={t('manager.onprem.cards.icon')}>
                  <input value={draft.icon} maxLength={8} placeholder="📘" onChange={(event) => update({ icon: event.target.value })} className={cn(inputClass, 'w-24 text-center text-lg')} />
                </Field>
                <Field label={t('manager.onprem.cards.color')}>
                  <div className="flex flex-wrap items-center gap-2">
                    {COLORS.map((color) => (
                      <button
                        key={color || 'accent'}
                        type="button"
                        aria-label={color || 'accent'}
                        onClick={() => update({ color })}
                        className={cn('size-7 rounded-full border-2', draft.color === color ? 'border-[var(--text-primary)]' : 'border-transparent')}
                        style={{ background: color || 'var(--primary-accent)' }}
                      />
                    ))}
                  </div>
                </Field>
              </>
            ) : (
              <div className="sm:col-span-2">
                <FileUploadZone value={draft.image} onChange={(dataUrl) => { void setBackground(dataUrl); }} label={t('manager.onprem.cards.uploadImage')} maxSize={5} />
              </div>
            )}
            <div className="flex gap-2 sm:col-span-2">
              <button type="button" onClick={save} disabled={saving} className="btn-hire-me px-5 py-2 text-sm disabled:opacity-50">{saving ? t('manager.onprem.saving') : t('manager.onprem.save')}</button>
              <button type="button" onClick={() => setDraft(null)} className="btn-secondary px-4 py-2 text-sm">{t('manager.onprem.cancel')}</button>
            </div>
          </div>
          <div className="space-y-2">
            <span className="block text-xs font-bold text-[var(--text-secondary)]">{t('manager.onprem.accent.preview')}</span>
            <OnPremLinkCard card={{ ...cardInput(draft), id: 'preview' }} pageType={draftPage?.type} />
          </div>
        </div>
      ) : null}

      {cards.length === 0 && !draft ? (
        <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-sm text-[var(--text-muted)]">{t('manager.onprem.cards.empty')}</p>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
          {cards.map((card, index) => {
            const page = pagesById.get(card.pageId);
            return (
              <li key={card.id} className={cn('flex items-center gap-3 p-3', card.hidden && 'opacity-60')}>
                {card.image ? (
                  <img src={card.image} alt="" className="size-10 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl text-lg" style={{ background: `color-mix(in srgb, ${card.color || 'var(--primary-accent)'} 18%, transparent)` }}>{card.icon || '🔗'}</span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[var(--text-primary)]" dir="auto">{cardTitle(card, locale)}</p>
                  <p className="truncate text-xs text-[var(--text-secondary)]" dir="auto">→ {page?.title ?? '—'}</p>
                </div>
                {card.hidden ? <StatusPill tone="muted">{t('manager.onprem.hidden')}</StatusPill> : null}
                {page?.status === 'draft' ? <StatusPill tone="warning">{t('manager.onprem.pages.status.draft')}</StatusPill> : null}
                <div className="flex items-center">
                  <IconButton label={t('manager.onprem.moveUp')} icon={ArrowUp01Icon} disabled={index === 0} onClick={() => move(index, -1)} />
                  <IconButton label={t('manager.onprem.moveDown')} icon={ArrowDown01Icon} disabled={index === cards.length - 1} onClick={() => move(index, 1)} />
                  <IconButton label={t('manager.onprem.hidden')} icon={card.hidden ? ViewOffIcon : EyeIcon} onClick={() => { void updateCard(card.id, { hidden: !card.hidden }).catch(() => toast.error(t('manager.onprem.saveFailed'))); }} />
                  <IconButton label={t('manager.onprem.edit')} icon={Edit02Icon} onClick={() => setDraft(draftFromCard(card))} />
                  <IconButton label={confirmDelete === card.id ? t('manager.onprem.confirmDelete') : t('manager.onprem.delete')} icon={Delete02Icon} danger={confirmDelete === card.id} onClick={() => remove(card)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
