import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { DEFAULT_EDITION_SETTINGS, readDefaultEdition, subscribeToDefaultEdition, writeDefaultEdition } from '@/lib/editions';
import { fetchBadges, fetchCards, fetchEditionSettings, fetchPages, subscribeToOnPremChanges } from '@/lib/pocketbase/onprem';
import type { EditionSettings, NewsletterEdition, OnPremBadge, OnPremCard, OnPremPage } from '@/types/onprem';

/**
 * Reads one On-Prem resource and reads it again after any On-Prem mutation.
 * The last value stays on screen while a refresh is in flight.
 */
function useOnPremResource<T>(load: (force?: boolean) => Promise<T>, initial: T, enabled = true) {
  const [state, setState] = useState<{ data: T; isLoading: boolean; error: string | null }>({ data: initial, isLoading: enabled, error: null });
  const [revision, setRevision] = useState(0);

  useEffect(() => subscribeToOnPremChanges(() => setRevision((value) => value + 1)), []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    load().then(
      (data) => { if (!cancelled) setState({ data, isLoading: false, error: null }); },
      (error: unknown) => { if (!cancelled) setState((current) => ({ ...current, isLoading: false, error: error instanceof Error ? error.message : String(error) })); },
    );
    return () => { cancelled = true; };
  }, [enabled, load, revision]);

  const reload = useCallback(() => setRevision((value) => value + 1), []);
  return { ...state, reload };
}

export function useEditionSettings(): { settings: EditionSettings; isLoading: boolean } {
  const { data, isLoading } = useOnPremResource(fetchEditionSettings, DEFAULT_EDITION_SETTINGS);
  return { settings: data, isLoading };
}

const NO_BADGES: OnPremBadge[] = [];
const NO_CARDS: OnPremCard[] = [];
const NO_PAGES: OnPremPage[] = [];

export function useOnPremBadges(enabled = true) {
  const { data, isLoading, error, reload } = useOnPremResource(fetchBadges, NO_BADGES, enabled);
  return { badges: data, isLoading, error, reload };
}

export function useOnPremCards(enabled = true) {
  const { data, isLoading, error, reload } = useOnPremResource(fetchCards, NO_CARDS, enabled);
  return { cards: data, isLoading, error, reload };
}

export function useOnPremPages(enabled = true) {
  const { data, isLoading, error, reload } = useOnPremResource(fetchPages, NO_PAGES, enabled);
  return { pages: data, isLoading, error, reload };
}

export function useDefaultEdition(): [NewsletterEdition, (edition: NewsletterEdition) => void] {
  const edition = useSyncExternalStore(subscribeToDefaultEdition, readDefaultEdition, () => 'internet' as const);
  return [edition, writeDefaultEdition];
}
