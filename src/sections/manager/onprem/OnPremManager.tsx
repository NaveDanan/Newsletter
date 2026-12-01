import { HugeiconsIcon } from '@hugeicons/react';
import { FileAttachmentIcon, Image02Icon, LinkSquare02Icon, Note01Icon, PaintBoardIcon } from '@hugeicons/core-free-icons';
import { useState, type ReactNode } from 'react';
import { useLocale } from '@/contexts/LocaleContext';
import type { PocketBaseUser, UserRole } from '@/lib/pocketbase/client';
import { cn } from '@/lib/utils';
import { BadgeLibraryPanel } from './BadgeLibraryPanel';
import { EditionSettingsPanel } from './EditionSettingsPanel';
import { LinkCardsPanel } from './LinkCardsPanel';
import { PageBuilderPanel } from './PageBuilderPanel';

type Section = 'articles' | 'settings' | 'library' | 'cards' | 'pages';

interface OnPremManagerProps {
  currentUser: PocketBaseUser | null;
  currentUserRole: UserRole | null;
  /** The shared newsletter list, already narrowed to On-Prem articles. */
  articles: ReactNode;
}

/** Manage → On-Prem: the articles list plus the administrator-only On-Prem tools. */
export function OnPremManager({ currentUser, currentUserRole, articles }: OnPremManagerProps) {
  const { t } = useLocale();
  const isAdmin = currentUserRole === 'admin';
  const [section, setSection] = useState<Section>('articles');
  const sections: { id: Section; label: string; icon: typeof FileAttachmentIcon }[] = [
    { id: 'articles', label: t('manager.onprem.tabs.articles'), icon: FileAttachmentIcon },
    ...(isAdmin ? [
      { id: 'settings' as const, label: t('manager.onprem.tabs.settings'), icon: PaintBoardIcon },
      { id: 'library' as const, label: t('manager.onprem.tabs.library'), icon: Image02Icon },
      { id: 'cards' as const, label: t('manager.onprem.tabs.cards'), icon: LinkSquare02Icon },
      { id: 'pages' as const, label: t('manager.onprem.tabs.pages'), icon: Note01Icon },
    ] : []),
  ];
  const active = isAdmin ? section : 'articles';

  return (
    <div className="space-y-6">
      {sections.length > 1 ? (
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1 scrollbar-hide">
          {sections.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active === item.id}
              onClick={() => setSection(item.id)}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-all sm:text-sm',
                active === item.id
                  ? 'bg-[var(--primary-accent)] text-[var(--accent-contrast)] shadow-md'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-hover)] hover:text-[var(--text-primary)]',
              )}
            >
              <HugeiconsIcon icon={item.icon} className="size-4" />
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      {active === 'articles' ? articles : null}
      {active === 'settings' ? <EditionSettingsPanel /> : null}
      {active === 'library' ? <BadgeLibraryPanel /> : null}
      {active === 'cards' ? <LinkCardsPanel /> : null}
      {active === 'pages' ? <PageBuilderPanel currentUser={currentUser} /> : null}
    </div>
  );
}
