import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, ArrowDown01Icon, ArrowLeft01Icon, ArrowUp01Icon, BookOpen01Icon, Delete02Icon, Edit02Icon, LinkSquare02Icon, PlayCircleIcon, SparklesIcon, Upload01Icon } from '@hugeicons/core-free-icons';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { AdvancedEditor, type AdvancedEditorHandle } from '@/components/editor/AdvancedEditor';
import { FileUploadZone } from '@/components/upload/FileUploadZone';
import { useLocale } from '@/contexts/LocaleContext';
import { useOnPremPages } from '@/hooks/useOnPrem';
import type { PocketBaseUser } from '@/lib/pocketbase/client';
import { createPage, deletePage, fetchPage, updatePage, uploadPageVideo, type PageInput } from '@/lib/pocketbase/onprem';
import { mediaEmbed } from '@/lib/onprem-media';
import { cn } from '@/lib/utils';
import type { OnPremMediaItem, OnPremPage, OnPremPageType } from '@/types/onprem';
import { IconButton } from './BadgeLibraryPanel';
import { Field, Panel, StatusPill, inputClass } from './ui';
import '@/components/editor/EditorStyles.css';

const TYPE_ICONS: Record<OnPremPageType, typeof BookOpen01Icon> = { wiki: BookOpen01Icon, media: PlayCircleIcon, custom: SparklesIcon };

interface EditorState extends PageInput {
  id: string | null;
  mediaFileUrls: Record<string, string>;
}

function newItemId(): string {
  return `media-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function openPage(id: string) {
  window.open(`/pages/${encodeURIComponent(id)}`, '_blank', 'noopener');
}

/** Builds the Wiki and media pages that link cards open. */
export function PageBuilderPanel({ currentUser }: { currentUser: PocketBaseUser | null }) {
  const { formatDate, t } = useLocale();
  const { pages } = useOnPremPages();
  const [choosingType, setChoosingType] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const startNew = (type: OnPremPageType) => {
    setChoosingType(false);
    setEditor({ id: null, type, title: '', summary: '', content: '', coverImage: '', media: [], status: 'draft', mediaFileUrls: {} });
  };

  const edit = async (page: OnPremPage) => {
    try {
      const full = await fetchPage(page.id, true);
      setEditor({ id: full.id, type: full.type, title: full.title, summary: full.summary, content: full.content, coverImage: full.coverImage, media: full.media, status: full.status, mediaFileUrls: full.mediaFileUrls });
    } catch {
      toast.error(t('pages.notFound'));
    }
  };

  const remove = async (page: OnPremPage) => {
    if (confirmDelete !== page.id) {
      setConfirmDelete(page.id);
      window.setTimeout(() => setConfirmDelete((current) => (current === page.id ? null : current)), 3000);
      return;
    }
    try { await deletePage(page.id); toast.success(t('manager.onprem.deleted')); } catch { toast.error(t('manager.onprem.saveFailed')); }
  };

  if (editor) {
    return <PageEditor key={editor.id ?? 'new'} initial={editor} currentUser={currentUser} onClose={() => setEditor(null)} onSaved={(page) => setEditor((current) => current && ({ ...current, id: page.id, status: page.status, mediaFileUrls: page.mediaFileUrls }))} />;
  }

  return (
    <Panel
      title={t('manager.onprem.pages.title')}
      description={t('manager.onprem.pages.description')}
      actions={(
        <button type="button" onClick={() => setChoosingType((value) => !value)} className="btn-hire-me flex items-center gap-2 px-5 py-2 text-sm">
          <HugeiconsIcon icon={Add01Icon} className="size-4" />
          {t('manager.onprem.pages.new')}
        </button>
      )}
    >
      {choosingType ? (
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">{t('manager.onprem.pages.chooseType')}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(['wiki', 'media', 'custom'] as const).map((type) => (
              <button
                key={type}
                type="button"
                disabled={type === 'custom'}
                onClick={() => startNew(type)}
                className="group flex flex-col items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-alt)] p-4 text-start transition-all hover:border-[var(--primary-accent)] disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:border-[var(--border-subtle)]"
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--primary-accent)]/15 text-[var(--primary-accent)]">
                  <HugeiconsIcon icon={TYPE_ICONS[type]} className="size-5" />
                </span>
                <span className="text-sm font-extrabold text-[var(--text-primary)]">{t(`manager.onprem.pages.type.${type}`)}</span>
                <span className="text-xs leading-relaxed text-[var(--text-secondary)]">{t(`manager.onprem.pages.type.${type}Hint`)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {pages.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-sm text-[var(--text-muted)]">{t('manager.onprem.pages.empty')}</p>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
          {pages.map((page) => (
            <li key={page.id} className="flex items-center gap-3 p-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-accent)]/12 text-[var(--primary-accent)]">
                <HugeiconsIcon icon={TYPE_ICONS[page.type]} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[var(--text-primary)]" dir="auto">{page.title || '—'}</p>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  {t(`manager.onprem.pages.type.${page.type}`)} · {t('manager.onprem.pages.updated', { date: formatDate(page.updated, { month: 'short', day: 'numeric', year: 'numeric' }) })}
                </p>
              </div>
              <StatusPill tone={page.status === 'published' ? 'success' : 'muted'}>{t(`manager.onprem.pages.status.${page.status}`)}</StatusPill>
              <div className="flex items-center">
                <IconButton label={t('manager.onprem.pages.view')} icon={LinkSquare02Icon} onClick={() => openPage(page.id)} />
                <IconButton label={t('manager.onprem.edit')} icon={Edit02Icon} onClick={() => { void edit(page); }} />
                <IconButton label={confirmDelete === page.id ? t('manager.onprem.confirmDelete') : t('manager.onprem.delete')} icon={Delete02Icon} danger={confirmDelete === page.id} onClick={() => remove(page)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

interface PageEditorProps {
  initial: EditorState;
  currentUser: PocketBaseUser | null;
  onClose: () => void;
  onSaved: (page: OnPremPage) => void;
}

function PageEditor({ initial, currentUser, onClose, onSaved }: PageEditorProps) {
  const { isRTL, t } = useLocale();
  const [state, setState] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [uploadingItem, setUploadingItem] = useState<string | null>(null);
  const contentRef = useRef<AdvancedEditorHandle | null>(null);
  const update = (patch: Partial<EditorState>) => setState((current) => ({ ...current, ...patch }));

  const save = async (status: 'draft' | 'published') => {
    if (!state.title.trim()) { toast.error(t('manager.onprem.pages.titleRequired')); return; }
    if (state.media.some((item) => !item.url.trim() && !item.fileName)) { toast.error(t('manager.onprem.media.needsSource')); return; }
    const input: PageInput = {
      type: state.type,
      title: state.title.trim(),
      summary: state.summary.trim(),
      content: state.type === 'wiki' ? contentRef.current?.getHTML() ?? state.content : state.content,
      coverImage: state.coverImage,
      media: state.media.map((item) => ({ ...item, url: item.url.trim(), title: item.title.trim(), description: item.description.trim() })),
      status,
    };
    setSaving(true);
    try {
      const page = state.id ? await updatePage(state.id, input) : await createPage(input, currentUser?.id ?? '');
      setState((current) => ({ ...current, ...input, id: page.id, mediaFileUrls: page.mediaFileUrls }));
      onSaved(page);
      toast.success(status === 'published' ? t('manager.onprem.pages.status.published') : t('manager.onprem.saved'));
    } catch {
      toast.error(t('manager.onprem.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const updateItem = (id: string, patch: Partial<OnPremMediaItem>) => update({ media: state.media.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  const moveItem = (index: number, offset: -1 | 1) => {
    const media = [...state.media];
    const [item] = media.splice(index, 1);
    media.splice(index + offset, 0, item);
    update({ media });
  };

  const upload = async (itemId: string, file: File) => {
    if (!state.id) { toast.error(t('manager.onprem.media.uploadFirst')); return; }
    setUploadingItem(itemId);
    try {
      const { page, fileName } = await uploadPageVideo(state.id, file);
      setState((current) => ({
        ...current,
        mediaFileUrls: page.mediaFileUrls,
        media: current.media.map((item) => (item.id === itemId ? { ...item, fileName, url: '', title: item.title || file.name.replace(/\.[^.]+$/, '') } : item)),
      }));
    } catch {
      toast.error(t('manager.onprem.saveFailed'));
    } finally {
      setUploadingItem(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onClose} className="flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          <HugeiconsIcon icon={ArrowLeft01Icon} className={cn('size-4', isRTL && 'rtl-rotate-180')} />
          {t('manager.onprem.pages.back')}
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone={state.status === 'published' ? 'success' : 'muted'}>{t(`manager.onprem.pages.status.${state.status}`)}</StatusPill>
          {state.id ? (
            <button type="button" onClick={() => openPage(state.id!)} className="btn-secondary flex items-center gap-2 px-4 py-2 text-sm">
              <HugeiconsIcon icon={LinkSquare02Icon} className="size-4" />
              {t('manager.onprem.pages.view')}
            </button>
          ) : null}
          <button type="button" disabled={saving} onClick={() => save('draft')} className="btn-secondary px-4 py-2 text-sm disabled:opacity-50">
            {state.status === 'published' ? t('manager.onprem.pages.unpublish') : t('manager.onprem.pages.saveDraft')}
          </button>
          <button type="button" disabled={saving} onClick={() => save('published')} className="btn-hire-me px-5 py-2 text-sm disabled:opacity-50">
            {saving ? t('manager.onprem.saving') : state.status === 'published' ? t('manager.onprem.save') : t('manager.onprem.pages.publish')}
          </button>
        </div>
      </div>

      <Panel title={t(`manager.onprem.pages.type.${state.type}`)} description={t(`manager.onprem.pages.type.${state.type}Hint`)}>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <Field label={t('manager.onprem.pages.pageTitle')}>
              <input dir="auto" value={state.title} onChange={(event) => update({ title: event.target.value })} className={cn(inputClass, 'text-base font-bold')} />
            </Field>
            <Field label={t('manager.onprem.pages.summary')}>
              <textarea dir="auto" rows={3} value={state.summary} onChange={(event) => update({ summary: event.target.value })} className={inputClass} />
            </Field>
          </div>
          <Field label={t('manager.onprem.pages.cover')}>
            <FileUploadZone value={state.coverImage} onChange={(coverImage) => update({ coverImage })} label={t('manager.onprem.pages.uploadCover')} maxSize={5} />
          </Field>
        </div>
      </Panel>

      {state.type === 'wiki' ? (
        <div>
          <span className="mb-2 block text-sm font-medium text-[var(--text-primary)]">{t('manager.onprem.pages.content')}</span>
          <AdvancedEditor ref={contentRef} content={state.content} onChange={(content) => update({ content })} title={state.title || t('manager.onprem.pages.type.wiki')} />
        </div>
      ) : null}

      {state.type === 'media' ? (
        <Panel
          title={t('manager.onprem.media.title')}
          actions={(
            <button type="button" onClick={() => update({ media: [...state.media, { id: newItemId(), title: '', description: '', url: '' }] })} className="btn-hire-me flex items-center gap-2 px-5 py-2 text-sm">
              <HugeiconsIcon icon={Add01Icon} className="size-4" />
              {t('manager.onprem.media.add')}
            </button>
          )}
        >
          {state.media.length === 0 ? <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-sm text-[var(--text-muted)]">{t('manager.onprem.media.empty')}</p> : null}
          <ol className="space-y-3">
            {state.media.map((item, index) => {
              const embed = mediaEmbed(item, state.mediaFileUrls);
              return (
                <li key={item.id} className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-alt)] p-3 md:grid-cols-[176px_1fr_auto]">
                  <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-black/80">
                    {embed.thumbnail ? <img src={embed.thumbnail} alt="" className="size-full object-cover" /> : embed.kind === 'video' ? <video src={embed.src} muted preload="metadata" className="size-full object-cover" /> : null}
                    <span className="absolute start-2 top-2 rounded-md bg-black/70 px-1.5 text-xs font-bold text-white">{index + 1}</span>
                  </div>
                  <div className="space-y-2">
                    <input dir="auto" value={item.title} placeholder={t('manager.onprem.media.itemTitle')} onChange={(event) => updateItem(item.id, { title: event.target.value })} className={cn(inputClass, 'font-semibold')} />
                    {item.fileName ? (
                      <p className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                        {t('manager.onprem.media.uploaded', { name: item.fileName })}
                        <button type="button" className="font-semibold text-[var(--primary-accent)]" onClick={() => updateItem(item.id, { fileName: undefined })}>✕</button>
                      </p>
                    ) : (
                      <div className="flex gap-2">
                        <input dir="ltr" value={item.url} placeholder={t('manager.onprem.media.url')} onChange={(event) => updateItem(item.id, { url: event.target.value })} className={inputClass} />
                        <label className={cn('btn-secondary flex shrink-0 cursor-pointer items-center gap-1.5 px-3 py-2 text-xs', (!state.id || uploadingItem) && 'pointer-events-none opacity-50')} title={state.id ? undefined : t('manager.onprem.media.uploadFirst')}>
                          <HugeiconsIcon icon={Upload01Icon} className="size-4" />
                          {uploadingItem === item.id ? t('manager.onprem.media.uploading') : t('manager.onprem.media.upload')}
                          <input type="file" accept="video/mp4,video/webm,video/ogg,video/quicktime" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(item.id, file); }} />
                        </label>
                      </div>
                    )}
                    <textarea dir="auto" rows={2} value={item.description} placeholder={t('manager.onprem.media.itemDescription')} onChange={(event) => updateItem(item.id, { description: event.target.value })} className={inputClass} />
                  </div>
                  <div className="flex items-start md:flex-col">
                    <IconButton label={t('manager.onprem.moveUp')} icon={ArrowUp01Icon} disabled={index === 0} onClick={() => moveItem(index, -1)} />
                    <IconButton label={t('manager.onprem.moveDown')} icon={ArrowDown01Icon} disabled={index === state.media.length - 1} onClick={() => moveItem(index, 1)} />
                    <IconButton label={t('manager.onprem.delete')} icon={Delete02Icon} onClick={() => update({ media: state.media.filter((entry) => entry.id !== item.id) })} />
                  </div>
                </li>
              );
            })}
          </ol>
          {!state.id && state.media.length > 0 ? <p className="text-xs text-[var(--text-muted)]">{t('manager.onprem.media.uploadFirst')}</p> : null}
        </Panel>
      ) : null}
    </div>
  );
}
