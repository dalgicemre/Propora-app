# Property search by voice and text

Discover opens on the listings that fit the user's saved preferences, with a search you can speak or type, in Turkish or English. This document explains how it works, what it needs to run with real listings and the AI model, and what has been tested.

## What the user sees

Top to bottom, on a 390 × 844 iPhone screen the first listing's photo, price and neighbourhood are visible without scrolling:

1. The **city** ("Sofya, Bulgaristan") and the saved-listings bookmark.
2. A short heading in Newsreader: "Tercihlerinize uyan ilanlar" ("Satılık ilanlar" when no preference is set).
3. One **search field** with a **microphone** and a TR / EN switch for speech. Tapping the microphone asks for permission the first time; while listening, the words appear as they are heard, with **Stop** (keep what was heard) and **Cancel** (drop it). The transcript goes into the field and runs at once; the user can correct it and send it again.
4. The saved **preferences as chips**, in the user's words: "Daire", "100–150 bin €", "1+1 / 2+1", "Kiralık yatırım", "Otopark tercihi". Tapping a chip opens it in a sheet to change or remove; the last chip opens every filter. A chip that the last request changed is marked (a dot and a tint, and "Değişti" for screen readers).
5. Where the listings come from. With demo listings, a **Tasarım önizlemesi** (design preview) note says they are samples and no live source is connected; each card has an "Örnek" label. If the live feed does not answer, Discover says why, keeps the preferences on screen, and offers to try again (or to sign in), or to open the labelled design preview. Sample listings never stand in for live ones without that step.
6. The last exchange with the assistant: the request in quotes, and the reply beside an accent rule. Earlier messages open on request.
7. The **list**: a count and its order ("12 satılık ilan · otoparkı belirtilenler önce"), then one card per listing: photo, price and price per m², neighbourhood, layout in the user's convention ("1+1") with area and floor and the source's own words ("ilanda “двустаен”"), and **one factual reason** it fits (a garage stated in the listing, the metro distance when sorted by the metro, how far under the budget, …). When parking or the metro was asked about and the listing does not state it, the card says so. Cards are **numbered** (#1, #2, …); follow-ups can refer to these numbers ("ikinciyi", "the second one", "2. ilan") or to the selected listing ("bunun", "this one").
8. Saying or typing "otoparklıları öne al" changes the same list: parking becomes a preference, listings that state parking come first and none are dropped, and the "Otopark tercihi" chip is marked as changed.
9. If permission is denied or the device has no speech recognition, a message says so and typing keeps working.

Mortgage tools are not on Discover. A listing's page has **Kredi ödemesini hesapla**, which opens the mortgage calculator filled in with the asking price (labelled as such; the down payment and the rate are the user's).

Demo listings have no photos. Their cards show a drawing of a block built from the listing's own floor data (the flat's floor highlighted), labelled "Örnek ilan: fotoğraf yok". Live listings show the source's first photo; a live listing without one says "Kaynakta fotoğraf yok".

## How a request is read

Every request, typed, spoken or tapped, goes through one path:

```
request → plan of actions → the app runs them → the app writes the reply
```

A **plan** is a short list of typed actions: change the criteria, sort, select, save, compare, analyze, explain the rent estimate, or ask one question. The plan never contains a listing id, a price, a link, a rent or a return. Those come only from the app's own data and calculations. The schema is in `supabase/functions/_shared/searchPlan.ts`, shared by the app and the server.

Two readers can produce a plan:

- **The AI assistant** (`supabase/functions/search-assistant`). An AI model reads the request with the current criteria and the facts of the numbered results on screen (position, neighbourhood, price, bedrooms, parking, metro distance; no ids, no links). It can only answer by calling the action tools. The server checks every call: unknown tools, extra fields, malformed amounts, and positions beyond the list are refused; a reference it cannot match becomes the question "which one do you mean?". The app checks the plan again before running it.
- **The reader on the device** (`src/features/assistant/interpret.ts`). Rules for Turkish and English that cover the same requests, used when the AI assistant is off, the user is signed out, or the server does not answer. Each reply says which reader handled it ("Read on this device: the AI assistant is not connected yet").

### Investor language

| The user says | The app understands |
| --- | --- |
| "1+1 veya 2+1" | 1 or 2 bedrooms (Turkish count: bedrooms + living room). The user's words are kept next to the chip. |
| "двустаен" | 1 bedroom (Bulgarian count: the living room is a room). Listings keep their own size wording. |
| "2 odalı", "2-room" | Asks: bedrooms, or rooms including the living room? (the results differ) |
| "Otopark şart", "parking is a must" | Only listings that **state** a garage or parking space. |
| "Otopark olursa iyi olur", "parking would be nice" | Every match, ranked: confirmed parking, then not stated, then no parking. |
| "yüz ila yüz elli bin euro" | €100,000 – €150,000 |
| "Üst sınırı yüz altmış beş bine çıkar" | Only the upper limit changes, to €165,000. |
| "Metroya yakın olanları öne al" | Ranked by straight-line distance to the nearest metro station, in bands (500 m, 1 km, 2 km). The basis and the data source are shown. Listings without a location come last as "distance unknown". |
| "İkinciyi kaydet ve birinciyle karşılaştır" | Saves #2 and compares #2 with #1, counted in the list as it was on screen. |
| "Bunun kira tahmini neye dayanıyor?" | Shows the selected listing's rent evidence. |

A short question is asked only when the readings would give different results (room counts, a position that is not on the list, a city other than Sofia).

## Rent evidence and yields

- **Comparables.** Flats for rent in the same neighbourhood with the same bedrooms and a similar size (±25 % floor area). Each is shown with its rent, size, rent per m², furnishing, source, link and the dates it was listed and read, where the source gives them.
- **Asking, not achieved.** Every rent is what a landlord asks. The card says so: agreed rents are often lower, and the app has no data on them.
- **Estimate.** Needs at least 3 comparables: the median asking rent per m² × the listing's area (or the median rent when sizes are missing), with the range. With fewer, no estimate is shown: the card says what is missing and asks for the user's own rent.
- **Yields** come from the app's finance engine. Gross yield = annual rent ÷ price. Net yield needs the user's running costs, and shows vacancy (5 % unless changed), costs and the formula. Purchase costs are optional and shown when given.
- Demo rents are labelled as demo and are never used for live listings.

## Switching it on

| What | Where | Value |
| --- | --- | --- |
| AI model key | Supabase secret `ANTHROPIC_API_KEY` | From the Claude Console. Never in the app. |
| Server function | `npx supabase functions deploy search-assistant` | |
| App switch | `EXPO_PUBLIC_ASSISTANT_AI` | `on` |
| User | Signed in | The function serves signed-in users only. |

```bash
npx supabase secrets set ANTHROPIC_API_KEY=…
npx supabase functions deploy search-assistant
```

The model and its settings are in `supabase/functions/search-assistant/model.ts`: low effort to keep spoken requests quick, strict tool schemas, and a server-side fallback model if a request is declined. Without the key the function answers "not configured" and the app reads requests on the device.

**Real listings** need the agency feed: see [DATA_PROVIDERS.md](DATA_PROVIDERS.md#what-is-blocking-real-listings-today).

**Speech on a phone** needs a development build (`npx expo run:ios`, `npx expo run:android` or `eas build --profile development`): the speech module has native code, so it does not run in Expo Go. In a browser, speech works where the browser offers speech recognition.

## Privacy

No audio is stored. The words of a request stay on the device unless the AI assistant is switched on; then they go to the `search-assistant` function and the AI model provider, with the criteria and the facts of the results on screen. Analytics record only how a request was made and which actions ran. See [SECURITY.md](SECURITY.md#voice-and-the-search-assistant).

## What has been tested, and how

| Area | Typed input | Simulated speech | Real microphone |
| --- | --- | --- | --- |
| Turkish acceptance conversation, all follow-ups | Browser (web preview, iPhone-size screen) and unit tests | Browser: the first request spoken | Not tested |
| Budget follow-up, metro ranking, save and compare by position, rent explanation | Browser and unit tests | — | Not tested |
| Preferred vs required parking | Browser and unit tests | — | — |
| Missing rent evidence, user rent and costs | Browser and unit tests | — | — |
| Listening, interim words, Stop, Cancel, correcting the transcript | — | Browser | Not tested |
| Microphone denied, no speech recognition | Typing keeps working (browser) | Browser | Not tested |
| AI assistant | Server function tests with a stand-in model | — | — |
| Live agency feed | Server function tests with a made-up sample feed | — | — |

**Simulated speech** replaces the browser's speech recognition with a test double that reports listening, interim words, a final transcript, silence or denial. It tests the app's handling of each state, not real recognition. **Headless Chromium** with its real recognizer and no microphone stays in "asking for permission" with Cancel available, so a missing microphone cannot leave the user stuck.

**Not yet tested:** a real microphone on a phone or in a desktop browser, the AI model itself (no key in the test environment), a real feed (no agreement yet), and real listing photos. The Maestro flows `.maestro/06-assistant-search.yaml` and `.maestro/07-discover-preferences.yaml` run the typed conversation and the parking change on a development build; they have not been run on a device yet.

The Discover layout was checked in the web preview at 390 × 844 (iPhone-size, light and dark, Turkish and English): the opening screen, the parking change, the chip editor, the live-feed-unavailable state (a local build whose feed address cannot answer), and the mortgage entry on a listing.

### Try it yourself

1. Open the web preview on your phone, or run the app.
2. Discover opens on the sample preferences (Daire · 100–150 bin € · 1+1 / 2+1 · Kiralık yatırım). Say or type *otoparklıları öne al* → "Otopark tercihi" is added and marked, and listings that state parking move to the top.
3. Type or say: *Sofya’da yüz ila yüz elli bin euro arasında, kiraya vermek için bir artı bir veya iki artı bir daire bul. Otopark olursa iyi olur.* → 12 demo results, confirmed parking first.
4. *Üst sınırı yüz altmış beş bine çıkar* → 14 results; only the upper limit changed.
5. *Metroya yakın olanları öne al* → #1 is in Mladost 1, about 360 m from Musagenitsa.
6. *İkinciyi kaydet ve birinciyle karşılaştır* → #2 is saved (see Saved) and compared with #1.
7. *Bunun kira tahmini neye dayanıyor?* → about €716 a month from 4 demo comparables, labelled as asking rents.
8. *Otopark şart* → only listings with confirmed parking.
9. Open a Poligona listing's rent card → "not enough rent evidence"; enter 700 as your rent and 1,200 as yearly costs → gross 6.94 %, net 5.60 %.
10. Deny the microphone when asked → a message, and typing still works.
