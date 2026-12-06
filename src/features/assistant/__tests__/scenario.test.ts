/**
 * The acceptance conversation from the brief, run through the same
 * interpreter, executor, ranking and rent evidence the Discover screen uses,
 * on the labelled demo listings. Positions count in the list as shown (the
 * first page of results), exactly as on screen.
 */
import { TEST_PLACE as SOFIA } from '@/features/listings/places';
import { executePlan, type ExecutionResult } from '@/features/assistant/execute';
import { askForCity, interpretLocally } from '@/features/assistant/interpret';
import type { AssistantPlan } from '@/features/assistant/plan';
import { buildAssistantRequest } from '@/features/assistant/request';
import { voiceStatusForError } from '@/features/assistant/useVoiceInput';
import { SOFIA_DEMO_LISTINGS } from '@/features/listings/demo/sofia';
import { SOFIA_DEMO_RENTALS } from '@/features/listings/demo/sofiaRentals';
import { parkingStatus } from '@/features/listings/filter';
import { nearestMetro } from '@/features/listings/metro/distance';
import { estimateRent, listingYields } from '@/features/listings/rentEvidence';
import { defaultFilters } from '@/features/listings/store';
import type { Listing, ListingFilters } from '@/features/listings/types';

const PAGE_SIZE = 10;
const byId = (id: string | undefined) => SOFIA_DEMO_LISTINGS.find((l) => l.id === id);

/** A conversation that keeps criteria, the list shown and the selection between requests, as the screen does. */
function conversation() {
  let criteria: ListingFilters = defaultFilters(SOFIA);
  let hasSearch = false;
  let shown: readonly Listing[] = [];
  let selectedId: string | undefined;
  return {
    get shown() {
      return shown;
    },
    get criteria() {
      return criteria;
    },
    get selectedId() {
      return selectedId;
    },
    say(text: string): { plan: AssistantPlan; result: ExecutionResult } {
      const plan = interpretLocally(text, { criteria, resultCount: shown.length, hasSelection: !!selectedId, hasSearch });
      const result = executePlan({
        plan,
        criteria,
        hasSearch,
        visibleIds: shown.map((l) => l.id),
        selectedId,
        listings: SOFIA_DEMO_LISTINGS,
        rates: [],
      });
      criteria = result.criteria;
      hasSearch ||= result.searched;
      shown = result.results.slice(0, PAGE_SIZE);
      selectedId = result.selectedId;
      return { plan, result };
    },
  };
}

const RANK = { confirmed: 0, unknown: 1, none: 2 } as const;

describe('the Turkish acceptance scenario', () => {
  const chat = conversation();

  it('reads the first request as a new Sofia search with preferred parking', () => {
    const { plan, result } = chat.say(
      'Sofya’da yüz ila yüz elli bin euro arasında, kiraya vermek için bir artı bir veya iki artı bir daire bul. Otopark olursa iyi olur.',
    );
    expect(plan.actions).toEqual([
      {
        type: 'update_criteria',
        mode: 'new',
        patch: {
          place: SOFIA,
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
    ]);
    expect(result.results.length).toBe(12);
    for (const l of result.results) {
      expect(l.source.kind).toBe('demo');
      expect(l.propertyType).toBe('apartment');
      expect([1, 2]).toContain(l.bedrooms);
      expect(Number(l.price)).toBeGreaterThanOrEqual(100000);
      expect(Number(l.price)).toBeLessThanOrEqual(150000);
    }
    // Preferred parking ranks confirmed first, then not stated, then none, and keeps them all.
    const ranks = result.results.map((l) => RANK[parkingStatus(l)]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(ranks.filter((r) => r === 0).length).toBe(7);
    expect(ranks).toContain(1);
    expect(ranks).toContain(2);
  });

  it('raises only the upper budget', () => {
    const before = chat.criteria;
    const { plan, result } = chat.say('Üst sınırı yüz altmış beş bine çıkar');
    expect(plan.actions).toEqual([{ type: 'update_criteria', mode: 'refine', patch: { maxPrice: '165000' } }]);
    expect(result.criteria).toEqual({ ...before, maxPrice: '165000' });
    expect(result.results.length).toBe(14);
  });

  it('puts listings nearest a metro station first, with unknown distances last', () => {
    const { plan, result } = chat.say('Metroya yakın olanları öne al');
    expect(plan.actions).toEqual([{ type: 'sort', order: 'metro_distance' }]);
    expect(result.criteria.sort).toBe('metro_distance');
    const [first, second] = chat.shown;
    expect(first?.neighborhood).toBe('Mladost 1');
    expect(second?.neighborhood).toBe('Hladilnika');
    expect(Math.round((nearestMetro(first!)?.meters ?? 0) / 10) * 10).toBe(360);
    // Every listing with a known distance comes before any listing without one.
    const known = result.results.map((l) => nearestMetro(l) !== undefined);
    expect(known).toEqual([...known].sort((a, b) => Number(b) - Number(a)));
  });

  it('saves the second result and compares it with the first, in that order', () => {
    const [first, second] = chat.shown;
    const { plan, result } = chat.say('İkinciyi kaydet ve birinciyle karşılaştır');
    expect(plan.actions).toEqual([
      { type: 'save', ref: { kind: 'position', position: 2 } },
      { type: 'compare', refs: [{ kind: 'position', position: 2 }, { kind: 'position', position: 1 }] },
    ]);
    expect(result.toSave.map((l) => l.id)).toEqual([second!.id]);
    expect(result.cards).toEqual([
      {
        kind: 'compare',
        items: [
          { listingId: second!.id, position: 2 },
          { listingId: first!.id, position: 1 },
        ],
      },
    ]);
    expect(result.selectedId).toBe(second!.id);
  });

  it('explains the selected listing’s rent estimate from its comparables', () => {
    const selected = byId(chat.selectedId)!;
    const { plan, result } = chat.say('Bunun kira tahmini neye dayanıyor?');
    expect(plan.actions).toEqual([{ type: 'explain_rent', ref: { kind: 'selected' } }]);
    expect(result.cards).toEqual([{ kind: 'rent', listingId: selected.id, position: 2 }]);
    const evidence = estimateRent(selected, SOFIA_DEMO_RENTALS);
    expect(evidence.kind).toBe('estimate');
    if (evidence.kind !== 'estimate') return;
    expect(evidence.comparables).toHaveLength(4);
    expect(evidence.monthlyRent.toFixed(0)).toBe('716');
    expect([evidence.low.toFixed(0), evidence.high.toFixed(0)]).toEqual(['697', '721']);
    expect(evidence.basis.sourceKind).toBe('demo');
    for (const c of evidence.comparables) expect(c.rental.neighborhood).toBe(selected.neighborhood);
  });

  it('applies required parking as a filter', () => {
    const before = chat.say('Otopark şart').result;
    expect(before.criteria.parking).toBe('required');
    expect(before.results.length).toBeGreaterThan(0);
    for (const l of before.results) expect(parkingStatus(l)).toBe('confirmed');
  });

  it('asks which result is meant when a position is not on the list', () => {
    const { plan, result } = chat.say('Kırkıncıyı kaydet');
    expect(plan.actions).toEqual([{ type: 'clarify', topic: 'which_result', choices: [] }]);
    expect(result.toSave).toEqual([]);
  });

  it('reads a dotted position', () => {
    const second = chat.shown[1]!;
    const { plan, result } = chat.say('2. ilanı kaydet');
    expect(plan.actions).toEqual([{ type: 'save', ref: { kind: 'position', position: 2 } }]);
    expect(result.toSave.map((l) => l.id)).toEqual([second.id]);
  });
});

describe('other requests', () => {
  it('asks which listing "this one" is when none is selected', () => {
    const chat = conversation();
    chat.say('Sofya’da 150 bin euroya kadar daire');
    const { plan } = chat.say('Bunu kaydet');
    expect(plan.actions).toEqual([{ type: 'clarify', topic: 'which_result', choices: [] }]);
  });

  it('asks how to read "2 odalı", offering both readings', () => {
    const { plan } = conversation().say('Sofya’da 2 odalı daire');
    expect(plan.actions[0]?.type).toBe('clarify');
    const clarify = plan.actions[0];
    if (clarify?.type !== 'clarify') return;
    expect(clarify.topic).toBe('room_count');
    expect(clarify.choices.map((c) => c.patch.bedrooms)).toEqual([['1'], ['2']]);
  });

  it('searches any city, in that city’s currency, without listings from elsewhere', () => {
    const chat = conversation();
    const { plan } = chat.say('İstanbul’da daire bul');
    expect(plan.actions[0]).toMatchObject({ type: 'update_criteria', mode: 'new', patch: { place: { city: 'Istanbul', country: 'TR' }, propertyType: 'apartment' } });
    expect(chat.criteria.place).toEqual({ city: 'Istanbul', country: 'TR' });
    expect(chat.criteria.currency).toBe('TRY');
  });

  it('keeps a town it does not know, as the user wrote it', () => {
    const { plan } = conversation().say('Kazanlak’ta 2+1 daire bul');
    expect(plan.actions[0]).toMatchObject({ type: 'update_criteria', patch: { place: { city: 'Kazanlak' } } });
  });

  it('reads "first" in a sort request as the order, not as the first result', () => {
    const chat = conversation();
    chat.say('Sofya’da 150 bin euroya kadar daire');
    expect(chat.say('Put the ones near the metro first').plan.actions).toEqual([{ type: 'sort', order: 'metro_distance' }]);
    expect(chat.selectedId).toBeUndefined();
    expect(chat.say('Cheapest first').plan.actions).toEqual([{ type: 'sort', order: 'price_asc' }]);
    // Without a sort, "the first one" still opens the first result.
    expect(chat.say('The first one').plan.actions).toEqual([{ type: 'select', ref: { kind: 'position', position: 1 } }]);
  });

  it('reads the English follow-ups', () => {
    const chat = conversation();
    chat.say('Find a 1 or 2 bedroom apartment in Sofia between 100k and 150k euros to rent out, parking would be nice');
    expect(chat.say('Raise the maximum to 165k').plan.actions).toEqual([{ type: 'update_criteria', mode: 'refine', patch: { maxPrice: '165000' } }]);
    expect(chat.say('Save the second and compare it with the first').plan.actions).toEqual([
      { type: 'save', ref: { kind: 'position', position: 2 } },
      { type: 'compare', refs: [{ kind: 'position', position: 2 }, { kind: 'position', position: 1 }] },
    ]);
    expect(chat.say("What is this one's rent estimate based on?").plan.actions).toEqual([{ type: 'explain_rent', ref: { kind: 'selected' } }]);
    expect(chat.say('Parking is a must').plan.actions).toEqual([{ type: 'update_criteria', mode: 'refine', patch: { parking: 'required' } }]);
  });

  it('lowers the budget from "Bütçeyi 140 bine indir" without asking, keeping the rest of the search', () => {
    const chat = conversation();
    chat.say('Sofya’da 150 bin avroya kadar, kiraya verebileceğim 1+1 veya 2+1 bir daire bul. Otopark olursa iyi olur.');
    chat.say('Sadece otoparklıları göster');
    const before = chat.criteria;
    const { plan, result } = chat.say('Bütçeyi 140 bine indir.');
    expect(plan.actions).toEqual([{ type: 'update_criteria', mode: 'refine', patch: { maxPrice: '140000' } }]);
    expect(result.criteria).toEqual({ ...before, maxPrice: '140000' });
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results.every((l) => Number(l.price) <= 140_000 && parkingStatus(l) === 'confirmed')).toBe(true);
  });

  it('still asks whether a lone amount is the highest or the lowest price when nothing says which', () => {
    const chat = conversation();
    chat.say('Sofya’da 150 bin euroya kadar daire');
    const { plan } = chat.say('140 bin olsun');
    expect(plan.actions[0]).toMatchObject({ type: 'clarify', topic: 'budget_bound' });
  });

  it('asks only for the city when a first search names none, and the answer runs the whole search', () => {
    const { plan } = conversation().say('150 bin avroya kadar 1+1 daire bul, otopark olursa iyi olur');
    expect(plan.actions).toEqual([
      {
        type: 'clarify',
        topic: 'city',
        choices: [
          {
            mode: 'new',
            patch: {
              propertyType: 'apartment',
              maxPrice: '150000',
              bedrooms: ['1'],
              roomRequest: { text: '1+1', convention: 'tr_plus' },
              parking: 'preferred',
              place: SOFIA,
            },
          },
        ],
      },
    ]);
  });

  it('does not ask for the city again once a search is running', () => {
    const chat = conversation();
    chat.say('Sofya’da 150 bin euroya kadar daire');
    expect(chat.say('2+1 daire bul').plan.actions[0]).toMatchObject({ type: 'update_criteria', mode: 'new' });
  });

  it('asks for the city for an AI assistant plan that names none on a first search', () => {
    const plan: AssistantPlan = { actions: [{ type: 'update_criteria', mode: 'new', patch: { maxPrice: '150000' } }, { type: 'sort', order: 'price_asc' }] };
    expect(askForCity(plan, false, SOFIA)).toEqual({
      actions: [{ type: 'clarify', topic: 'city', choices: [{ mode: 'new', patch: { maxPrice: '150000', place: SOFIA } }] }],
    });
    expect(askForCity(plan, true, SOFIA)).toBe(plan);
    const named: AssistantPlan = { actions: [{ type: 'update_criteria', mode: 'new', patch: { place: SOFIA, maxPrice: '150000' } }] };
    expect(askForCity(named, false, SOFIA)).toBe(named);
  });

  it('reads the same search in English', () => {
    const { plan } = conversation().say('Find a 1 or 2 bedroom apartment in Sofia between 100k and 150k euros to rent out, parking would be nice');
    expect(plan.actions[0]).toMatchObject({
      type: 'update_criteria',
      mode: 'new',
      patch: { place: SOFIA, propertyType: 'apartment', minPrice: '100000', maxPrice: '150000', bedrooms: ['1', '2'], parking: 'preferred', purpose: 'rental' },
    });
  });
});

describe('missing rent evidence', () => {
  const poligona = SOFIA_DEMO_LISTINGS.find((l) => l.neighborhood === 'Poligona')!;

  it('gives no estimate with fewer than three comparables, and says what is missing', () => {
    const evidence = estimateRent(poligona, SOFIA_DEMO_RENTALS);
    expect(evidence.kind).toBe('insufficient');
    if (evidence.kind !== 'insufficient') return;
    expect(evidence.comparables.length).toBeLessThan(3);
    expect(evidence.missing.length).toBeGreaterThan(0);
  });

  it('computes yields from the user’s own rent and costs, with vacancy shown', () => {
    const gross = listingYields(poligona, { monthlyRent: '700', vacancyRate: '0.05' });
    expect(gross?.grossYield.ok && gross.grossYield.value.mul(100).toFixed(2)).toBe('6.94');
    // No net yield until the user gives running costs.
    expect(gross?.netYield).toBeNull();
    const net = listingYields(poligona, { monthlyRent: '700', vacancyRate: '0.05', annualCosts: '1200' });
    expect(net?.netYield?.ok && net.netYield.value.mul(100).toFixed(2)).toBe('5.60');
    expect(net?.vacancyLoss.toFixed(0)).toBe('420');
  });
});

describe('the request sent to the AI assistant', () => {
  it('carries positions and facts, never ids or links', () => {
    const chat = conversation();
    chat.say('Sofya’da yüz ila yüz elli bin euro arasında daire');
    const request = buildAssistantRequest({
      utterance: 'ikinciyi kaydet',
      locale: 'tr',
      criteria: chat.criteria,
      shown: chat.shown,
      selectedId: chat.shown[2]?.id,
      turns: [],
    });
    expect(request.results.map((r) => r.position)).toEqual(chat.shown.map((_, i) => i + 1));
    expect(request.selectedPosition).toBe(3);
    const json = JSON.stringify(request);
    expect(json).not.toMatch(/demo:sofia|https?:\/\//);
  });
});

describe('microphone errors', () => {
  it.each([
    ['not-allowed', 'denied'],
    ['service-not-allowed', 'unavailable'],
    ['language-not-supported', 'unavailable'],
    ['no-speech', 'no_speech'],
    ['speech-timeout', 'no_speech'],
    ['network', 'failed'],
    ['aborted', null],
  ])('%s → %s', (code, status) => {
    expect(voiceStatusForError(code)).toBe(status);
  });
});

describe('the live search sentences', () => {
  const chat = conversation();
  const PLOVDIV = { city: 'Plovdiv', country: 'BG' };

  it('reads the one-sentence search: Sofia, up to €150,000, one or two bedrooms, parking preferred', () => {
    const { plan } = chat.say('Sofya’da 150.000 €’ya kadar, tercihen otoparklı 1+1 veya 2+1 daire bul.');
    expect(plan.actions).toEqual([
      {
        type: 'update_criteria',
        mode: 'new',
        patch: {
          place: SOFIA,
          propertyType: 'apartment',
          currency: 'EUR',
          maxPrice: '150000',
          bedrooms: ['1', '2'],
          roomRequest: { text: '1+1 veya 2+1', convention: 'tr_plus' },
          parking: 'preferred',
        },
      },
    ]);
  });

  it('makes parking required and keeps the rest', () => {
    const before = chat.criteria;
    chat.say('Otopark şart.');
    expect(chat.criteria).toEqual({ ...before, parking: 'required' });
  });

  it('runs the same search in Plovdiv: only the city changes, required parking included', () => {
    const before = chat.criteria;
    const { plan } = chat.say('Aynısını Plovdiv’de ara.');
    expect(plan.actions[0]).toMatchObject({ type: 'update_criteria' });
    expect(chat.criteria).toEqual({ ...before, place: PLOVDIV });
  });
});

describe('the same search elsewhere', () => {
  it('keeps every criterion in English too', () => {
    const chat = conversation();
    chat.say('Find a 2+1 flat in Sofia under 150k euro, parking required');
    const before = chat.criteria;
    chat.say('The same in Plovdiv');
    expect(chat.criteria).toEqual({ ...before, place: { city: 'Plovdiv', country: 'BG' } });
  });

  it('still starts a new search when a new search names a city without "the same"', () => {
    const chat = conversation();
    chat.say('Sofya’da 150 bin euroya kadar 2+1 daire bul');
    chat.say('Plovdiv’de daire bul');
    expect(chat.criteria.maxPrice).toBeUndefined();
    expect(chat.criteria.place).toEqual({ city: 'Plovdiv', country: 'BG' });
  });
});
