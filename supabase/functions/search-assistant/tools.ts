/**
 * The tools the AI model is given, one per application action, and the
 * conversion of its tool calls into a plan the app can run.
 *
 * The tool schemas are written for strict tool use: every object lists all of
 * its properties as required and allows no others, and an optional value is
 * expressed as "or null". They use no numeric, length or pattern limits;
 * those are checked afterwards, when the converted plan is parsed with the
 * shared zod schema (`acceptPlan`).
 *
 * Nothing in a tool call can carry a listing id, a listing's price, a link or
 * a calculated figure. A result is named only by its position in the list
 * the user saw, which the app resolves against its own data.
 */
import { z } from 'zod';

import {
  acceptPlan,
  BEDROOM_VALUES,
  CLARIFY_TOPICS,
  PARKING_WISHES,
  PURPOSES,
  ROOM_CONVENTIONS,
  SEARCH_PROPERTY_TYPES,
  SORT_ORDERS,
  type AssistantAction,
  type AssistantPlan,
  type CriteriaPatch,
  type PlanContext,
  type PlanIssue,
  type ResultRef,
} from '../_shared/searchPlan.ts';

/** Criteria fields the user can ask to remove ("forget the budget"). */
export const CLEARABLE_FIELDS = ['propertyType', 'minPrice', 'maxPrice', 'bedrooms', 'roomRequest', 'purpose'] as const;

type JsonSchema = Readonly<Record<string, unknown>>;

const nullable = (schema: JsonSchema): JsonSchema => ({ anyOf: [schema, { type: 'null' }] });
const enumOf = (values: readonly string[], description?: string): JsonSchema => ({
  type: 'string',
  enum: [...values],
  ...(description ? { description } : {}),
});
const object = (properties: Record<string, JsonSchema>, description?: string): JsonSchema => ({
  type: 'object',
  ...(description ? { description } : {}),
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const patchProperties: Record<string, JsonSchema> = {
  place: nullable(
    object(
      {
        city: nullable({ type: 'string', description: 'The city or town, by its usual English name when it has one ("Lisbon" for "Lizbon"), otherwise as written. Null for a whole country.' }),
        country: nullable({ type: 'string', description: 'ISO 3166-1 alpha-2 code of the country, e.g. "PT". Null when unknown.' }),
      },
      'Where to search, only when the user named a place. Any place in the world can be searched.',
    ),
  ),
  propertyType: nullable(enumOf(SEARCH_PROPERTY_TYPES)),
  currency: nullable({ type: 'string', description: 'ISO 4217 code of the budget, e.g. EUR. Null if the user named no currency.' }),
  minPrice: nullable({ type: 'string', description: 'Lowest price as whole digits with no separators, e.g. "100000".' }),
  maxPrice: nullable({ type: 'string', description: 'Highest price as whole digits with no separators, e.g. "150000".' }),
  bedrooms: nullable({
    type: 'array',
    items: enumOf(BEDROOM_VALUES),
    description: 'Accepted bedroom counts ("0" is a studio). Convert room counts first: Turkish "2+1" is 2 bedrooms, Bulgarian "двустаен" is 1.',
  }),
  roomRequest: nullable(
    object(
      {
        text: { type: 'string', description: 'The size exactly as the user wrote it, in digits, e.g. "1+1 veya 2+1".' },
        convention: enumOf(ROOM_CONVENTIONS, 'tr_plus: Turkish bedrooms+living room; bg_rooms: Bulgarian room count; bedrooms: plain bedrooms.'),
      },
      'The user’s own words for the size, kept to show next to the converted bedroom counts.',
    ),
  ),
  parking: nullable(enumOf(PARKING_WISHES, 'required: must have parking; preferred: nice to have; any: does not matter.')),
  purpose: nullable(enumOf(PURPOSES, 'rental: buying to let; own_use: to live in.')),
  clear: {
    type: 'array',
    items: enumOf(CLEARABLE_FIELDS),
    description: 'Fields the user asked to remove from the search. Usually empty.',
  },
};

const ref = object(
  {
    kind: enumOf(['position', 'selected'], 'position: a numbered result; selected: the listing the user selected or last acted on ("this one").'),
    position: nullable({ type: 'integer', description: 'The result’s number in the list the user saw, 1 for the first. Null when kind is selected.' }),
  },
  'Which listing. Never guess: when the user’s words do not identify one result, ask with the clarify tool instead.',
);

interface ToolDefinition {
  readonly name: AssistantAction['type'];
  readonly description: string;
  readonly strict: true;
  readonly input_schema: JsonSchema & { readonly type: 'object' };
}

const tool = (name: AssistantAction['type'], description: string, properties: Record<string, JsonSchema>): ToolDefinition => ({
  name,
  description,
  strict: true,
  input_schema: object(properties) as ToolDefinition['input_schema'],
});

export const TOOLS: readonly ToolDefinition[] = [
  tool(
    'update_criteria',
    'Run a property search or change the current one. mode "new" starts from empty criteria; mode "refine" changes only the fields given and keeps everything else. Set a field only when the user stated it; leave the rest null.',
    { mode: enumOf(['new', 'refine']), ...patchProperties },
  ),
  tool('sort', 'Change the order of the results. metro_distance puts listings nearest a metro station first.', {
    order: enumOf(SORT_ORDERS),
  }),
  tool('select', 'Select one result so later requests ("this one") refer to it.', { ref }),
  tool('save', 'Save a result to the user’s saved listings.', { ref }),
  tool('compare', 'Compare two to four results side by side, in the order the user named them.', {
    refs: { type: 'array', items: ref, description: 'Two to four different results.' },
  }),
  tool('analyze', 'Open a full investment analysis of one result.', { ref }),
  tool('explain_rent', 'Show what a result’s rent estimate is based on: its comparable listings, method and assumptions.', { ref }),
  tool(
    'clarify',
    'Ask the user one short question instead of acting. Use only when the request has two readings that would give materially different results, refers to a result that cannot be identified, or cannot be understood. Must be the only tool call. The app writes the question from the topic.',
    {
      topic: enumOf(CLARIFY_TOPICS),
      choices: {
        type: 'array',
        description: 'Up to three ready answers, each a search change the user can tap. Empty when there are none.',
        items: object({ mode: enumOf(['new', 'refine']), ...patchProperties }),
      },
    },
  ),
];

// Runtime checks of the tool inputs. Strict tool use already guarantees these
// shapes; they are checked again so nothing malformed reaches the plan.
const nullableEnum = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values).nullable();
const placeInput = z.strictObject({ city: z.string().nullable(), country: z.string().nullable() });
const patchInput = {
  place: placeInput.nullable(),
  propertyType: nullableEnum(SEARCH_PROPERTY_TYPES),
  currency: z.string().nullable(),
  minPrice: z.string().nullable(),
  maxPrice: z.string().nullable(),
  bedrooms: z.array(z.enum(BEDROOM_VALUES)).nullable(),
  roomRequest: z.strictObject({ text: z.string(), convention: z.enum(ROOM_CONVENTIONS) }).nullable(),
  parking: nullableEnum(PARKING_WISHES),
  purpose: nullableEnum(PURPOSES),
  clear: z.array(z.enum(CLEARABLE_FIELDS)),
};
const patchInputSchema = z.strictObject({ mode: z.enum(['new', 'refine']), ...patchInput });
const refInputSchema = z.strictObject({ kind: z.enum(['position', 'selected']), position: z.number().int().nullable() });
const refOnly = z.strictObject({ ref: refInputSchema });

type PatchInput = z.infer<typeof patchInputSchema>;
type RefInput = z.infer<typeof refInputSchema>;

/** A spoken or written amount may still carry separators ("150.000"); only plain digits are kept. */
function amount(value: string | null): string | null {
  if (value === null) return null;
  const digits = value.replace(/[\s.,'’_]/g, '');
  return digits === '' ? null : digits;
}

function toPatch(input: PatchInput): CriteriaPatch {
  const patch: Record<string, unknown> = {};
  for (const field of CLEARABLE_FIELDS) if (input.clear.includes(field)) patch[field] = null;
  const set = (key: keyof CriteriaPatch, value: unknown) => {
    if (value !== null && value !== undefined) patch[key] = value;
  };
  const city = input.place?.city?.trim() || undefined;
  const country = input.place?.country?.trim().toUpperCase() || undefined;
  // Checked against the shared place schema with the rest of the plan (a two-letter code, a short name).
  set('place', city || country ? { ...(city ? { city } : {}), ...(country ? { country } : {}) } : null);
  set('propertyType', input.propertyType);
  set('currency', input.currency?.trim().toUpperCase() || null);
  set('minPrice', amount(input.minPrice));
  set('maxPrice', amount(input.maxPrice));
  set('bedrooms', input.bedrooms ? [...new Set(input.bedrooms)] : null);
  set('roomRequest', input.roomRequest ? { text: input.roomRequest.text.trim(), convention: input.roomRequest.convention } : null);
  set('parking', input.parking);
  set('purpose', input.purpose);
  return patch as CriteriaPatch;
}

/** A position reference without a position cannot be resolved. */
function toRef(input: RefInput): ResultRef | null {
  if (input.kind === 'selected') return { kind: 'selected' };
  return input.position === null ? null : { kind: 'position', position: input.position };
}

export interface ToolCall {
  readonly name: string;
  readonly input: unknown;
}

type Converted = { readonly ok: true; readonly action: AssistantAction } | { readonly ok: false; readonly reason: 'unknown_tool' | 'invalid_input' | 'unresolved_ref' };

/** Converts one tool call into an application action. */
export function toAction(call: ToolCall): Converted {
  const fail = (reason: 'unknown_tool' | 'invalid_input' | 'unresolved_ref'): Converted => ({ ok: false, reason });
  switch (call.name) {
    case 'update_criteria': {
      const p = patchInputSchema.safeParse(call.input);
      return p.success ? { ok: true, action: { type: 'update_criteria', mode: p.data.mode, patch: toPatch(p.data) } } : fail('invalid_input');
    }
    case 'sort': {
      const p = z.strictObject({ order: z.enum(SORT_ORDERS) }).safeParse(call.input);
      return p.success ? { ok: true, action: { type: 'sort', order: p.data.order } } : fail('invalid_input');
    }
    case 'select':
    case 'save':
    case 'analyze':
    case 'explain_rent': {
      const p = refOnly.safeParse(call.input);
      if (!p.success) return fail('invalid_input');
      const r = toRef(p.data.ref);
      return r ? { ok: true, action: { type: call.name, ref: r } } : fail('unresolved_ref');
    }
    case 'compare': {
      const p = z.strictObject({ refs: z.array(refInputSchema) }).safeParse(call.input);
      if (!p.success) return fail('invalid_input');
      const refs = p.data.refs.map(toRef);
      if (refs.some((r) => r === null)) return fail('unresolved_ref');
      return { ok: true, action: { type: 'compare', refs: refs.filter((r): r is ResultRef => r !== null) } };
    }
    case 'clarify': {
      const p = z.strictObject({ topic: z.enum(CLARIFY_TOPICS), choices: z.array(patchInputSchema) }).safeParse(call.input);
      if (!p.success) return fail('invalid_input');
      return {
        ok: true,
        action: { type: 'clarify', topic: p.data.topic, choices: p.data.choices.map((c) => ({ mode: c.mode, patch: toPatch(c) })) },
      };
    }
    default:
      return fail('unknown_tool');
  }
}

export type PlanResult =
  | { readonly ok: true; readonly plan: AssistantPlan; readonly issues: readonly PlanIssue[] }
  | { readonly ok: false; readonly error: 'no_action' | 'invalid_plan'; readonly detail?: string };

const whichResult: AssistantPlan = { actions: [{ type: 'clarify', topic: 'which_result', choices: [] }] };

/**
 * Turns the model's tool calls into a checked plan. A reference the model
 * could not resolve becomes a question about which result is meant; any
 * other malformed call rejects the plan, and the app then reads the request
 * on the device instead.
 */
export function planFromToolCalls(calls: readonly ToolCall[], ctx: PlanContext): PlanResult {
  if (!calls.length) return { ok: false, error: 'no_action' };
  const converted = calls.map(toAction);
  if (converted.some((c) => !c.ok && c.reason === 'unresolved_ref')) return { ok: true, plan: whichResult, issues: [] };
  const bad = converted.find((c) => !c.ok);
  if (bad && !bad.ok) return { ok: false, error: 'invalid_plan', detail: bad.reason };
  const actions = converted.flatMap((c) => (c.ok ? [c.action] : []));
  const accepted = acceptPlan({ actions }, ctx);
  return accepted.ok ? accepted : { ok: false, error: 'invalid_plan', detail: accepted.error };
}
