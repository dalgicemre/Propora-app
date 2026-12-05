/**
 * Runs a validated plan against the app's own data. Pure: it returns what
 * should change (criteria, selection, saves, cards to show, a question to
 * ask) and the screen applies it.
 *
 * References are resolved against the results exactly as the user saw them
 * before this request, even when the same request also changes the search:
 * "the second one" is always the second card on the screen.
 */
import { filterListings } from '@/features/listings/filter';
import { currencyForPlace, normalizePlace } from '@/features/listings/places';
import { defaultFilters } from '@/features/listings/store';
import type { Listing, ListingFilters } from '@/features/listings/types';
import type { FxRate } from '@/lib/finance';

import type { AssistantAction, AssistantPlan, CriteriaPatch, ResultRef } from './plan';
import type { AssistantCard, ClarifyChoice } from './store';

export interface ExecutionInput {
  readonly plan: AssistantPlan;
  readonly criteria: ListingFilters;
  readonly hasSearch: boolean;
  /** Ids of the results the user saw, in order. */
  readonly visibleIds: readonly string[];
  readonly selectedId?: string;
  /** Every listing of the market in the current mode, before filters. */
  readonly listings: readonly Listing[];
  readonly rates: readonly FxRate[];
}

export interface ResolvedListing {
  readonly listing: Listing;
  /** Position in the list the user saw, when it was on it. */
  readonly position?: number;
}

/** What happened, in order, for the reply. */
export type Outcome =
  | { readonly kind: 'search'; readonly mode: 'new' | 'refine'; readonly changed: readonly (keyof CriteriaPatch)[] }
  | { readonly kind: 'sorted'; readonly order: ListingFilters['sort'] }
  | { readonly kind: 'selected'; readonly item: ResolvedListing }
  | { readonly kind: 'saved'; readonly item: ResolvedListing; readonly already: boolean }
  | { readonly kind: 'compared'; readonly items: readonly ResolvedListing[] }
  | { readonly kind: 'analyze'; readonly item: ResolvedListing }
  | { readonly kind: 'explained'; readonly item: ResolvedListing }
  | { readonly kind: 'clarify'; readonly topic: Extract<AssistantAction, { type: 'clarify' }>['topic'] };

export interface ExecutionResult {
  readonly criteria: ListingFilters;
  readonly criteriaChanged: boolean;
  readonly searched: boolean;
  /** Results after this request, in the order they will be shown. */
  readonly results: readonly Listing[];
  readonly selectedId?: string;
  readonly toSave: readonly Listing[];
  readonly analyze?: Listing;
  readonly cards: readonly AssistantCard[];
  readonly choices: readonly ClarifyChoice[];
  readonly outcomes: readonly Outcome[];
}

/**
 * Applies a criteria patch. `new` starts from the place's defaults; `refine`
 * changes only what the patch names. A new place without a price range
 * prices in that place's usual currency; with a range, the range keeps the
 * currency the user said it in.
 */
export function applyPatch(base: ListingFilters, mode: 'new' | 'refine', patch: CriteriaPatch): ListingFilters {
  const start: ListingFilters = mode === 'new' ? defaultFilters(patch.place ?? base.place, base.currency) : base;
  const next: { -readonly [K in keyof ListingFilters]: ListingFilters[K] } = { ...start };
  if (patch.place) {
    const place = normalizePlace(patch.place);
    next.place = place;
    const ranged = !!(next.minPrice || next.maxPrice || patch.minPrice || patch.maxPrice);
    if (mode === 'refine' && !ranged) next.currency = currencyForPlace(place) ?? next.currency;
  }
  if (patch.currency) next.currency = patch.currency;
  if (patch.propertyType !== undefined) next.propertyType = patch.propertyType ?? undefined;
  if (patch.minPrice !== undefined) next.minPrice = patch.minPrice ?? undefined;
  if (patch.maxPrice !== undefined) next.maxPrice = patch.maxPrice ?? undefined;
  if (patch.bedrooms !== undefined) {
    next.bedrooms = patch.bedrooms ?? [];
    // The user's room words describe the old bedroom choice; drop them unless the patch brings new ones.
    if (patch.roomRequest === undefined) next.roomRequest = undefined;
  }
  if (patch.roomRequest !== undefined) next.roomRequest = patch.roomRequest ?? undefined;
  if (patch.parking) next.parking = patch.parking;
  if (patch.purpose !== undefined) next.purpose = patch.purpose ?? undefined;
  return next;
}

export function executePlan(input: ExecutionInput): ExecutionResult {
  const byId = new Map(input.listings.map((l) => [l.id, l]));
  const resolve = (ref: ResultRef): ResolvedListing | undefined => {
    if (ref.kind === 'selected') {
      const listing = input.selectedId ? byId.get(input.selectedId) : undefined;
      if (!listing) return undefined;
      const at = input.visibleIds.indexOf(listing.id);
      return { listing, position: at === -1 ? undefined : at + 1 };
    }
    const id = input.visibleIds[ref.position - 1];
    const listing = id ? byId.get(id) : undefined;
    return listing ? { listing, position: ref.position } : undefined;
  };

  let criteria = input.criteria;
  let criteriaChanged = false;
  let searched = false;
  let selectedId = input.selectedId;
  const toSave: Listing[] = [];
  const cards: AssistantCard[] = [];
  const outcomes: Outcome[] = [];
  let choices: ClarifyChoice[] = [];
  let analyze: Listing | undefined;
  let unresolved = false;

  for (const action of input.plan.actions) {
    switch (action.type) {
      case 'update_criteria': {
        const before = criteria;
        criteria = applyPatch(criteria, action.mode, action.patch);
        if (action.mode === 'new' && !input.plan.actions.some((a) => a.type === 'sort')) criteria = { ...criteria, sort: 'price_asc' };
        criteriaChanged = criteriaChanged || JSON.stringify(before) !== JSON.stringify(criteria);
        searched = true;
        // Only what now differs: restating a preference the search already has is not a change.
        const changed = (Object.keys(action.patch) as (keyof CriteriaPatch)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(criteria[k]));
        outcomes.push({ kind: 'search', mode: action.mode, changed });
        break;
      }
      case 'sort':
        criteria = { ...criteria, sort: action.order };
        criteriaChanged = true;
        searched = searched || input.hasSearch;
        outcomes.push({ kind: 'sorted', order: action.order });
        break;
      case 'select':
      case 'save':
      case 'analyze':
      case 'explain_rent': {
        const item = resolve(action.ref);
        if (!item) {
          unresolved = true;
          break;
        }
        selectedId = item.listing.id;
        if (action.type === 'select') outcomes.push({ kind: 'selected', item });
        if (action.type === 'save') {
          const already = toSave.some((l) => l.id === item.listing.id);
          if (!already) toSave.push(item.listing);
          outcomes.push({ kind: 'saved', item, already: false });
        }
        if (action.type === 'analyze') {
          analyze = item.listing;
          outcomes.push({ kind: 'analyze', item });
        }
        if (action.type === 'explain_rent') {
          cards.push({ kind: 'rent', listingId: item.listing.id, position: item.position });
          outcomes.push({ kind: 'explained', item });
        }
        break;
      }
      case 'compare': {
        const items = action.refs.map(resolve);
        if (items.some((i) => !i)) {
          unresolved = true;
          break;
        }
        const resolved = items as ResolvedListing[];
        cards.push({ kind: 'compare', items: resolved.map((i) => ({ listingId: i.listing.id, position: i.position })) });
        outcomes.push({ kind: 'compared', items: resolved });
        selectedId ??= resolved[0]?.listing.id;
        break;
      }
      case 'clarify':
        choices = action.choices.map((c) => ({ mode: c.mode, patch: c.patch, topic: action.topic }));
        outcomes.push({ kind: 'clarify', topic: action.topic });
        break;
    }
  }

  if (unresolved) {
    // A reference that does not match a visible result is never guessed.
    return {
      criteria: input.criteria,
      criteriaChanged: false,
      searched: false,
      results: input.visibleIds.map((id) => byId.get(id)).filter((l): l is Listing => !!l),
      selectedId: input.selectedId,
      toSave: [],
      cards: [],
      choices: [],
      outcomes: [{ kind: 'clarify', topic: 'which_result' }],
    };
  }

  const results = filterListings(input.listings, criteria, input.rates).items;
  return { criteria, criteriaChanged, searched, results, selectedId, toSave, analyze, cards, choices, outcomes };
}
