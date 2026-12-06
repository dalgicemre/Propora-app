/**
 * The search conversation on Discover. One path for typed, spoken and tapped
 * requests:
 *
 *   request → plan (AI assistant on the server, or the rules on this device)
 *           → executePlan (the app's own search, ranking, saving, comparison)
 *           → reply written by the app from its own results.
 *
 * Positions always count in the list as it is on screen when the request is
 * made. The criteria live in the shared listing search store, so the full
 * search screen and Discover always show the same search.
 */
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo } from 'react';

import { changedPreferences } from '@/features/discover/presentation';
import { filterListings } from '@/features/listings/filter';
import { samePlace } from '@/features/listings/places';
import { liveErrorCodeOf, placeCoverage, placeListingsQuery, usePlaceListings, usePlaceRentals } from '@/features/listings/providers';
import { estimateRent } from '@/features/listings/rentEvidence';
import { useSavedListings } from '@/features/listings/saved';
import { defaultMode, useListingSearchStore } from '@/features/listings/store';
import type { Listing, ListingFilters, RentalListing, SourceReport } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useSettings } from '@/stores/settings';

import { analysisHref } from './analysisLink';
import { executePlan, type ExecutionResult } from './execute';
import { askForCity, interpretLocally } from './interpret';
import type { AssistantPlan } from './plan';
import { interpretRemotely, remoteAssistantStatus, RemoteAssistantError } from './remote';
import { composeReply } from './reply';
import { buildAssistantRequest } from './request';
import { useAssistantStore, type ClarifyChoice, type InputMethod, type Interpreter } from './store';

const NO_LISTINGS: readonly Listing[] = [];
const NO_RENTALS: readonly RentalListing[] = [];
const NO_SOURCES: readonly SourceReport[] = [];

/** A search is in effect when the conversation ran one or saved preferences are on screen. */
function searchInEffect(): boolean {
  return useAssistantStore.getState().hasSearch || useListingSearchStore.getState().seeded;
}

export interface AssistantView {
  readonly criteria: ListingFilters;
  /** Every match, in search order. */
  readonly results: readonly Listing[];
  /** The matches on screen; positions count in this list. */
  readonly shown: readonly Listing[];
  readonly missingRates: readonly string[];
  /** Listings a price range left out only because they state no price. */
  readonly unpriced: number;
  /** Every listing of the market in the current mode, before filters (for cards about a listing no longer shown). */
  readonly everything: readonly Listing[];
  /** How each live source answered the search. */
  readonly sources: readonly SourceReport[];
  /** Rent evidence for the market in the current mode. */
  readonly rentals: readonly RentalListing[];
  readonly loading: boolean;
  /** The listings could not be loaded (a live source that failed). */
  readonly error: unknown;
  readonly isError: boolean;
  retry(): void;
  submit(text: string, input: Exclude<InputMethod, 'choice'>): Promise<void>;
  choose(choice: ClarifyChoice, label: string): void;
}

export function useAssistant(): AssistantView {
  const { t, i18n } = useTranslation();
  const fmt = useFormat();
  const queryClient = useQueryClient();
  const mode = useListingSearchStore((s) => s.mode);
  const criteria = useListingSearchStore((s) => s.filters);
  const rates = useSettings((s) => s.fxRates);
  const listings = usePlaceListings(mode, criteria.place);
  const rentals = usePlaceRentals(mode, criteria.place);
  const shownCount = useAssistantStore((s) => s.shown);
  const all = listings.data?.listings ?? NO_LISTINGS;

  const search = useMemo(() => filterListings(all, criteria, rates), [all, criteria, rates]);
  const shown = useMemo(() => search.items.slice(0, shownCount), [search.items, shownCount]);

  /** Runs a checked plan and writes the reply. */
  const run = async (
    plan: AssistantPlan,
    meta: { readonly interpreter?: Interpreter; readonly fallbackReason?: string },
    listingsNow: readonly Listing[],
  ): Promise<ExecutionResult> => {
    const store = useAssistantStore.getState();
    const hadSearch = searchInEffect();
    const visibleIds = shown.map((l) => l.id);
    const input = { plan, criteria, hasSearch: hadSearch, visibleIds, selectedId: store.selectedId, listings: listingsNow, rates };
    let result = executePlan(input);
    // A search at another place counts that place's listings, in the mode the place has, never the old place's.
    const moved = !samePlace(result.criteria.place, criteria.place);
    const nextMode = moved ? defaultMode(result.criteria.place) : mode;
    if (moved) result = executePlan({ ...input, listings: (await queryClient.fetchQuery(placeListingsQuery(nextMode, result.criteria.place))).listings });

    if (result.criteriaChanged) {
      useListingSearchStore.getState().replaceFilters(result.criteria);
      if (nextMode !== mode) useListingSearchStore.getState().setMode(nextMode);
    }
    // Only a change to an earlier search is marked: on a first search every chip is new, and marking them all says nothing.
    store.setChanged(result.criteriaChanged && hadSearch ? changedPreferences(criteria, result.criteria) : []);
    if (result.searched) store.setSearched();
    store.select(result.selectedId);

    const alreadySaved = new Set<string>();
    for (const l of result.toSave) {
      if (useSavedListings.getState().save(l)) track('listing_saved', { mode: nextMode, from: 'assistant' });
      else alreadySaved.add(l.id);
    }
    const outcomes = result.outcomes.map((o) => (o.kind === 'saved' ? { ...o, already: alreadySaved.has(o.item.listing.id) } : o));

    store.addTurn({
      role: 'assistant',
      text: composeReply(outcomes, {
        t,
        fmt,
        criteria: result.criteria,
        results: result.results,
        hasResultsBefore: visibleIds.length > 0,
        noSource: placeCoverage(nextMode, result.criteria.place) === 'none',
      }),
      interpreter: meta.interpreter,
      fallbackReason: meta.fallbackReason,
      cards: result.cards,
      choices: result.choices,
    });

    if (result.analyze) openAnalysis(result.analyze);
    return result;
  };

  const openAnalysis = (listing: Listing) => {
    const a = useAssistantStore.getState().assumptions[listing.id] ?? {};
    router.push(analysisHref(listing, a, estimateRent(listing, rentals.data ?? [])));
  };

  const submit = async (text: string, input: Exclude<InputMethod, 'choice'>) => {
    const utterance = text.trim();
    const store = useAssistantStore.getState();
    if (!utterance || store.busy) return;
    store.addTurn({ role: 'user', text: utterance, input });
    store.setBusy(true);
    try {
      const listingsNow = listings.data?.listings ?? (await queryClient.fetchQuery(placeListingsQuery(mode, criteria.place))).listings;
      const selected = store.selectedId ? listingsNow.find((l) => l.id === store.selectedId) : undefined;
      const ctx = { criteria, resultCount: shown.length, hasSelection: !!selected, hasSearch: searchInEffect() };

      let plan: AssistantPlan | undefined;
      let interpreter: Interpreter = 'device';
      let fallbackReason: string | undefined;
      const remote = remoteAssistantStatus();
      if (remote === 'ready') {
        try {
          const remotePlan = await interpretRemotely(
            buildAssistantRequest({
              utterance,
              locale: i18n.language === 'tr' ? 'tr' : 'en',
              criteria,
              shown,
              selectedId: selected?.id,
              // The turn just added is the utterance itself.
              turns: store.turns,
            }),
          );
          plan = askForCity(remotePlan, ctx.hasSearch, criteria.place);
          interpreter = 'ai';
        } catch (e) {
          fallbackReason = e instanceof RemoteAssistantError ? e.code : 'unavailable';
        }
      } else {
        fallbackReason = remote;
      }
      plan ??= interpretLocally(utterance, ctx);

      const result = await run(plan, { interpreter, fallbackReason }, listingsNow);
      // Counts and kinds only: the words of the request are never sent to analytics.
      track('assistant_request', {
        input,
        interpreter,
        fallback: fallbackReason ?? 'none',
        actions: plan.actions.map((a) => a.type).join(','),
        results: result.results.length,
      });
    } catch (e) {
      sourceFailed(e);
      track('assistant_request', { input, interpreter: 'none', fallback: 'source_error', actions: '', results: 0 });
    } finally {
      useAssistantStore.getState().setBusy(false);
    }
  };

  /** The listings could not be loaded (a live source that failed): say so, and show nothing in their place. */
  const sourceFailed = (e: unknown) => {
    useAssistantStore.getState().addTurn({
      role: 'assistant',
      text: t('assistant.sourceError', { reason: t(`listings.liveError.${liveErrorCodeOf(e)}`) }),
    });
  };

  /** A ready-made answer to the assistant's question: runs as given, with nothing to interpret. */
  const choose = (choice: ClarifyChoice, label: string) => {
    const store = useAssistantStore.getState();
    if (store.busy) return;
    store.addTurn({ role: 'user', text: label, input: 'choice' });
    store.setBusy(true);
    run({ actions: [{ type: 'update_criteria', mode: choice.mode, patch: choice.patch }] }, {}, all)
      .catch(sourceFailed)
      .finally(() => useAssistantStore.getState().setBusy(false));
  };

  return {
    criteria,
    results: search.items,
    shown,
    missingRates: search.missingRates,
    unpriced: search.unpriced,
    everything: all,
    sources: listings.data?.sources ?? NO_SOURCES,
    rentals: rentals.data ?? NO_RENTALS,
    loading: listings.isLoading,
    error: listings.error,
    isError: listings.isError,
    retry: () => void listings.refetch(),
    submit,
    choose,
  };
}
