import { manualSignInUrl, safeSsoReturnTo } from '@/lib/auth/sso';
import { preloadRoute } from '@/lib/preload-route';
import { warmHomeNavigation } from '@/lib/navigation-warmup';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Navigation } from './components/Navigation';
import { HeroBanner } from './sections/HeroBanner';
import { PopularArticles } from './sections/PopularArticles';
import { LatestArticles } from './sections/LatestArticles';
import { OurWriters } from './sections/OurWriters';
import { Sidebar } from './sections/Sidebar';
import type { Tab as ManagerTab } from './sections/ManagerDashboard';
import { useAuth } from './contexts/AuthContext';
import { useLocale } from './contexts/LocaleContext';
import { useNewsletterFeed } from './hooks/useNewsletterFeed';
import { getCachedNewsletterFeed, type NewsletterFeedTab } from './lib/pocketbase/newsletter-feed';
import { useNewsletters } from './hooks/useNewsletters';
import { canAccessManagerTab, hasManagerAccess } from './lib/auth/permissions';
import { parseCommunityRoute } from './lib/community-routes';
import { bootLogger } from './lib/bootLogger';
import { AppStageShell } from './components/AppStageShell';
import { QuickComposeCard } from './components/QuickComposeCard';
import { PageScrollSidebar } from './components/PageScrollSidebar';
import { Toaster } from 'sonner';
import { toast } from 'sonner';
import type { Newsletter } from './types/newsletter';
import './App.css';
import { queueComposeRequest } from './sections/community/compose-request';
import { prefetchNewsletter } from './lib/pocketbase/newsletters';
import { EditionSwitcher } from './components/editions/EditionSwitcher';
import { EditionAnnouncementDialog } from './components/editions/EditionAnnouncementDialog';
import { OnPremHero } from './sections/onprem/OnPremHero';
import { OnPremLinkCards } from './sections/onprem/OnPremLinkCards';
import { OnPremBadgeFilter } from './sections/onprem/OnPremBadgeFilter';
import { useDefaultEdition, useEditionSettings } from './hooks/useOnPrem';
import { editionHomePath, editionName } from './lib/editions';
import { useTheme } from './context/ThemeContext';
import type { NewsletterEdition } from './types/onprem';

import { AboutPage, ManagerDashboard, GanttEditorPage, NewsletterViewer, ProfilePage, UnsubscribePage, PasswordResetPage, VerifyEmailPage, SignIn, SSOCallback, MigratePage, CommunityPage, OnPremPageView } from '@/lib/route-components';

preloadRoute(window.location.pathname);

export type View = 'home' | 'manager' | 'article' | 'signin' | 'reset-password' | 'verify-email' | 'sso-callback' | 'gantt-editor' | 'migrate' | 'unsubscribe' | 'community' | 'profile' | 'about' | 'page';

const managerSections: ManagerTab[] = ['newsletters', 'onprem', 'projects', 'goals', 'gantt', 'spreadsheet', 'links', 'scheduled', 'community'];

interface RouteState {
  view: View;
  pathname: string;
  articleId?: string;
  managerSection?: ManagerTab;
  projectId?: string;
  token?: string;
  /** Set on /internet and /onprem; "/" shows the visitor's default edition. */
  edition?: NewsletterEdition;
  pageId?: string;
}

function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }

  return pathname;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getArticlePath(newsletter: Newsletter): string {
  return `/article/${encodeURIComponent(newsletter.id)}/${slugify(newsletter.title)}`;
}

function isManagerSection(value: string): value is ManagerTab {
  return managerSections.includes(value as ManagerTab);
}

function resolveRoute(pathname: string): RouteState {
  const normalizedPathname = normalizePathname(pathname);

  if (normalizedPathname === '/') {
    return { view: 'home', pathname: '/' };
  }

  if (normalizedPathname === '/internet' || normalizedPathname === '/onprem') {
    return { view: 'home', pathname: normalizedPathname, edition: normalizedPathname === '/onprem' ? 'onprem' : 'internet' };
  }

  if (normalizedPathname.startsWith('/pages/')) {
    const [, , pageId] = normalizedPathname.split('/');

    if (pageId) {
      return { view: 'page', pathname: normalizedPathname, pageId: decodeURIComponent(pageId) };
    }
  }

  if (normalizedPathname === '/manager') {
    return { view: 'manager', pathname: '/manager', managerSection: 'newsletters' };
  }

  if (normalizedPathname.startsWith('/manager/')) {
    const [, , section] = normalizedPathname.split('/');

    if (section && isManagerSection(section)) {
      return {
        view: 'manager',
        pathname: section === 'newsletters' ? '/manager' : `/manager/${section}`,
        managerSection: section,
      };
    }
  }

  if (normalizedPathname === '/gantt-editor') {
    return { view: 'manager', pathname: '/manager/gantt', managerSection: 'gantt' };
  }

  if (normalizedPathname.startsWith('/gantt-editor/')) {
    const [, , projectId] = normalizedPathname.split('/');

    if (projectId) {
      return {
        view: 'gantt-editor',
        pathname: `/gantt-editor/${projectId}`,
        projectId: decodeURIComponent(projectId),
      };
    }
  }

  if (normalizedPathname === '/profile') {
    return { view: 'profile', pathname: '/profile' };
  }

  if (normalizedPathname === '/about') {
    return { view: 'about', pathname: '/about' };
  }

  if (normalizedPathname === '/migrate') {
    return { view: 'migrate', pathname: '/migrate' };
  }

  if (normalizedPathname === '/sign-in' || normalizedPathname === '/signin') {
    return { view: 'signin', pathname: '/sign-in' };
  }

  if (normalizedPathname.startsWith('/reset-password/')) {
    const [, , token] = normalizedPathname.split('/');

    if (token) {
      return {
        view: 'reset-password',
        pathname: normalizedPathname,
        token: decodeURIComponent(token),
      };
    }
  }

  if (normalizedPathname.startsWith('/verify-email/')) {
    const [, , token] = normalizedPathname.split('/');

    if (token) {
      return {
        view: 'verify-email',
        pathname: normalizedPathname,
        token: decodeURIComponent(token),
      };
    }
  }

  if (normalizedPathname === '/sso-callback') {
    return { view: 'sso-callback', pathname: '/sso-callback' };
  }

  if (normalizedPathname === '/unsubscribe') {
    return { view: 'unsubscribe', pathname: '/unsubscribe' };
  }

  // parseCommunityRoute owns every /community sub-path and returns the canonical
  // spelling of it, so App records only that the branch was taken and lets
  // CommunityPage read the rest of the state back out of the pathname.
  const communityRoute = parseCommunityRoute(normalizedPathname);

  if (communityRoute) {
    return { view: 'community', pathname: communityRoute.pathname };
  }

  if (normalizedPathname.startsWith('/article/')) {
    const [, , articleId] = normalizedPathname.split('/');

    if (articleId) {
      return {
        view: 'article',
        pathname: normalizedPathname,
        articleId: decodeURIComponent(articleId),
      };
    }
  }

  return { view: 'home', pathname: '/' };
}

function subscribeToRouteChanges(callback: () => void) {
  window.addEventListener('popstate', callback);
  window.addEventListener('app:navigate', callback);

  return () => {
    window.removeEventListener('popstate', callback);
    window.removeEventListener('app:navigate', callback);
  };
}

function getCurrentPathnameSnapshot() {
  return normalizePathname(window.location.pathname);
}

// Account flows finish before the announcement interrupts anyone.
const ACCOUNT_FLOW_PATH = /^\/(sign-?in|sso-callback|reset-password|verify-email|unsubscribe)(\/|$)/;

/** Every route, plus the one-time announcement of the two editions. */
function App() {
  const pathname = useSyncExternalStore(subscribeToRouteChanges, getCurrentPathnameSnapshot, () => '/');
  return (
    <>
      <AppRoutes />
      {ACCOUNT_FLOW_PATH.test(pathname) ? null : <EditionAnnouncementDialog />}
    </>
  );
}

function AppRoutes() {
  const { isRTL, locale, t } = useLocale();
  const { setAccentOverride } = useTheme();
  const { settings: editionSettings } = useEditionSettings();
  const [defaultEdition] = useDefaultEdition();
  const {
    isAuthenticated: isUserAuthenticated,
    isLoading: isAuthLoading,
    logout: handleUserLogout,
    user,
  } = useAuth();
  const currentPathname = useSyncExternalStore(
    subscribeToRouteChanges,
    getCurrentPathnameSnapshot,
    () => '/',
  );
  const currentRoute = useMemo(() => resolveRoute(currentPathname), [currentPathname]);
  const userRole = user?.role ?? null;
  const {
    newsletters,
    hasNewsletterList,
    loadNewsletter,
    isLoaded: isArticleOrManagerLoaded,
    refreshNewsletters,
    addNewsletter,
    upsertDraftNewsletter,
    updateNewsletter,
    uploadPresentation,
    deleteNewsletter,
    sendNewsletterUpdate,
    toggleNewsletterLike,
    addNewsletterComment,
    toggleCommentLike,
    toggleBookmark,
    voteNewsletterPoll,
    rsvpNewsletterEvent,
  } = useNewsletters({
    currentUser: user,
    currentUserRole: userRole,
    enabled: currentRoute.view === 'article' || (currentRoute.view === 'manager' && (currentRoute.managerSection === 'newsletters' || currentRoute.managerSection === 'onprem')),
    articleId: currentRoute.view === 'article' ? currentRoute.articleId : undefined,
  });
  const [searchQuery, setSearchQuery] = useState(() => new URLSearchParams(window.location.search).get('search') ?? '');
  const [feedTab, setFeedTab] = useState<NewsletterFeedTab>('latest');
  const [debouncedSearch, setDebouncedSearch] = useState(searchQuery.trim());
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(searchQuery.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [searchQuery]);
  const homeEdition: NewsletterEdition = currentRoute.edition ?? defaultEdition;
  const [badgeFilter, setBadgeFilter] = useState<string[]>([]);
  // Sorted, so the same selection always reads the same cached feed page.
  const feedBadge = homeEdition === 'onprem' ? [...badgeFilter].sort().join(',') : '';
  const feed = useNewsletterFeed({ search: debouncedSearch, tab: feedTab, edition: homeEdition, badge: feedBadge }, currentRoute.view === 'home');
  const areNewslettersLoaded = currentRoute.view === 'home' ? !feed.isLoading : isArticleOrManagerLoaded;
  const recentNewsletters = useMemo(() => feedTab === 'latest' && !debouncedSearch && !feedBadge ? feed.newsletters : getCachedNewsletterFeed({ edition: homeEdition })?.items ?? [], [debouncedSearch, feed.newsletters, feedBadge, feedTab, homeEdition]);

  const managerToastRouteRef = useRef<string | null>(null);
  const appReadyRef = useRef(false);
  const toasterPosition = isRTL ? 'top-left' : 'top-right';
  const publishedNewsletters = useMemo(() => (currentRoute.view === 'home' ? recentNewsletters : newsletters)
    .filter((newsletter) => newsletter.status === 'published')
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()), [currentRoute.view, newsletters, recentNewsletters]);
  const featuredArticleId = publishedNewsletters[0]?.id;
  useEffect(() => {
    if (currentRoute.view !== 'home' || !areNewslettersLoaded || !featuredArticleId) return;
    return warmHomeNavigation(featuredArticleId);
  }, [currentRoute.view, areNewslettersLoaded, featuredArticleId, user?.id, userRole]);
  const trimmedSearchQuery = searchQuery.trim();
  const filteredNewsletters = feed.newsletters;
  const isSearchActive = trimmedSearchQuery.length > 0;
  const selectedArticle = useMemo(() => (
    currentRoute.view === 'article' && currentRoute.articleId
      ? newsletters.find((newsletter) => newsletter.id === currentRoute.articleId) ?? null
      : null
  ), [currentRoute.articleId, currentRoute.view, newsletters]);

  // The default edition lives at "/", the other one at its own path.
  const editionPath = useCallback((edition: NewsletterEdition) => (
    edition === defaultEdition ? '/' : editionHomePath(edition)
  ), [defaultEdition]);

  // On-Prem screens wear the edition's accent; everything else keeps the visitor's.
  const usesOnPremAccent = (currentRoute.view === 'home' && homeEdition === 'onprem')
    || currentRoute.view === 'page'
    || (currentRoute.view === 'article' && selectedArticle?.edition === 'onprem');
  const onpremAccent = editionSettings.onpremAccent;
  useEffect(() => {
    setAccentOverride(usesOnPremAccent ? onpremAccent : null);
  }, [onpremAccent, setAccentOverride, usesOnPremAccent]);
  useEffect(() => () => setAccentOverride(null), [setAccentOverride]);

  const navigateTo = useCallback((pathname: string, { replace = false }: { replace?: boolean } = {}) => {
    const suffixIndex = pathname.search(/[?#]/);
    const suffix = suffixIndex < 0 ? '' : pathname.slice(suffixIndex);
    const nextRoute = resolveRoute(suffixIndex < 0 ? pathname : pathname.slice(0, suffixIndex));
    preloadRoute(nextRoute.pathname);
    const historyMethod = replace ? 'replaceState' : 'pushState';

    bootLogger.step('router', 'Navigation requested', {
      from: window.location.pathname,
      to: nextRoute.pathname,
      replace,
    });

    // Pushed entries are tagged so a page's Back button can tell whether
    // history.back() would stay inside the app.
    window.history[historyMethod](replace ? window.history.state : { appNavigation: true }, '', nextRoute.pathname + suffix);
    window.dispatchEvent(new Event('app:navigate'));
  }, []);

  useEffect(() => {
    bootLogger.once('app:mounted', () => {
      bootLogger.step('app', 'App component mounted');
    });
  }, []);

  useEffect(() => {
    bootLogger.step('router', 'Resolved current route', {
      pathname: currentRoute.pathname,
      view: currentRoute.view,
      articleId: currentRoute.articleId,
      managerSection: currentRoute.managerSection,
      projectId: currentRoute.projectId,
      token: currentRoute.token,
    });
  }, [currentRoute.articleId, currentRoute.managerSection, currentRoute.pathname, currentRoute.projectId, currentRoute.token, currentRoute.view]);

  useEffect(() => {
    if (currentRoute.view !== 'article' || !currentRoute.articleId) {
      return;
    }

    if (!selectedArticle) {
      if (areNewslettersLoaded) {
        bootLogger.warn('router', 'Requested article was not found after newsletters loaded, redirecting home', {
          articleId: currentRoute.articleId,
        });
        navigateTo('/', { replace: true });
      }
      return;
    }

    const canonicalArticlePath = getArticlePath(selectedArticle);
    if (window.location.pathname !== canonicalArticlePath) {
      bootLogger.step('router', 'Replacing article URL with canonical path', {
        from: window.location.pathname,
        to: canonicalArticlePath,
      });
      window.history.replaceState({}, '', canonicalArticlePath + window.location.search + window.location.hash);
      window.dispatchEvent(new Event('app:navigate'));
    }
  }, [areNewslettersLoaded, currentRoute.articleId, currentRoute.view, navigateTo, selectedArticle]);

  useEffect(() => {
    const isManagerRoute = currentRoute.view === 'manager' || currentRoute.view === 'gantt-editor';

    if (!isManagerRoute || isAuthLoading) {
      if (!isManagerRoute) {
        managerToastRouteRef.current = null;
      }
      return;
    }

    if (!isUserAuthenticated) {
      bootLogger.warn('router', 'Manager route requires authentication, redirecting to sign-in', {
        pathname: currentRoute.pathname,
      });
      navigateTo('/sign-in?returnTo=' + encodeURIComponent(window.location.pathname + window.location.search + window.location.hash), { replace: true });
      return;
    }

    if (!hasManagerAccess(userRole)) {
      bootLogger.warn('router', 'Manager route denied due to insufficient role, redirecting home', {
        pathname: currentRoute.pathname,
        role: userRole,
      });
      if (managerToastRouteRef.current !== currentRoute.pathname) {
        toast.error(t('app.managerAccessDenied'));
        managerToastRouteRef.current = currentRoute.pathname;
      }
      navigateTo('/', { replace: true });
      return;
    }

    if (
      currentRoute.view === 'manager'
      && currentRoute.managerSection
      && !canAccessManagerTab(userRole, currentRoute.managerSection)
    ) {
      bootLogger.warn('router', 'Manager subsection denied for current role, redirecting to default manager view', {
        section: currentRoute.managerSection,
        role: userRole,
      });
      navigateTo('/manager', { replace: true });
      return;
    }

    managerToastRouteRef.current = null;
  }, [currentRoute.managerSection, currentRoute.pathname, currentRoute.view, isAuthLoading, isUserAuthenticated, navigateTo, t, userRole]);

  // The profile route is signed-in only; kept separate from the manager guard,
  // whose early return keys off isManagerRoute.
  useEffect(() => {
    if (currentRoute.view !== 'profile' || isAuthLoading || isUserAuthenticated) {
      return;
    }

    bootLogger.warn('router', 'Profile route requires authentication, redirecting to sign-in', {
      pathname: currentRoute.pathname,
    });
    navigateTo('/sign-in?returnTo=' + encodeURIComponent(window.location.pathname + window.location.search + window.location.hash), { replace: true });
  }, [currentRoute.pathname, currentRoute.view, isAuthLoading, isUserAuthenticated, navigateTo]);

  useEffect(() => {
    if (appReadyRef.current) {
      return;
    }

    if (currentRoute.view === 'manager' || currentRoute.view === 'gantt-editor') {
      if (isAuthLoading) {
        return;
      }

      if (!isUserAuthenticated || !hasManagerAccess(userRole)) {
        return;
      }

      appReadyRef.current = true;
      bootLogger.markReady('app', 'Manager screen is ready', {
        pathname: currentRoute.pathname,
        role: userRole,
      });
      return;
    }

    if (currentRoute.view === 'article') {
      if (!areNewslettersLoaded) {
        return;
      }

      appReadyRef.current = true;
      bootLogger.markReady('app', selectedArticle ? 'Article view is ready' : 'Article lookup completed', {
        pathname: currentRoute.pathname,
        articleId: currentRoute.articleId,
        articleFound: Boolean(selectedArticle),
      });
      return;
    }

    if (currentRoute.view === 'profile') {
      if (isAuthLoading) {
        return;
      }

      appReadyRef.current = true;
      bootLogger.markReady('app', 'Profile screen is ready', {
        pathname: currentRoute.pathname,
      });
      return;
    }

    if (currentRoute.view === 'signin' || currentRoute.view === 'reset-password' || currentRoute.view === 'verify-email' || currentRoute.view === 'sso-callback' || currentRoute.view === 'migrate' || currentRoute.view === 'unsubscribe' || currentRoute.view === 'community' || currentRoute.view === 'about' || currentRoute.view === 'page') {
      appReadyRef.current = true;
      bootLogger.markReady('app', 'Standalone route is ready', {
        pathname: currentRoute.pathname,
        view: currentRoute.view,
      });
      return;
    }

    if (!areNewslettersLoaded) {
      return;
    }

    appReadyRef.current = true;
    bootLogger.markReady('app', 'Home screen is ready', {
      pathname: currentRoute.pathname,
      publishedCount: publishedNewsletters.length,
    });
  }, [areNewslettersLoaded, currentRoute.articleId, currentRoute.pathname, currentRoute.view, isAuthLoading, isUserAuthenticated, publishedNewsletters.length, selectedArticle, userRole]);

  const handleManagerClick = () => {
    navigateTo('/manager');
  };

  const handleManagerTabChange = useCallback((tab: ManagerTab) => {
    if (tab === 'newsletters' || tab === 'onprem') void refreshNewsletters();
    navigateTo(tab === 'newsletters' ? '/manager' : `/manager/${tab}`);
  }, [navigateTo, refreshNewsletters]);

  const handleOpenGanttEditor = useCallback((projectId: string) => {
    navigateTo(`/gantt-editor/${encodeURIComponent(projectId)}`);
  }, [navigateTo]);

  const handleArticleClick = useCallback((article: Newsletter) => {
    navigateTo(getArticlePath(article));
  }, [navigateTo]);

  const handleArticleIntent = useCallback((article: Newsletter) => {
    NewsletterViewer.preload();
    prefetchNewsletter(article.id);
  }, []);

  const handleBackToHome = () => {
    setSearchQuery('');
    navigateTo(editionPath(selectedArticle?.edition ?? 'internet'));
  };

  const handleEditionChange = (edition: NewsletterEdition) => {
    setSearchQuery('');
    setBadgeFilter([]);
    navigateTo(editionPath(edition));
  };

  const handleOpenPage = useCallback((pageId: string) => {
    navigateTo(`/pages/${encodeURIComponent(pageId)}`);
  }, [navigateTo]);

  const handlePageBack = () => {
    const state: unknown = window.history.state;
    if (state && typeof state === 'object' && 'appNavigation' in state) {
      window.history.back();
    } else {
      navigateTo(editionPath('onprem'));
    }
  };

  const handleHomeClick = () => {
    setSearchQuery('');
    navigateTo('/');
  };

  const handleSignInClick = () => {
    navigateTo('/sign-in');
  };

  const handleCommunityClick = () => {
    navigateTo('/community');
  };

  // Posts are only ever created in the community, so the home card routes there.
  const handleQuickCompose = (files?: File[]) => {
    navigateTo('/community');
    queueComposeRequest(files);
  };

  const handleRequireAuth = () => {
    toast.error(t('app.authRequiredDiscussion'));
    navigateTo('/sign-in');
  };

  // The mobile "+" opens the dashboard for managers and the community
  // composer for everyone else, who would otherwise bounce off the manager guard.
  const handleCreateClick = () => {
    if (!isUserAuthenticated) {
      handleSignInClick();
      return;
    }
    if (hasManagerAccess(userRole)) {
      handleManagerClick();
      return;
    }
    handleQuickCompose();
  };

  const handleAuthSuccess = useCallback((returnTo?: string) => {
    const requested = returnTo ?? new URLSearchParams(window.location.search).get('returnTo') ?? '/';
    navigateTo(safeSsoReturnTo(requested, window.location.origin), { replace: true });
  }, [navigateTo]);

  const handleSsoRetry = useCallback((returnTo: string) => {
    navigateTo(manualSignInUrl(returnTo), { replace: true });
  }, [navigateTo]);

  useEffect(() => {
    if (currentRoute.view === 'signin' && !isAuthLoading && isUserAuthenticated) handleAuthSuccess();
  }, [currentRoute.view, isAuthLoading, isUserAuthenticated, handleAuthSuccess]);

  const handlePasswordResetSuccess = () => {
    navigateTo('/sign-in', { replace: true });
  };

  const handleProfileClick = () => {
    if (currentRoute.view === 'community') {
      navigateTo('/community/profile');
    } else {
      navigateTo('/profile');
    }
  };

  // The profile page is reached from both the site and the community, so Back
  // returns to wherever the user came from when that was inside the app.
  const handleProfileBack = () => {
    const state: unknown = window.history.state;
    if (state && typeof state === 'object' && 'appNavigation' in state) {
      window.history.back();
    } else {
      handleHomeClick();
    }
  };

  const handleSignOut = () => {
    handleUserLogout();
    navigateTo('/', { replace: true });
  };

  const handleArticleLike = (newsletterId: string) => {
    if (!isUserAuthenticated) {
      handleRequireAuth();
      return;
    }

    toggleNewsletterLike(newsletterId);
  };

  const handleArticleComment = (newsletterId: string, body: string) => {
    if (!isUserAuthenticated) {
      handleRequireAuth();
      return null;
    }

    return addNewsletterComment(newsletterId, body);
  };

  const handleCommentLike = (newsletterId: string, commentId: string) => {
    if (!isUserAuthenticated) {
      handleRequireAuth();
      return;
    }

    toggleCommentLike(newsletterId, commentId);
  };

  const handleToggleBookmark = (newsletterId: string) => {
    if (!isUserAuthenticated) {
      handleRequireAuth();
      return;
    }

    toggleBookmark(newsletterId);
  };

  const handleVotePoll = (newsletterId: string, optionId: string) => {
    if (!isUserAuthenticated) {
      handleRequireAuth();
      return;
    }

    voteNewsletterPoll(newsletterId, optionId);
  };

  const handleRsvpEvent = (newsletterId: string) => {
    if (!isUserAuthenticated) {
      handleRequireAuth();
      return;
    }

    rsvpNewsletterEvent(newsletterId);
  };

  // Render article view
  if (currentRoute.view === 'article' && selectedArticle) {
    return (
      <AppStageShell
        activeTab="home"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
          <Toaster position={toasterPosition} richColors />
          <NewsletterViewer
            newsletter={selectedArticle}
            currentUser={user}
            onBack={handleBackToHome}
            onRequireAuth={handleRequireAuth}
            onToggleLike={handleArticleLike}
            onAddComment={handleArticleComment}
            onToggleCommentLike={handleCommentLike}
            isBookmarked={Boolean(user?.id && selectedArticle.bookmarkedByUserIds.includes(user.id))}
            onToggleBookmark={handleToggleBookmark}
            onVotePoll={handleVotePoll}
            onRsvpEvent={handleRsvpEvent}
          />
        </div>
      </AppStageShell>
    );
  }

  if (currentRoute.view === 'article') {
    return (
      <AppStageShell
        activeTab="home"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex items-center justify-center">
          <Toaster position={toasterPosition} richColors />
          <div className="text-sm font-semibold text-[var(--text-secondary)]">
            {t('app.loadingArticle')}
          </div>
        </div>
      </AppStageShell>
    );
  }

  // Render manager dashboard and manager-only editor
  if (currentRoute.view === 'manager' || currentRoute.view === 'gantt-editor') {
    if (isAuthLoading && !isUserAuthenticated) {
      return (
        <AppStageShell
          activeTab="manager"
          onHomeClick={handleHomeClick}
          onCommunityClick={handleCommunityClick}
          onCreateClick={handleCreateClick}
          onProfileClick={handleProfileClick}
          user={user}
        >
          <div className="min-h-screen bg-[var(--bg-app)] flex items-center justify-center">
            <Toaster position={toasterPosition} richColors />
            <div className="text-sm font-semibold text-[var(--text-secondary)]">
              {t('app.loadingManager')}
            </div>
          </div>
        </AppStageShell>
      );
    }

    if (!isUserAuthenticated || !hasManagerAccess(userRole)) {
      return (
        <AppStageShell
          activeTab="manager"
          onHomeClick={handleHomeClick}
          onCommunityClick={handleCommunityClick}
          onCreateClick={handleCreateClick}
          onProfileClick={handleProfileClick}
          user={user}
        >
          <div className="min-h-screen bg-[var(--bg-app)] flex items-center justify-center">
            <Toaster position={toasterPosition} richColors />
            <div className="text-sm font-semibold text-[var(--text-secondary)]">
              Redirecting to an allowed page...
            </div>
          </div>
        </AppStageShell>
      );
    }

    if (currentRoute.view === 'gantt-editor' && currentRoute.projectId) {
      return (
        <>
          <Toaster position={toasterPosition} richColors />
          <GanttEditorPage
            key={currentRoute.projectId}
            projectId={currentRoute.projectId}
            onBack={() => navigateTo('/manager/gantt')}
            renderShell={(content, onNavigate) => (
              <AppStageShell
                fullViewport
                activeTab="manager"
                onHomeClick={handleHomeClick}
                onCommunityClick={handleCommunityClick}
                onCreateClick={handleCreateClick}
                onProfileClick={handleProfileClick}
                onNavigate={onNavigate}
                user={user}
              >
                {content}
              </AppStageShell>
            )}
          />
        </>
      );
    }

    return (
      <>
        <Toaster position={toasterPosition} richColors />
        <ManagerDashboard
          activeTab={currentRoute.managerSection ?? 'newsletters'}
          onTabChange={handleManagerTabChange}
          onOpenGanttEditor={handleOpenGanttEditor}
          onLogout={handleSignOut}
          onProfileClick={handleProfileClick}
          onHomeClick={handleHomeClick}
          onCommunityClick={handleCommunityClick}
          onCreateClick={handleCreateClick}
          currentUser={user}
          currentUserRole={userRole}
          newsletters={newsletters}
          hasNewsletterList={hasNewsletterList}
          loadNewsletter={loadNewsletter}
          addNewsletter={addNewsletter}
          upsertDraftNewsletter={upsertDraftNewsletter}
          updateNewsletter={updateNewsletter}
          uploadPresentation={uploadPresentation}
          deleteNewsletter={deleteNewsletter}
          sendNewsletterUpdate={sendNewsletterUpdate}
          onToggleNewsletterLike={handleArticleLike}
          onAddNewsletterComment={handleArticleComment}
          onToggleCommentLike={handleCommentLike}
          onVoteNewsletterPoll={handleVotePoll}
          onRsvpNewsletterEvent={handleRsvpEvent}
        />
      </>
    );
  }

  if (currentRoute.view === 'migrate') {
    return (
      <AppStageShell
        activeTab="home"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
          <Toaster position={toasterPosition} richColors />
          <MigratePage onBack={handleHomeClick} />
        </div>
      </AppStageShell>
    );
  }

  if (currentRoute.view === 'signin') {
    return (
      <AppStageShell
        activeTab="home"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
          <Toaster position={toasterPosition} richColors />
          <SignIn onBack={handleHomeClick} onSuccess={handleAuthSuccess} />
        </div>
      </AppStageShell>
    );
  }

  if (currentRoute.view === 'reset-password' && currentRoute.token) {
    return (
      <AppStageShell
        activeTab="home"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
          <Toaster position={toasterPosition} richColors />
          <PasswordResetPage
            token={currentRoute.token}
            onBack={() => navigateTo('/sign-in', { replace: true })}
            onSuccess={handlePasswordResetSuccess}
          />
        </div>
      </AppStageShell>
    );
  }

  if (currentRoute.view === 'verify-email' && currentRoute.token) {
    return (
      <AppStageShell
        activeTab="home"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
          <Toaster position={toasterPosition} richColors />
          <VerifyEmailPage
            token={currentRoute.token}
            onBack={() => navigateTo('/sign-in', { replace: true })}
            onSuccess={handleAuthSuccess}
          />
        </div>
      </AppStageShell>
    );
  }

  if (currentRoute.view === 'sso-callback') {
    return (
      <AppStageShell
        activeTab="home"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
          <Toaster position={toasterPosition} richColors />
          <SSOCallback
            onFinish={handleAuthSuccess}
            onRetry={handleSsoRetry}
          />
        </div>
      </AppStageShell>
    );
  }

  if (currentRoute.view === 'profile') {
    if (isAuthLoading && !isUserAuthenticated) {
      return <div className="min-h-screen bg-[var(--bg-app)]" />;
    }

    if (!isUserAuthenticated) {
      return null;
    }

    return (
      <AppStageShell
        activeTab="profile"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
          <Toaster position={toasterPosition} richColors />
          <ProfilePage onBack={handleProfileBack} onHomeClick={handleHomeClick} onProfileClick={handleProfileClick} onManagerClick={handleManagerClick} onSignOut={handleUserLogout} />
        </div>
      </AppStageShell>
    );
  }

  if (currentRoute.view === 'page' && currentRoute.pageId) {
    return (
      <AppStageShell
        activeTab="home"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <Toaster position={toasterPosition} richColors />
        <OnPremPageView pageId={currentRoute.pageId} onBack={handlePageBack} />
      </AppStageShell>
    );
  }

  if (currentRoute.view === 'about') {
    return (
      <AppStageShell
        activeTab="home"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
          <Toaster position={toasterPosition} richColors />
          <AboutPage onBack={handleHomeClick} />
        </div>
      </AppStageShell>
    );
  }

  if (currentRoute.view === 'unsubscribe') {
    return (
      <AppStageShell
        activeTab="home"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
          <Toaster position={toasterPosition} richColors />
          <UnsubscribePage onBack={handleHomeClick} />
        </div>
      </AppStageShell>
    );
  }

  if (currentRoute.view === 'community') {
    return (
      <AppStageShell
        activeTab="community"
        onHomeClick={handleHomeClick}
        onCommunityClick={handleCommunityClick}
        onCreateClick={handleCreateClick}
        onProfileClick={handleProfileClick}
        user={user}
      >
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
          <Toaster position={toasterPosition} richColors />
          <Navigation
            onManagerClick={handleManagerClick}
            onHomeClick={handleHomeClick}
            onCommunityClick={handleCommunityClick}
            onSignInClick={handleSignInClick}
            onSignOut={handleSignOut}
            onProfileClick={handleProfileClick}
            onSearch={(query) => {
              setSearchQuery(query);
              navigateTo(`/?search=${encodeURIComponent(query)}`);
            }}
            onSearchChange={setSearchQuery}
            isAuthenticated={isUserAuthenticated}
            authName={user?.name}
            activeTab="community"
          />
          <CommunityPage
            pathname={currentRoute.pathname}
            isAuthenticated={isUserAuthenticated}
            onNavigate={(pathname) => navigateTo(pathname)}
            onRequireAuth={handleRequireAuth}
            onLeave={handleHomeClick}
            onOpenModeration={() => navigateTo('/manager/community')}
          />
        </div>
      </AppStageShell>
    );
  }

  // Render home page
  return (
    <AppStageShell
      activeTab="home"
      onHomeClick={handleHomeClick}
      onCommunityClick={handleCommunityClick}
      onCreateClick={handleCreateClick}
      onProfileClick={handleProfileClick}
      user={user}
    >
      <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
        <Toaster position={toasterPosition} richColors />
        <Navigation
          onManagerClick={handleManagerClick}
          onHomeClick={handleHomeClick}
          onCommunityClick={handleCommunityClick}
          onSignInClick={handleSignInClick}
          onSignOut={handleSignOut}
          onProfileClick={handleProfileClick}
          onSearch={setSearchQuery}
          onSearchChange={setSearchQuery}
          isAuthenticated={isUserAuthenticated}
          authName={user?.name}
        />
        <main>
          <EditionSwitcher edition={homeEdition} onChange={handleEditionChange} />
          {!isSearchActive && homeEdition === 'onprem' ? (
            <OnPremHero
              name={editionName(editionSettings, 'onprem', locale)}
              featuredNewsletter={badgeFilter.length > 0 ? null : publishedNewsletters[0] ?? null}
              onArticleClick={handleArticleClick}
              onArticleIntent={handleArticleIntent}
            />
          ) : null}
          {!isSearchActive && homeEdition === 'internet' ? (
            <div className="pt-4">
              <HeroBanner
                featuredNewsletter={publishedNewsletters[0] ?? null}
                onArticleClick={handleArticleClick}
                onArticleIntent={handleArticleIntent}
              />
            </div>
          ) : null}

          <div className="w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
            {isSearchActive ? (
              <section className="mb-8 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-5 shadow-xs">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--primary-accent)]">
                      {t('app.search.label')}
                    </p>
                    <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                      {feed.isLoading || trimmedSearchQuery !== debouncedSearch ? t('latest.loading') : t('app.search.results', { count: feed.totalItems })}
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    {t('app.search.matches', { query: trimmedSearchQuery })}
                  </p>
                </div>
              </section>
            ) : null}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Center Main Feed Column */}
              <div className="lg:col-span-8 space-y-8">
                {!isSearchActive && homeEdition === 'onprem' ? (
                  <>
                    <OnPremLinkCards onOpenPage={handleOpenPage} />
                    <OnPremBadgeFilter value={badgeFilter} onChange={setBadgeFilter} />
                  </>
                ) : null}
                {!isSearchActive && homeEdition === 'internet' && (
                  <>
                    <OurWriters
                      newsletters={publishedNewsletters}
                      onArticleClick={handleArticleClick}
                      onNavigate={navigateTo}
                    />

                    {/* Reference: Create Post / Quick Compose Card */}
                    <QuickComposeCard user={user} onCompose={handleQuickCompose} />
                  </>
                )}

                {filteredNewsletters.length > 0 ? (
                  <PopularArticles
                    newsletters={filteredNewsletters}
                    onArticleClick={handleArticleClick}
                    onArticleIntent={handleArticleIntent}
                  />
                ) : null}
                <LatestArticles
                  newsletters={filteredNewsletters}
                  activeTab={feedTab}
                  onTabChange={setFeedTab}
                  isLoading={feed.isLoading || trimmedSearchQuery !== debouncedSearch}
                  isLoadingMore={feed.isLoadingMore}
                  hasMore={feed.hasMore}
                  error={feed.error}
                  onLoadMore={feed.loadMore}
                  onRetry={feed.retry}
                  emptyMessage={isSearchActive ? t('app.search.noMatchesTitle') : homeEdition === 'onprem' ? t(badgeFilter.length > 0 ? 'onprem.emptyFiltered' : 'onprem.empty') : undefined}
                  onArticleClick={handleArticleClick}
                  onArticleIntent={handleArticleIntent}
                />
              </div>

              {/* Right Sidebar Column */}
              <PageScrollSidebar>
                <Sidebar
                  publishedCount={publishedNewsletters.length}
                  onNavigate={navigateTo}
                />
              </PageScrollSidebar>
            </div>
          </div>
        </main>
      </div>
    </AppStageShell>
  );
}

export default App;
