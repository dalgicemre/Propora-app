// Run with: deno test --config supabase/functions/deno.json supabase/functions/search-assistant
//
// The model is replaced by a stub that returns fixed tool calls, so these
// tests check what the function does with the model's output: the request
// it sends, the plan it builds, and what it refuses.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import type Anthropic from '@anthropic-ai/sdk';

import type { AssistantRequest } from '../_shared/searchPlan.ts';
import { handleAssistantRequest } from './handler.ts';
import { MODEL, userMessage, type MessagesClient } from './model.ts';
import { planFromToolCalls, TOOLS } from './tools.ts';

const criteria: AssistantRequest['criteria'] = {
  place: { city: 'Sofia', country: 'BG' },
  currency: 'EUR',
  bedrooms: [],
  parking: 'any',
  sort: 'price_asc',
};

const results = [1, 2, 3].map((position) => ({
  position,
  neighborhood: ['Mladost 1', 'Hladilnika', 'Lozenets'][position - 1],
  price: String(110000 + position * 10000),
  currency: 'EUR',
  bedrooms: position === 3 ? 2 : 1,
  parking: (['garage', 'not_stated', 'none'] as const)[position - 1]!,
  ...(position === 3 ? {} : { metroDistanceM: position * 400 }),
}));

function request(utterance: string, extra: Partial<AssistantRequest> = {}): AssistantRequest {
  return { utterance, locale: 'tr', criteria, results, selectedPosition: null, history: [], ...extra };
}

const nullPatch = {
  place: null,
  propertyType: null,
  currency: null,
  minPrice: null,
  maxPrice: null,
  bedrooms: null,
  roomRequest: null,
  parking: null,
  purpose: null,
  clear: [],
};

const position = (n: number) => ({ kind: 'position', position: n });

function stub(
  content: { name: string; input: unknown }[],
  stop_reason: Anthropic.Beta.Messages.BetaStopReason = 'tool_use',
): MessagesClient & { sent: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming[] } {
  const sent: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming[] = [];
  return {
    sent,
    beta: {
      messages: {
        create(params) {
          sent.push(params);
          return Promise.resolve({
            id: 'msg_test',
            type: 'message',
            role: 'assistant',
            model: MODEL,
            stop_reason,
            content: content.map((c, i) => ({ type: 'tool_use', id: `toolu_${i}`, name: c.name, input: c.input })),
          } as unknown as Anthropic.Beta.Messages.BetaMessage);
        },
      },
    },
  };
}

Deno.test('every tool schema is valid for strict tool use', () => {
  const unsupported = ['minimum', 'maximum', 'minLength', 'maxLength', 'pattern', 'maxItems', 'format'];
  const visit = (schema: unknown, path: string) => {
    if (Array.isArray(schema)) return schema.forEach((s, i) => visit(s, `${path}[${i}]`));
    if (!schema || typeof schema !== 'object') return;
    const s = schema as Record<string, unknown>;
    for (const key of unsupported) assert(!(key in s), `${path} uses ${key}`);
    if (s.type === 'object') {
      assertEquals(s.additionalProperties, false, `${path} allows other properties`);
      assertEquals(
        [...(s.required as string[])].sort(),
        Object.keys(s.properties as object).sort(),
        `${path} must require every property`,
      );
    }
    for (const [k, v] of Object.entries(s)) visit(v, `${path}.${k}`);
  };
  for (const t of TOOLS) {
    assert(t.strict);
    visit(t.input_schema, t.name);
  }
  assertEquals(TOOLS.map((t) => t.name).sort(), [
    'analyze',
    'clarify',
    'compare',
    'explain_rent',
    'save',
    'select',
    'sort',
    'update_criteria',
  ]);
});

Deno.test('the acceptance request becomes a new Sofia search with preferred parking', async () => {
  const client = stub([
    {
      name: 'update_criteria',
      input: {
        ...nullPatch,
        mode: 'new',
        place: { city: 'Sofia', country: 'bg' },
        propertyType: 'apartment',
        currency: 'EUR',
        minPrice: '100000',
        maxPrice: '150.000',
        bedrooms: ['1', '2', '2'],
        roomRequest: { text: '1+1 veya 2+1', convention: 'tr_plus' },
        parking: 'preferred',
        purpose: 'rental',
      },
    },
  ]);
  const res = await handleAssistantRequest(
    request('Sofya’da yüz ila yüz elli bin euro arasında, kiraya vermek için bir artı bir veya iki artı bir daire bul. Otopark olursa iyi olur.', {
      results: [],
    }),
    client,
  );
  assertEquals(res.status, 200);
  assertEquals(res.body.plan, {
    actions: [
      {
        type: 'update_criteria',
        mode: 'new',
        patch: {
          place: { city: 'Sofia', country: 'BG' },
          propertyType: 'apartment',
          currency: 'EUR',
          minPrice: '100000',
          maxPrice: '150000',
          bedrooms: ['1', '2'],
          roomRequest: { text: '1+1 veya 2+1', convention: 'tr_plus' },
          parking: 'preferred',
          purpose: 'rental',
        },
      },
    ],
  });
});

Deno.test('any city or country can be searched; a place is never refused', () => {
  const ctx = { resultCount: 0, hasSelection: false };
  const lisbon = planFromToolCalls([{ name: 'update_criteria', input: { ...nullPatch, mode: 'new', place: { city: 'Lisbon', country: 'PT' } } }], ctx);
  assert(lisbon.ok);
  assertEquals(lisbon.plan.actions, [{ type: 'update_criteria', mode: 'new', patch: { place: { city: 'Lisbon', country: 'PT' } } }]);
  // A whole country, and a town the model only knows as written.
  const portugal = planFromToolCalls([{ name: 'update_criteria', input: { ...nullPatch, mode: 'new', place: { city: null, country: 'pt' } } }], ctx);
  assert(portugal.ok);
  assertEquals(portugal.plan.actions, [{ type: 'update_criteria', mode: 'new', patch: { place: { country: 'PT' } } }]);
  const town = planFromToolCalls([{ name: 'update_criteria', input: { ...nullPatch, mode: 'new', place: { city: ' Kazanlak ', country: null } } }], ctx);
  assert(town.ok);
  assertEquals(town.plan.actions, [{ type: 'update_criteria', mode: 'new', patch: { place: { city: 'Kazanlak' } } }]);
  // An empty place sets nothing.
  const empty = planFromToolCalls([{ name: 'update_criteria', input: { ...nullPatch, mode: 'refine', place: { city: ' ', country: null }, maxPrice: '1' } }], ctx);
  assert(empty.ok);
  assertEquals(empty.plan.actions, [{ type: 'update_criteria', mode: 'refine', patch: { maxPrice: '1' } }]);
  // The tools say nothing about one city being the only one.
  assert(!JSON.stringify(TOOLS).includes('Sofia'));
});

Deno.test('the request sent to the model', async () => {
  const client = stub([{ name: 'sort', input: { order: 'metro_distance' } }]);
  await handleAssistantRequest(request('Metroya yakın olanları öne al', { selectedPosition: 2 }), client);
  const params = client.sent[0]!;
  assertEquals(params.model, 'claude-opus-5-5');
  assertEquals(params.tool_choice, { type: 'auto' });
  assertEquals(params.fallbacks, 'default');
  assertEquals(params.betas, ['server-side-fallback-2026-07-01']);
  assertEquals(params.output_config, { effort: 'low' });
  assert(!('thinking' in params), 'thinking is left to the model default');
  const text = String(params.messages[0]!.content);
  assert(text.includes('#2 · Hladilnika · 130000 EUR · 1 bedroom(s) · parking not stated · about 800 m to metro'));
  assert(text.includes('#3 · Lozenets · 140000 EUR · 2 bedroom(s) · no parking · metro distance unknown'));
  assert(text.includes('<selected>#2</selected>'));
  assert(!/https?:\/\/|demo-sofia/.test(text), 'no ids or links are sent');
});

Deno.test('the budget follow-up changes only the upper bound', () => {
  const r = planFromToolCalls([{ name: 'update_criteria', input: { ...nullPatch, mode: 'refine', maxPrice: '165000' } }], {
    resultCount: 3,
    hasSelection: false,
  });
  assert(r.ok);
  assertEquals(r.plan.actions, [{ type: 'update_criteria', mode: 'refine', patch: { maxPrice: '165000' } }]);
});

Deno.test('"save the second and compare it with the first" keeps the user\'s order', () => {
  const r = planFromToolCalls(
    [
      { name: 'save', input: { ref: position(2) } },
      { name: 'compare', input: { refs: [position(2), position(1)] } },
    ],
    { resultCount: 3, hasSelection: false },
  );
  assert(r.ok);
  assertEquals(r.plan.actions, [
    { type: 'save', ref: { kind: 'position', position: 2 } },
    { type: 'compare', refs: [{ kind: 'position', position: 2 }, { kind: 'position', position: 1 }] },
  ]);
});

Deno.test('"this one" needs a selection, and a position must be on the list', () => {
  const noSelection = planFromToolCalls([{ name: 'explain_rent', input: { ref: { kind: 'selected', position: null } } }], {
    resultCount: 3,
    hasSelection: false,
  });
  assert(noSelection.ok);
  assertEquals(noSelection.plan.actions, [{ type: 'clarify', topic: 'which_result', choices: [] }]);

  const beyond = planFromToolCalls([{ name: 'save', input: { ref: position(7) } }], { resultCount: 3, hasSelection: true });
  assert(beyond.ok);
  assertEquals(beyond.plan.actions, [{ type: 'clarify', topic: 'which_result', choices: [] }]);

  const missing = planFromToolCalls([{ name: 'save', input: { ref: { kind: 'position', position: null } } }], {
    resultCount: 3,
    hasSelection: true,
  });
  assert(missing.ok);
  assertEquals(missing.plan.actions, [{ type: 'clarify', topic: 'which_result', choices: [] }]);
});

Deno.test('a room-count question carries both readings as choices', () => {
  const r = planFromToolCalls(
    [
      {
        name: 'clarify',
        input: {
          topic: 'room_count',
          choices: [
            { ...nullPatch, mode: 'refine', bedrooms: ['1'], roomRequest: { text: '2 odalı', convention: 'bg_rooms' } },
            { ...nullPatch, mode: 'refine', bedrooms: ['2'], roomRequest: { text: '2 odalı', convention: 'bedrooms' } },
          ],
        },
      },
    ],
    { resultCount: 0, hasSelection: false },
  );
  assert(r.ok);
  assertEquals(r.plan.actions[0]?.type, 'clarify');
});

Deno.test('malformed or invented values are refused', () => {
  const ctx = { resultCount: 3, hasSelection: true };
  // A price that is not an amount.
  assertEquals(planFromToolCalls([{ name: 'update_criteria', input: { ...nullPatch, mode: 'refine', maxPrice: 'about 165k' } }], ctx), {
    ok: false,
    error: 'invalid_plan',
    detail: 'invalid_amount',
  });
  // An extra field, such as a listing id or a link, is not accepted.
  const withId = planFromToolCalls([{ name: 'save', input: { ref: position(1), listingId: 'demo-sofia-01' } }], ctx);
  assertEquals(withId.ok, false);
  const withUrl = planFromToolCalls([{ name: 'analyze', input: { ref: { ...position(1), url: 'https://example.com' } } }], ctx);
  assertEquals(withUrl.ok, false);
  // A country that is not a two-letter code.
  assertEquals(
    planFromToolCalls([{ name: 'update_criteria', input: { ...nullPatch, mode: 'new', place: { city: null, country: 'Portugal' } } }], ctx).ok,
    false,
  );
  // A tool the app does not have.
  assertEquals(planFromToolCalls([{ name: 'delete_listing', input: {} }], ctx), { ok: false, error: 'invalid_plan', detail: 'unknown_tool' });
  // A clarify call alongside another action.
  const mixed = planFromToolCalls(
    [
      { name: 'sort', input: { order: 'price_asc' } },
      { name: 'clarify', input: { topic: 'not_understood', choices: [] } },
    ],
    ctx,
  );
  assert(mixed.ok);
  assertEquals(mixed.plan.actions, [{ type: 'clarify', topic: 'not_understood', choices: [] }]);
  // An inverted budget becomes a question about the budget.
  const inverted = planFromToolCalls([{ name: 'update_criteria', input: { ...nullPatch, mode: 'refine', minPrice: '200000', maxPrice: '150000' } }], ctx);
  assert(inverted.ok);
  assertEquals(inverted.plan.actions, [{ type: 'clarify', topic: 'budget_bound', choices: [] }]);
});

Deno.test('fields the user removes are cleared', () => {
  const r = planFromToolCalls([{ name: 'update_criteria', input: { ...nullPatch, mode: 'refine', clear: ['maxPrice', 'minPrice'] } }], {
    resultCount: 3,
    hasSelection: false,
  });
  assert(r.ok);
  assertEquals(r.plan.actions, [{ type: 'update_criteria', mode: 'refine', patch: { minPrice: null, maxPrice: null } }]);
});

Deno.test('no tool call, a refusal and a cut-off answer are reported, not guessed', async () => {
  assertEquals((await handleAssistantRequest(request('merhaba'), stub([], 'end_turn'))).body, { error: 'no_action' });
  assertEquals((await handleAssistantRequest(request('merhaba'), stub([], 'refusal'))).body, { error: 'refused' });
  assertEquals((await handleAssistantRequest(request('merhaba'), stub([], 'max_tokens'))).body, { error: 'truncated' });
});

Deno.test('requests are validated before the model is called', async () => {
  const client = stub([{ name: 'sort', input: { order: 'price_asc' } }]);
  assertEquals((await handleAssistantRequest({ utterance: 'x' }, client)).status, 400);
  // Results out of order cannot be referred to by position.
  const shuffled = { ...request('ikinciyi kaydet'), results: [results[1], results[0]] };
  assertEquals((await handleAssistantRequest(shuffled, client)).status, 400);
  assertEquals(client.sent.length, 0);
  assertEquals((await handleAssistantRequest(request('x'), null)).body, { error: 'not_configured' });
});

Deno.test('the user message lists results in the order shown', () => {
  const text = userMessage(request('ikinciyi kaydet'));
  assert(text.indexOf('#1 · Mladost 1') < text.indexOf('#2 · Hladilnika'));
  assert(text.includes('<request>\nikinciyi kaydet\n</request>'));
});
