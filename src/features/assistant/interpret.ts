/**
 * Reads a typed or spoken request on the device and turns it into the same
 * typed plan the AI assistant returns. Rule-based, Turkish and English, no
 * network: it is what runs when the AI assistant is not connected, and the
 * fallback when it fails.
 *
 * It understands a new search ("Sofya'da … daire bul"), changes to the
 * current one ("Üst sınırı 165 bine çıkar"), sort requests ("Metroya yakın
 * olanları öne al"), and references to results by position ("İkinciyi kaydet
 * ve birinciyle karşılaştır") or to the selected one ("Bunun kira tahmini …").
 *
 * When a request could mean two things that give different results, it asks
 * (room counts, a lone price on a change). A first search that names no place
 * asks for the place alone (`askForCity`). Any city or country is a place to
 * search; whether a source covers it is said with the results. Otherwise it acts.
 */
import type { SearchPlace } from '@/features/listings/places';
import { parseListingQuery, type InferredFilters, type ParsedListingQuery } from '@/features/listings/query';
import type { ListingFilters, ListingSort } from '@/features/listings/types';

import { acceptPlan, MAX_RESULTS, type AssistantAction, type AssistantPlan, type CriteriaPatch, type ResultRef } from './plan';

export interface InterpretContext {
  readonly criteria: ListingFilters;
  /** Results the user saw, in order. */
  readonly resultCount: number;
  readonly hasSelection: boolean;
  /** A search has run in this conversation, so a change can refine it. */
  readonly hasSearch: boolean;
}

type Verb = 'save' | 'compare' | 'analyze' | 'explain_rent' | 'select';

/** Turkish ordinals by stem ("ikinci", "ikinciyi", "ikinciyle"), with ASCII spellings. */
const TR_ORDINALS: readonly (readonly [string, number])[] = [
  ['birinci', 1],
  ['ikinci', 2],
  ['üçüncü', 3],
  ['ucuncu', 3],
  ['dördüncü', 4],
  ['dorduncu', 4],
  ['beşinci', 5],
  ['besinci', 5],
  ['altıncı', 6],
  ['altinci', 6],
  ['yedinci', 7],
  ['sekizinci', 8],
  ['dokuzuncu', 9],
  ['onuncu', 10],
  ['yirminci', 20],
  ['otuzuncu', 30],
  ['kırkıncı', 40],
  ['kirkinci', 40],
  ['ellinci', 50],
  ['altmışıncı', 60],
  ['altmisinci', 60],
  ['yetmişinci', 70],
  ['yetmisinci', 70],
  ['sekseninci', 80],
  ['doksanıncı', 90],
  ['doksaninci', 90],
  ['yüzüncü', 100],
  ['yuzuncu', 100],
];
/** Tens before a unit ordinal: "on ikinci" is the 12th. */
const TR_TENS: Readonly<Record<string, number>> = {
  on: 10,
  yirmi: 20,
  otuz: 30,
  kırk: 40,
  kirk: 40,
  elli: 50,
  altmış: 60,
  altmis: 60,
  yetmiş: 70,
  yetmis: 70,
  seksen: 80,
  doksan: 90,
};
/** Any Turkish ordinal ending, so an ordinal the app cannot read is asked about, never guessed. */
const TR_ORDINAL_SUFFIX = /^\p{L}{2,}(ıncı|inci|uncu|üncü|nci|ncı|ncu|ncü)/u;
const EN_ORDINALS: Readonly<Record<string, number>> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
  eleventh: 11,
  twelfth: 12,
  thirteenth: 13,
  fourteenth: 14,
  fifteenth: 15,
  sixteenth: 16,
  seventeenth: 17,
  eighteenth: 18,
  nineteenth: 19,
  twentieth: 20,
};
/** Words that point at the selected result: "bunun", "this one", "it". */
const THIS_WORDS = new Set(['bu', 'bunun', 'bunu', 'buna', 'bununla', 'bundan', 'onun', 'onu', 'ona', 'onunla', 'this', 'it', 'its', 'that']);
/** Words after which a digit is a result number: "#2", "number 2", "2 numaralı". */
const NUMBER_MARKERS = new Set(['#', 'number', 'no', 'nr', 'numara', 'numaralı', 'numarali', 'result', 'listing', 'ilan', 'sonuç']);

const TR_VERBS: readonly (readonly [string, Verb])[] = [
  ['kaydet', 'save'],
  ['kaydeder', 'save'],
  ['favori', 'save'],
  ['karşılaştır', 'compare'],
  ['karsilastir', 'compare'],
  ['kıyasla', 'compare'],
  ['kiyasla', 'compare'],
  ['analiz', 'analyze'],
  ['hesapla', 'analyze'],
  ['aç', 'select'],
  ['seç', 'select'],
  ['sec', 'select'],
  ['göster', 'select'],
  ['goster', 'select'],
];
const EN_VERBS: Readonly<Record<string, Verb>> = {
  save: 'save',
  bookmark: 'save',
  keep: 'save',
  compare: 'compare',
  analyze: 'analyze',
  analyse: 'analyze',
  open: 'select',
  select: 'select',
  show: 'select',
  pick: 'select',
};
/** A new search starts with one of these; otherwise criteria refine the current search. */
const SEARCH_VERBS = new Set(['bul', 'ara', 'arıyorum', 'ariyorum', 'istiyorum', 'find', 'search', 'looking', 'look', 'want', 'need']);

function words(text: string): string[] {
  return text
    .replace(/İ/g, 'i')
    .toLowerCase()
    .replace(/#(\d)/g, '# $1')
    // "2. ilan" is "the 2nd listing" in Turkish; "2 ilan" (no dot) is a count, and "2. kat" a floor.
    .replace(/(^|\s)(\d{1,3})\.(?=\s+(ilan|sonuç|sonuc|daire|ev|mülk|mulk|seçenek|secenek))/gu, '$1# $2')
    .replace(/[,.;:!?()"“”„«»]/g, ' ')
    .split(/\s+/)
    .map((w) => w.split(/['’]/)[0] ?? '')
    .filter((w) => w !== '');
}

function trOrdinal(w: string, previous: string | undefined): number | undefined {
  if (w === 'ilk' || w.startsWith('ilki')) return 1;
  for (const [stem, n] of TR_ORDINALS) {
    if (!w.startsWith(stem)) continue;
    const tens = n < 10 && previous ? TR_TENS[previous] : undefined;
    return (tens ?? 0) + n;
  }
  return undefined;
}

function enOrdinal(w: string): number | undefined {
  const word = EN_ORDINALS[w];
  if (word !== undefined) return word;
  const digits = /^(\d{1,3})(st|nd|rd|th)$/.exec(w);
  return digits ? Number(digits[1]) : undefined;
}

function isLast(w: string): boolean {
  return w === 'last' || w.startsWith('sonuncu');
}

function verbOf(w: string): { verb: Verb; lang: 'tr' | 'en' } | undefined {
  const en = EN_VERBS[w];
  if (en) return { verb: en, lang: 'en' };
  for (const [stem, verb] of TR_VERBS) if (w.startsWith(stem)) return { verb, lang: 'tr' };
  return undefined;
}

interface Mention {
  readonly at: number;
  readonly ref?: ResultRef;
  /** An ordinal the app could not read, such as a misheard word: the user is asked which result they mean. */
  readonly unreadable?: boolean;
  readonly verb?: Verb;
  readonly lang?: 'tr' | 'en';
}

function mentions(ws: readonly string[], resultCount: number): Mention[] {
  const out: Mention[] = [];
  ws.forEach((w, at) => {
    const ordinal = trOrdinal(w, ws[at - 1]) ?? enOrdinal(w);
    if (ordinal !== undefined) {
      out.push(ordinal >= 1 && ordinal <= MAX_RESULTS ? { at, ref: { kind: 'position', position: ordinal } } : { at, unreadable: true });
      return;
    }
    if (TR_ORDINAL_SUFFIX.test(w)) {
      out.push({ at, unreadable: true });
      return;
    }
    if (isLast(w) && resultCount > 0) {
      out.push({ at, ref: { kind: 'position', position: resultCount } });
      return;
    }
    if (/^\d{1,3}$/.test(w) && (NUMBER_MARKERS.has(ws[at - 1] ?? '') || ws[at + 1] === 'numaralı' || ws[at + 1] === 'numarali')) {
      const n = Number(w);
      out.push(n >= 1 && n <= MAX_RESULTS ? { at, ref: { kind: 'position', position: n } } : { at, unreadable: true });
      return;
    }
    if (THIS_WORDS.has(w)) {
      out.push({ at, ref: { kind: 'selected' } });
      return;
    }
    const v = verbOf(w);
    if (v) out.push({ at, verb: v.verb, lang: v.lang });
  });
  return out;
}

/** "Bunun kira tahmini neye dayanıyor?", "What is the rent estimate based on?" */
function asksAboutRent(ws: readonly string[]): boolean {
  const rent = ws.some((w) => w.startsWith('kira') || w === 'rent' || w === 'rental' || w === 'наем');
  if (!rent) return false;
  const how = ['tahmin', 'dayan', 'nereden', 'neden', 'nasıl', 'nasil', 'kanıt', 'estimate', 'based', 'why', 'how', 'where', 'evidence', 'comparable'];
  return ws.some((w) => how.some((h) => w.startsWith(h)));
}

function sortRequest(ws: readonly string[]): ListingSort | undefined {
  const has = (...xs: string[]) => xs.some((x) => ws.some((w) => w.startsWith(x)));
  if (has('metro', 'метро', 'subway', 'underground')) return 'metro_distance';
  if ((has('en') && has('ucuz')) || has('cheapest', 'ucuzdan')) return 'price_asc';
  if ((has('en') && has('pahalı', 'pahali')) || has('expensive', 'pahalıdan')) return 'price_desc';
  if (has('metrekare', 'per m2', 'sqm') && has('fiyat', 'price')) return 'price_per_sqm';
  if ((has('en') && has('yeni')) || has('newest', 'latest')) return 'newest';
  return undefined;
}

function toPatch(f: InferredFilters): CriteriaPatch {
  const patch: { -readonly [K in keyof CriteriaPatch]: CriteriaPatch[K] } = {};
  if (f.place) patch.place = { ...f.place };
  if (f.propertyType && f.propertyType !== 'other') patch.propertyType = f.propertyType;
  if (f.currency && /^[A-Z]{3}$/.test(f.currency)) patch.currency = f.currency;
  if (f.minPrice) patch.minPrice = f.minPrice;
  if (f.maxPrice) patch.maxPrice = f.maxPrice;
  if (f.bedrooms) patch.bedrooms = [...f.bedrooms];
  if (f.roomRequest) patch.roomRequest = f.roomRequest;
  if (f.parking) patch.parking = f.parking;
  if (f.purpose) patch.purpose = f.purpose;
  return patch;
}

function criteriaActions(parsed: ParsedListingQuery, ws: readonly string[], ctx: InterpretContext): AssistantAction[] {
  const patch = toPatch(parsed.filters);
  const startsSearch = ws.some((w) => SEARCH_VERBS.has(w)) && (!!patch.propertyType || !!patch.place || parsed.understood.length >= 2);
  // "Aynısını Plovdiv’de ara", "aynı aramayı …", "the same in Plovdiv": the search in effect, with only what is named changed.
  const sameSearch = ctx.hasSearch && ws.some((w) => w.startsWith('aynı') || w.startsWith('ayni') || w === 'same');
  const mode: 'new' | 'refine' = !sameSearch && (startsSearch || !ctx.hasSearch) ? 'new' : 'refine';

  if (parsed.ambiguousRooms !== undefined) {
    const n = parsed.ambiguousRooms;
    // "2 rooms" may be 2 bedrooms (Turkish 2+1) or 2 rooms in total, the living room included (1+1).
    const bedroomsOf = (b: number) => (b >= 4 ? '4+' : String(b)) as '0' | '1' | '2' | '3' | '4+';
    return [
      {
        type: 'clarify',
        topic: 'room_count',
        choices: [
          { mode, patch: { ...patch, bedrooms: [bedroomsOf(n - 1)], roomRequest: { text: `${n - 1}+1`, convention: 'tr_plus' } } },
          { mode, patch: { ...patch, bedrooms: [bedroomsOf(n)], roomRequest: { text: `${n}+1`, convention: 'tr_plus' } } },
        ],
      },
    ];
  }

  // A lone price while changing a search: the highest or the lowest? "Bütçe", "budget" settles it: a budget is a ceiling.
  if (mode === 'refine' && parsed.bareAmount && Object.keys(patch).every((k) => k === 'maxPrice' || k === 'currency')) {
    const { value } = parsed.bareAmount;
    if (namesBudget(ws)) return [{ type: 'update_criteria', mode, patch: { ...patch, maxPrice: value } }];
    return [
      {
        type: 'clarify',
        topic: 'budget_bound',
        choices: [
          { mode, patch: { ...patch, maxPrice: value } },
          { mode, patch: { minPrice: value, ...(patch.currency ? { currency: patch.currency } : {}) } },
        ],
      },
    ];
  }

  if (!Object.keys(patch).length) return [];
  return [{ type: 'update_criteria', mode, patch }];
}

/** "Bütçeyi 140 bine indir", "lower the budget to 140k", "tavanı …": the amount is the highest price. */
function namesBudget(ws: readonly string[]): boolean {
  return ws.some((w) => w.startsWith('bütçe') || w.startsWith('butce') || w.startsWith('budget') || w.startsWith('tavan') || w === 'ceiling');
}

function refActions(
  ws: readonly string[],
  ctx: InterpretContext,
): { actions: AssistantAction[]; mentionedRefs: boolean; bareRef?: boolean } {
  const ms = mentions(ws, ctx.resultCount);
  if (ms.some((m) => m.unreadable)) return { actions: [{ type: 'clarify', topic: 'which_result', choices: [] }], mentionedRefs: true };
  const refs = ms.filter((m) => m.ref);
  const verbs = ms.filter((m) => m.verb);
  const actions: AssistantAction[] = [];
  let lastRef: ResultRef | undefined;

  if (asksAboutRent(ws)) {
    const ref = refs.find((m) => m.ref?.kind === 'position')?.ref ?? { kind: 'selected' as const };
    return { actions: [{ type: 'explain_rent', ref }], mentionedRefs: true };
  }

  if (!verbs.length) {
    // "İkinciyi", "the second one": open that result.
    const only = refs.length === 1 ? refs[0]?.ref : undefined;
    if (only && only.kind === 'position') actions.push({ type: 'select', ref: only });
    return { actions, mentionedRefs: refs.length > 0, bareRef: actions.length > 0 };
  }

  const turkish = verbs.every((v) => v.lang === 'tr');
  verbs.forEach((v, i) => {
    const prev = verbs[i - 1]?.at ?? -1;
    const next = verbs[i + 1]?.at ?? Number.MAX_SAFE_INTEGER;
    // Turkish puts the object before the verb, English after it.
    const own = refs
      .filter((m) => (turkish ? m.at > prev && m.at < v.at : m.at > v.at && m.at < next))
      .map((m) => m.ref as ResultRef)
      .map((r) => (r.kind === 'selected' && lastRef ? lastRef : r));
    const verb = v.verb as Verb;
    if (verb === 'compare') {
      const list = own.length >= 2 ? own : [...(lastRef ? [lastRef] : ctx.hasSelection ? [{ kind: 'selected' as const }] : []), ...own];
      const unique = list.filter((r, k) => list.findIndex((x) => JSON.stringify(x) === JSON.stringify(r)) === k);
      if (unique.length >= 2) actions.push({ type: 'compare', refs: unique.slice(0, 4) });
      else actions.push({ type: 'clarify', topic: 'which_result', choices: [] });
      return;
    }
    // "Önce göster", "show": with nothing named, "show" is not about one listing.
    if (verb === 'select' && !own.length && !lastRef) return;
    const targets = own.length ? own : [lastRef ?? { kind: 'selected' as const }];
    for (const ref of verb === 'save' ? targets : targets.slice(0, 1)) {
      actions.push(verb === 'save' ? { type: 'save', ref } : verb === 'analyze' ? { type: 'analyze', ref } : { type: 'select', ref });
      lastRef = ref;
    }
  });
  return { actions, mentionedRefs: refs.length > 0 };
}

export function interpretLocally(utterance: string, ctx: InterpretContext): AssistantPlan {
  const ws = words(utterance);
  const parsed = parseListingQuery(utterance);

  const { actions: refActionList, bareRef } = refActions(ws, ctx);
  // "Which one?" is asked on its own, before anything else in the request is done.
  const refClarify = refActionList.find((a) => a.type === 'clarify');
  if (refClarify) return { actions: [refClarify] };
  const criteria = refActionList.some((a) => a.type === 'explain_rent') ? [] : criteriaActions(parsed, ws, ctx);
  const clarify = criteria.find((a) => a.type === 'clarify');
  if (clarify) return finish({ actions: [clarify] }, ctx);

  const sort = sortRequest(ws);
  // "Put the ones near the metro first", "parking first": beside an order, a bare "first" is the order, not a result.
  const ranksParking = criteria.some((a) => a.type === 'update_criteria' && a.patch.parking === 'preferred');
  const refs = (sort || ranksParking) && bareRef ? [] : refActionList;
  const actions: AssistantAction[] = [...criteria, ...(sort ? [{ type: 'sort' as const, order: sort }] : []), ...refs];
  if (!actions.length) return { actions: [{ type: 'clarify', topic: 'not_understood', choices: [] }] };
  return finish({ actions: actions.slice(0, 6) }, ctx);
}

function finish(plan: AssistantPlan, ctx: InterpretContext): AssistantPlan {
  const accepted = acceptPlan(plan, { resultCount: ctx.resultCount, hasSelection: ctx.hasSelection });
  return accepted.ok ? askForCity(accepted.plan, ctx.hasSearch, ctx.criteria.place) : { actions: [{ type: 'clarify', topic: 'not_understood', choices: [] }] };
}

/**
 * A first search that names no place asks where, and nothing else. The one
 * ready answer is the place on screen, with everything else the user said,
 * so a tap runs the whole search; any other city or country can be typed or
 * said instead. Applied to the AI assistant's plans too.
 */
export function askForCity(plan: AssistantPlan, hasSearch: boolean, current: SearchPlace): AssistantPlan {
  if (hasSearch) return plan;
  const updates = plan.actions.filter((a): a is Extract<AssistantAction, { type: 'update_criteria' }> => a.type === 'update_criteria');
  if (!updates.length || updates.some((a) => a.patch.place)) return plan;
  const patch: CriteriaPatch = Object.assign({}, ...updates.map((a) => a.patch), { place: { ...current } });
  return { actions: [{ type: 'clarify', topic: 'city', choices: [{ mode: 'new', patch }] }] };
}
