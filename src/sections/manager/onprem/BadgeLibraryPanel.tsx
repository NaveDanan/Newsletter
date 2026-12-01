import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, ArrowDown01Icon, ArrowUp01Icon, Delete02Icon, Edit02Icon, EyeIcon, ViewOffIcon } from '@hugeicons/core-free-icons';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useLocale } from '@/contexts/LocaleContext';
import { useOnPremBadges } from '@/hooks/useOnPrem';
import { createBadge, deleteBadge, updateBadge } from '@/lib/pocketbase/onprem';
import { cn } from '@/lib/utils';
import type { BadgeKind, OnPremBadge } from '@/types/onprem';
import { Field, Panel, StatusPill, inputClass } from './ui';

interface Draft {
  id: string | null;
  kind: BadgeKind;
  nameHe: string;
  nameEn: string;
  file: File | null;
  preview: string;
}

const emptyDraft = (kind: BadgeKind): Draft => ({ id: null, kind, nameHe: '', nameEn: '', file: null, preview: '' });

/** The predefined division and field images authors pick from. */
export function BadgeLibraryPanel() {
  const { t } = useLocale();
  const { badges } = useOnPremBadges();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (draft?.preview.startsWith('blob:')) URL.revokeObjectURL(draft.preview); }, [draft?.preview]);

  const save = async () => {
    if (!draft) return;
    if (!draft.nameHe.trim() || !draft.nameEn.trim() || (!draft.id && !draft.file)) {
      toast.error(t('manager.onprem.library.required'));
      return;
    }
    setSaving(true);
    try {
      if (draft.id) {
        await updateBadge(draft.id, { kind: draft.kind, nameHe: draft.nameHe, nameEn: draft.nameEn, image: draft.file });
      } else {
        const order = badges.filter((badge) => badge.kind === draft.kind).reduce((max, badge) => Math.max(max, badge.order), 0) + 1;
        await createBadge({ kind: draft.kind, nameHe: draft.nameHe, nameEn: draft.nameEn, image: draft.file, hidden: false, order });
      }
      toast.success(t('manager.onprem.saved'));
      setDraft(null);
    } catch {
      toast.error(t('manager.onprem.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (badge: OnPremBadge) => {
    if (confirmDelete !== badge.id) {
      setConfirmDelete(badge.id);
      window.setTimeout(() => setConfirmDelete((current) => (current === badge.id ? null : current)), 3000);
      return;
    }
    try {
      await deleteBadge(badge.id);
      toast.success(t('manager.onprem.deleted'));
    } catch {
      toast.error(t('manager.onprem.saveFailed'));
    }
  };

  const move = async (group: OnPremBadge[], index: number, offset: -1 | 1) => {
    const other = group[index + offset];
    if (!other) return;
    const current = group[index];
    try {
      // Rewrite both positions so equal or missing orders still swap.
      await Promise.all([updateBadge(current.id, { order: index + offset + 1 }), updateBadge(other.id, { order: index + 1 })]);
    } catch {
      toast.error(t('manager.onprem.saveFailed'));
    }
  };

  const toggleHidden = async (badge: OnPremBadge) => {
    try { await updateBadge(badge.id, { hidden: !badge.hidden }); } catch { toast.error(t('manager.onprem.saveFailed')); }
  };

  return (
    <Panel
      title={t('manager.onprem.library.title')}
      description={t('manager.onprem.library.description')}
      actions={!draft ? (
        <button type="button" onClick={() => setDraft(emptyDraft('division'))} className="btn-hire-me flex items-center gap-2 px-5 py-2 text-sm">
          <HugeiconsIcon icon={Add01Icon} className="size-4" />
          {t('manager.onprem.library.add')}
        </button>
      ) : null}
    >
      {draft ? (
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--primary-accent)]/40 bg-[var(--bg-card-alt)] p-4 md:grid-cols-[120px_1fr]">
          <div className="space-y-2">
            <span className="block text-xs font-bold text-[var(--text-secondary)]">{t('manager.onprem.library.image')}</span>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex size-28 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-white p-2 text-xs font-semibold text-[#737373] hover:border-[var(--primary-accent)]"
            >
              {draft.preview ? <img src={draft.preview} alt="" className="size-full object-contain" /> : t('manager.onprem.library.chooseImage')}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/gif,image/svg+xml,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) { toast.error('Max 5MB'); return; }
                setDraft((current) => current && ({ ...current, file, preview: URL.createObjectURL(file) }));
              }}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('manager.onprem.library.kind')} className="sm:col-span-2">
              <div className="flex gap-2">
                {(['division', 'field'] as const).map((kind) => (
                  <button key={kind} type="button" onClick={() => setDraft((current) => current && ({ ...current, kind }))}
                    className={cn('rounded-full border px-4 py-1.5 text-sm font-semibold', draft.kind === kind ? 'border-[var(--primary-accent)] bg-[var(--primary-accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]')}>
                    {t(kind === 'division' ? 'onprem.division' : 'onprem.field')}
                  </button>
                ))}
              </div>
            </Field>
            <Field label={t('manager.onprem.library.nameHe')}>
              <input dir="rtl" value={draft.nameHe} onChange={(event) => setDraft((current) => current && ({ ...current, nameHe: event.target.value }))} className={inputClass} />
            </Field>
            <Field label={t('manager.onprem.library.nameEn')}>
              <input dir="ltr" value={draft.nameEn} onChange={(event) => setDraft((current) => current && ({ ...current, nameEn: event.target.value }))} className={inputClass} />
            </Field>
            <div className="flex gap-2 sm:col-span-2">
              <button type="button" onClick={save} disabled={saving} className="btn-hire-me px-5 py-2 text-sm disabled:opacity-50">{saving ? t('manager.onprem.saving') : t('manager.onprem.save')}</button>
              <button type="button" onClick={() => setDraft(null)} className="btn-secondary px-4 py-2 text-sm">{t('manager.onprem.cancel')}</button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {(['division', 'field'] as const).map((kind) => {
          const group = badges.filter((badge) => badge.kind === kind);
          return (
            <div key={kind} className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">{t(kind === 'division' ? 'onprem.divisions' : 'onprem.fields')}</p>
              {group.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-sm text-[var(--text-muted)]">
                  {t('manager.onprem.library.empty', { kind: t(kind === 'division' ? 'onprem.division' : 'onprem.field').toLowerCase() })}
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
                  {group.map((badge, index) => (
                    <li key={badge.id} className={cn('flex items-center gap-3 p-3', badge.hidden && 'opacity-60')}>
                      <img src={badge.imageUrl} alt="" className="size-11 shrink-0 rounded-xl bg-white object-contain p-1 shadow-xs" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[var(--text-primary)]" dir="rtl">{badge.nameHe}</p>
                        <p className="truncate text-xs text-[var(--text-secondary)]" dir="ltr">{badge.nameEn}</p>
                      </div>
                      {badge.hidden ? <StatusPill tone="muted">{t('manager.onprem.hidden')}</StatusPill> : null}
                      <div className="flex items-center">
                        <IconButton label={t('manager.onprem.moveUp')} icon={ArrowUp01Icon} disabled={index === 0} onClick={() => move(group, index, -1)} />
                        <IconButton label={t('manager.onprem.moveDown')} icon={ArrowDown01Icon} disabled={index === group.length - 1} onClick={() => move(group, index, 1)} />
                        <IconButton label={t('manager.onprem.hidden')} icon={badge.hidden ? ViewOffIcon : EyeIcon} onClick={() => toggleHidden(badge)} />
                        <IconButton label={t('manager.onprem.edit')} icon={Edit02Icon} onClick={() => setDraft({ id: badge.id, kind: badge.kind, nameHe: badge.nameHe, nameEn: badge.nameEn, file: null, preview: badge.imageUrl })} />
                        <IconButton label={confirmDelete === badge.id ? t('manager.onprem.confirmDelete') : t('manager.onprem.delete')} icon={Delete02Icon} danger={confirmDelete === badge.id} onClick={() => remove(badge)} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

export function IconButton({ label, icon, onClick, disabled, danger }: { label: string; icon: typeof Add01Icon; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn('rounded-lg p-2 transition-colors disabled:opacity-30', danger ? 'bg-red-500/15 text-red-500' : 'text-[var(--text-muted)] hover:bg-[var(--bg-pill-hover)] hover:text-[var(--text-primary)]')}
    >
      <HugeiconsIcon icon={icon} className="size-4" />
    </button>
  );
}
