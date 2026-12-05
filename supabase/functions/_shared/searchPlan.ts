/**
 * The typed actions the property-search assistant can ask the app to perform.
 *
 * Shared by the app (which builds plans on the device and executes every
 * plan) and the `search-assistant` Edge Function (which turns the AI model's
 * tool calls into a plan). Both validate against these schemas, so a plan
 * the server accepts is a plan the app can run, and a malformed one is
 * refused on both sides.
 *
 * What a plan can and cannot carry:
 * - Search criteria the user stated (place, type, price range, bedrooms,
 *   parking, purpose) and a sort order. A place is any city or country the
 *   user names; whether a source covers it is for the app to say.
 * - References to results by their position in the list the user saw (1 is
 *   the first), or to the listing the user selected last.
 * - Never a listing id, a listing's price, a link, a rent or a return. Those
 *   come only from the app's own data and calculations.
 *
 * This file must stay plain TypeScript that runs in both Deno and the app:
 * import nothing but zod.
 */
import { z } from 'zod';

export const SEARCH_PROPERTY_TYPES = ['apartment', 'house', 'villa', 'commercial', 'office', 'retail', 'land'] as const;
export const BEDROOM_VALUES = ['0', '1', '2', '3', '4+'] as const;
export const PARKING_WISHES = ['any', 'preferred', 'required'] as const;
export const PURPOSES = ['rental', 'own_use'] as const;
export const SORT_ORDERS = ['price_asc', 'price_desc', 'price_per_sqm', 'newest', 'metro_distance'] as const;
/**
 * How the user counted rooms: Turkish "2+1" (bedrooms + living room),
 * Bulgarian room counts (the living room is a room) or plain bedrooms.
 */
export const ROOM_CONVENTIONS = ['tr_plus', 'bg_rooms', 'bedrooms'] as const;
export const CLARIFY_TOPICS = ['city', 'room_count', 'budget_bound', 'which_result', 'not_understood'] as const;
export type ClarifyTopic = (typeof CLARIFY_TOPICS)[number];
export const LISTING_PARKING = ['garage', 'parking_space', 'none', 'not_stated'] as const;

/** Largest result list a plan may refer to. */
export const MAX_RESULTS = 100;

const decimalAmount = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'invalid_amount');
const currencyCode = z.string().regex(/^[A-Z]{3}$/, 'invalid_currency');
const position = z.number().int().min(1).max(MAX_RESULTS);
const placeText = z.string().trim().min(1).max(60);

/**
 * Where to search: a city or town, a country, or both. Any place in the
 * world; nothing here limits the search to places with listings.
 */
export const placeSchema = z
  .strictObject({
    /** City or town: its English name when known, otherwise as the user wrote it. */
    city: placeText.optional(),
    /** ISO 3166-1 alpha-2. */
    country: z.string().regex(/^[A-Z]{2}$/, 'invalid_country').optional(),
  })
  .refine((p) => !!p.city || !!p.country, { message: 'empty_place' });
export type PlaceInput = z.infer<typeof placeSchema>;

export const refSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('position'), position }),
  z.strictObject({ kind: z.literal('selected') }),
]);
export type ResultRef = z.infer<typeof refSchema>;

export const roomRequestSchema = z.strictObject({
  /** The user's own words for the size, e.g. "1+1 veya 2+1". */
  text: z.string().trim().min(1).max(60),
  convention: z.enum(ROOM_CONVENTIONS),
});

/**
 * A change to the search criteria. An omitted field stays as it is; `null`
 * clears it.
 */
export const criteriaPatchSchema = z.strictObject({
  place: placeSchema.optional(),
  propertyType: z.enum(SEARCH_PROPERTY_TYPES).nullable().optional(),
  currency: currencyCode.optional(),
  minPrice: decimalAmount.nullable().optional(),
  maxPrice: decimalAmount.nullable().optional(),
  bedrooms: z.array(z.enum(BEDROOM_VALUES)).max(BEDROOM_VALUES.length).nullable().optional(),
  roomRequest: roomRequestSchema.nullable().optional(),
  parking: z.enum(PARKING_WISHES).optional(),
  purpose: z.enum(PURPOSES).nullable().optional(),
});
export type CriteriaPatch = z.infer<typeof criteriaPatchSchema>;

/** The full criteria of the current search, as the app holds them. */
export const criteriaSchema = z.strictObject({
  place: placeSchema,
  propertyType: z.enum(SEARCH_PROPERTY_TYPES).optional(),
  currency: currencyCode,
  minPrice: decimalAmount.optional(),
  maxPrice: decimalAmount.optional(),
  bedrooms: z.array(z.enum(BEDROOM_VALUES)).max(BEDROOM_VALUES.length),
  roomRequest: roomRequestSchema.optional(),
  parking: z.enum(PARKING_WISHES),
  purpose: z.enum(PURPOSES).optional(),
  sort: z.enum(SORT_ORDERS),
});
export type SearchCriteria = z.infer<typeof criteriaSchema>;

const choiceSchema = z.strictObject({ mode: z.enum(['new', 'refine']), patch: criteriaPatchSchema });

export const actionSchema = z.discriminatedUnion('type', [
  /** `new` starts from default criteria; `refine` changes only the fields in the patch. */
  z.strictObject({ type: z.literal('update_criteria'), mode: z.enum(['new', 'refine']), patch: criteriaPatchSchema }),
  z.strictObject({ type: z.literal('sort'), order: z.enum(SORT_ORDERS) }),
  z.strictObject({ type: z.literal('select'), ref: refSchema }),
  z.strictObject({ type: z.literal('save'), ref: refSchema }),
  z.strictObject({ type: z.literal('compare'), refs: z.array(refSchema).min(2).max(4) }),
  z.strictObject({ type: z.literal('analyze'), ref: refSchema }),
  z.strictObject({ type: z.literal('explain_rent'), ref: refSchema }),
  /** A short question; the app writes the wording. `choices` are ready-made answers. */
  z.strictObject({ type: z.literal('clarify'), topic: z.enum(CLARIFY_TOPICS), choices: z.array(choiceSchema).max(3) }),
]);
export type AssistantAction = z.infer<typeof actionSchema>;

export const planSchema = z.strictObject({ actions: z.array(actionSchema).min(1).max(6) });
export type AssistantPlan = z.infer<typeof planSchema>;

/** One result as the user saw it: only facts the model may need to resolve "the cheapest one" or "the one in Lozenets". */
export const visibleResultSchema = z.strictObject({
  position,
  neighborhood: z.string().max(80).optional(),
  /** Absent when the source states no price (a link-only result). */
  price: decimalAmount.optional(),
  currency: currencyCode.optional(),
  bedrooms: z.number().int().min(0).max(20).optional(),
  parking: z.enum(LISTING_PARKING),
  metroDistanceM: z.number().int().min(0).max(100_000).optional(),
});

/** What the app sends to the search-assistant Edge Function. */
export const assistantRequestSchema = z
  .strictObject({
    utterance: z.string().trim().min(1).max(500),
    locale: z.enum(['en', 'tr']),
    criteria: criteriaSchema,
    results: z.array(visibleResultSchema).max(MAX_RESULTS),
    selectedPosition: position.nullable(),
    history: z
      .array(z.strictObject({ role: z.enum(['user', 'assistant']), text: z.string().max(500) }))
      .max(8),
  })
  .refine((r) => r.results.every((x, i) => x.position === i + 1), { message: 'positions_not_in_order', path: ['results'] })
  .refine((r) => r.selectedPosition === null || r.selectedPosition <= r.results.length, {
    message: 'selected_out_of_range',
    path: ['selectedPosition'],
  });
export type AssistantRequest = z.infer<typeof assistantRequestSchema>;

export type PlanIssue =
  | { readonly code: 'position_out_of_range'; readonly position: number }
  | { readonly code: 'no_selection' }
  | { readonly code: 'duplicate_refs' }
  | { readonly code: 'price_range_inverted' }
  | { readonly code: 'clarify_not_alone' };

export interface PlanContext {
  /** Number of results the user saw. */
  readonly resultCount: number;
  readonly hasSelection: boolean;
}

function refIssues(ref: ResultRef, ctx: PlanContext): PlanIssue[] {
  if (ref.kind === 'selected') return ctx.hasSelection ? [] : [{ code: 'no_selection' }];
  return ref.position <= ctx.resultCount ? [] : [{ code: 'position_out_of_range', position: ref.position }];
}

/**
 * Checks a well-formed plan against what the user saw: references must point
 * at a result that exists, and a price range must not be inverted.
 */
export function planIssues(plan: AssistantPlan, ctx: PlanContext): PlanIssue[] {
  const issues: PlanIssue[] = [];
  if (plan.actions.length > 1 && plan.actions.some((a) => a.type === 'clarify')) issues.push({ code: 'clarify_not_alone' });
  for (const a of plan.actions) {
    switch (a.type) {
      case 'update_criteria': {
        const { minPrice, maxPrice } = a.patch;
        if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) issues.push({ code: 'price_range_inverted' });
        break;
      }
      case 'select':
      case 'save':
      case 'analyze':
      case 'explain_rent':
        issues.push(...refIssues(a.ref, ctx));
        break;
      case 'compare': {
        for (const r of a.refs) issues.push(...refIssues(r, ctx));
        const keys = a.refs.map((r) => (r.kind === 'selected' ? 'selected' : String(r.position)));
        if (new Set(keys).size !== keys.length) issues.push({ code: 'duplicate_refs' });
        break;
      }
      case 'sort':
      case 'clarify':
        break;
    }
  }
  return issues;
}

/**
 * Parses and checks a plan. A plan whose references do not match what the
 * user saw is replaced by a question about which result they mean, so a
 * wrong guess is never acted on.
 */
export function acceptPlan(
  raw: unknown,
  ctx: PlanContext,
): { readonly ok: true; readonly plan: AssistantPlan; readonly issues: readonly PlanIssue[] } | { readonly ok: false; readonly error: string } {
  const parsed = planSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'invalid_plan' };
  const issues = planIssues(parsed.data, ctx);
  if (!issues.length) return { ok: true, plan: parsed.data, issues };
  const refProblem = issues.some((i) => i.code === 'position_out_of_range' || i.code === 'no_selection' || i.code === 'duplicate_refs');
  const topic = refProblem ? 'which_result' : issues.some((i) => i.code === 'price_range_inverted') ? 'budget_bound' : 'not_understood';
  return { ok: true, plan: { actions: [{ type: 'clarify', topic, choices: [] }] }, issues };
}
