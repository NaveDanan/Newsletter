import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useLocale } from '@/contexts/LocaleContext';
import { useEditionSettings } from '@/hooks/useOnPrem';
import { saveEditionSettings } from '@/lib/pocketbase/onprem';
import { cn } from '@/lib/utils';
import { NEWSLETTER_EDITIONS, type EditionSettings } from '@/types/onprem';
import { Field, Panel, inputClass } from './ui';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const SWATCHES = ['#00a3c4', '#2563eb', '#7c3aed', '#059669', '#ea580c', '#e11d48', '#475569'];

/** Edition names (both languages, both editions) and the On-Prem default accent. */
export function EditionSettingsPanel() {
  const { t } = useLocale();
  const { settings, isLoading } = useEditionSettings();
  const [draft, setDraft] = useState<EditionSettings>(settings);
  const [accentInput, setAccentInput] = useState(settings.onpremAccent ?? '');
  const [saving, setSaving] = useState(false);

  // Adopt the stored values once they load, and after another admin saves.
  useEffect(() => {
    setDraft(settings);
    setAccentInput(settings.onpremAccent ?? '');
  }, [settings]);

  const accentValid = accentInput === '' || HEX_COLOR.test(accentInput);
  const namesComplete = NEWSLETTER_EDITIONS.every((edition) => draft.names[edition].he.trim() && draft.names[edition].en.trim());
  const dirty = JSON.stringify({ ...draft, onpremAccent: accentInput || null }) !== JSON.stringify(settings);

  const setName = (edition: keyof EditionSettings['names'], locale: 'he' | 'en', value: string) => {
    setDraft((current) => ({ ...current, names: { ...current.names, [edition]: { ...current.names[edition], [locale]: value } } }));
  };

  const save = async () => {
    if (!namesComplete) { toast.error(t('manager.onprem.names.required')); return; }
    if (!accentValid) { toast.error(t('manager.onprem.accent.invalid')); return; }
    setSaving(true);
    try {
      await saveEditionSettings({
        names: {
          internet: { he: draft.names.internet.he.trim(), en: draft.names.internet.en.trim() },
          onprem: { he: draft.names.onprem.he.trim(), en: draft.names.onprem.en.trim() },
        },
        onpremAccent: accentInput || null,
      });
      toast.success(t('manager.onprem.saved'));
    } catch {
      toast.error(t('manager.onprem.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const saveButton = (
    <button type="button" onClick={save} disabled={saving || isLoading || !dirty} className="btn-hire-me px-5 py-2 text-sm disabled:opacity-50">
      {saving ? t('manager.onprem.saving') : t('manager.onprem.save')}
    </button>
  );

  return (
    <div className="space-y-6">
      <Panel title={t('manager.onprem.names.title')} description={t('manager.onprem.names.description')} actions={saveButton}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {NEWSLETTER_EDITIONS.map((edition) => (
            <div key={edition} className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-alt)] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">{edition === 'onprem' ? 'On-Prem' : 'Internet'}</p>
              <Field label={t('manager.onprem.names.hebrew')}>
                <input dir="rtl" required value={draft.names[edition].he} onChange={(event) => setName(edition, 'he', event.target.value)} className={cn(inputClass, !draft.names[edition].he.trim() && 'border-red-500')} />
              </Field>
              <Field label={t('manager.onprem.names.english')}>
                <input dir="ltr" required value={draft.names[edition].en} onChange={(event) => setName(edition, 'en', event.target.value)} className={cn(inputClass, !draft.names[edition].en.trim() && 'border-red-500')} />
              </Field>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title={t('manager.onprem.accent.title')} description={t('manager.onprem.accent.description')} actions={saveButton}>
        <div className="flex flex-wrap items-center gap-3">
          {SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={swatch}
              aria-pressed={accentInput.toLowerCase() === swatch}
              onClick={() => setAccentInput(swatch)}
              className={cn('size-9 rounded-full border-2 transition-transform hover:scale-110', accentInput.toLowerCase() === swatch ? 'border-[var(--text-primary)] scale-110' : 'border-transparent')}
              style={{ background: swatch }}
            />
          ))}
          <input
            type="color"
            aria-label={t('manager.onprem.accent.title')}
            value={HEX_COLOR.test(accentInput) ? accentInput : '#00a3c4'}
            onChange={(event) => setAccentInput(event.target.value)}
            className="size-9 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-transparent p-0.5"
          />
          <input
            dir="ltr"
            value={accentInput}
            placeholder="#RRGGBB"
            onChange={(event) => setAccentInput(event.target.value.trim())}
            className={cn(inputClass, 'w-32 font-mono', !accentValid && 'border-red-500')}
          />
          <button type="button" onClick={() => setAccentInput('')} className={cn('rounded-full border px-3 py-1.5 text-xs font-semibold', accentInput === '' ? 'border-[var(--primary-accent)] text-[var(--primary-accent)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]')}>
            {t('manager.onprem.accent.useOwn')}
          </button>
        </div>
        {!accentValid ? <p className="text-xs font-semibold text-red-500">{t('manager.onprem.accent.invalid')}</p> : null}
        {accentValid && accentInput ? (
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] p-4">
            <span className="text-xs font-bold text-[var(--text-muted)]">{t('manager.onprem.accent.preview')}</span>
            <span className="rounded-full px-4 py-1.5 text-sm font-bold text-white shadow-md" style={{ background: accentInput }}>{t('hero.readNewsletter')}</span>
            <span className="rounded-full border px-3 py-1 text-xs font-bold" style={{ borderColor: accentInput, color: accentInput }}>{t('onprem.heroKicker')}</span>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
