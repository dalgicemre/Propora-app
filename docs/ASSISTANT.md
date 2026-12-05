# Property search by voice and text

The app opens on Discover (Keşfet). A returning user sees the homes that fit their last search at once; a first-time user types or says what they want, in Turkish or English, with no questionnaire first. This document explains how it works, what it needs to run with real listings and the AI model, and what has been tested.

## What the user sees

Top to bottom, on a 390 × 844 iPhone screen the first listing's photo, price and neighbourhood are visible without scrolling, also after a search:

1. The **city** ("Sofya, Bulgaristan") and the saved-listings bookmark.
2. A short heading in Newsreader: "Nasıl bir ev arıyorsunuz?" the first time, "Aramanıza uyan evler" after a search.
3. One compact **search field** with a **microphone** and a TR / EN switch for speech. Tapping the microphone asks for permission the first time; while listening, the words appear as they are heard, with **Stop** (keep what was heard) and **Cancel** (drop it). The transcript goes into the field and runs at once; the user can correct it and send it again. The first time, a line under the field says there is no questionnaire, with **Örneği dene** to run the example sentence; until then every home for sale in the city is listed.
4. The search **as chips**, in the user's words: "Daire", "150 bin €'ya kadar", "1+1 / 2+1", "Kiralık yatırım", "Otopark tercihi". Tapping a chip opens it in a sheet to change or remove; the last chip opens every filter. A chip that the last request changed is marked (a dot and a tint, and "Değişti" for screen readers).
5. Where the listings come from. With demo listings, an **Örnek ilanlar** note says they are samples, separate from live search, and that no live source is connected; each card has an "Örnek" label. If the live feed does not answer, Discover says why, keeps the search on screen, and offers to try again (or to sign in), or to open the labelled samples. Sample listings never stand in for live ones without that step.
6. The last exchange with the assistant: the request on one line, and a short reply (the count, and how parking ranked them) beside an accent rule. The chips already show how the request was read, so the reply does not repeat them. Earlier messages open on request.
7. The **list**: a count and its order ("14 satılık ilan · otoparkı belirtilenler önce"), then one card per home: photo, price and price per m², neighbourhood, layout in the user's convention ("1+1") with area and floor and the source's own words ("ilanda “двустаен”"), **one factual reason** it fits, the **source** ("Kaynak: …", and "ve 1 kaynakta daha" when other agencies list the same home), **save**, and **Benzerlerini bul**. Cards are **numbered** (#1, #2, …); follow-ups can refer to these numbers ("ikinciyi", "the second one") or to the selected listing ("bunun", "this one"). On a tablet or desktop, two cards sit side by side.
8. Below the list, **Başka evler göster** with how many homes of the same search the user has not seen yet. When none are left, or when a search finds nothing, the app offers **one** specific way to widen it ("Üst sınırı 165.000 € yap · +2 ev"), applied only when tapped.
9. If permission is denied or the device has no speech recognition, a message says so and typing keeps working.

Prices are written the Turkish way in Turkish ("121.000 €") and the English way in English ("€121,000").

### Finding other homes

- **Benzerlerini bul** (on every card and on the listing's page) lists the 6 homes of the **current search** closest to that one, so the user's criteria still hold (a €150,000 ceiling stays a ceiling). They are ranked by neighbourhood (same neighbourhood, else straight-line distance), price, floor area and bedrooms, in that order of weight. Each has one line from the two listings' own data: "Aynı mahallede, 8.000 € daha uygun.", "1,2 km uzakta, 12 m² daha geniş, 4.000 € daha pahalı." The home itself and other agencies' copies of it are left out. Code: `src/features/discover/similar.ts`.
- **Başka evler göster** lists homes of the same search the user has **not been shown** yet, ten at a time, with no reference home and no filters to type. A home counts as seen once it was listed as a search result on Discover, among similar homes, in an earlier batch, or opened; the full city list a first-time user sees before searching does not count. Seen homes are remembered on the device. Code: `src/features/discover/seen.ts`, `src/app/more-homes.tsx`.
- **The same home at two agencies** is shown once, at its lowest price, with the other sources listed on the card and the listing's page. Two listings are taken as one home only when the evidence agrees: different sources; same city, type, currency and bedrooms; floor area within 2 % (at least 1 m²); price within 5 %; same neighbourhood or within 150 m; and the same floor, number of floors and year wherever both state them. Code: `src/features/listings/dedupe.ts`.
- **Going back** from a listing, similar homes or other homes returns to the list where the user left it.

Mortgage and yield tools are not on Discover. A listing's page has a **Yatırım analizi** section: **Kira getirisini hesapla** opens the yield calculator with the asking price (and the rent estimate, when there is enough rent evidence), and **Kredi ödemesini hesapla** opens the mortgage calculator with the asking price. Both are labelled as coming from the listing; the rent, down payment and rate are the user's to change.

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
| "Bütçeyi 140 bine indir" | Only the upper limit changes, to €140,000. "Bütçe", "budget" and "tavan" name the ceiling. |
| "Sadece otoparklıları göster" | Parking becomes a requirement; the rest of the search stays. |
| "Metroya yakın olanları öne al" | Ranked by straight-line distance to the nearest metro station, in bands (500 m, 1 km, 2 km). The basis and the data source are shown. Listings without a location come last as "distance unknown". |
| "İkinciyi kaydet ve birinciyle karşılaştır" | Saves #2 and compares #2 with #1, counted in the list as it was on screen. |
| "Bunun kira tahmini neye dayanıyor?" | Shows the selected listing's rent evidence. |

A short question is asked only when something essential is missing or the readings would give different results: the city, on a first search that names none ("Hangi şehirde arıyorsunuz?", with Sofya to tap; the answer runs the whole search); room counts; a position that is not on the list; a city other than Sofia. Only that one detail is asked.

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

**Not yet tested:** a real microphone on a phone or in a desktop browser, the AI model itself (no key in the test environment), a real feed (no agreement yet), and real listing photos and original links. The Maestro flows `.maestro/06-assistant-search.yaml` and `.maestro/07-discovery-journey.yaml` run the typed conversation and the discovery journey (search, chip edit, similar homes, shortlist, comparison report) on a development build; they have not been run on a device yet, so the native share sheet for the report is untested.

**The discovery journey** (5 December 2026) was run in a browser against the web preview at 390 × 844 and 375 × 667 (phone-size, touch) and 1280 × 800 (desktop), from a fresh device: open → the brief's sentence → edit the budget chip → open a source listing (the exact listing address, in a new tab) → Benzerlerini bul (reference pinned while scrolling, the listing itself left out, same-building and compound differences) → back to the same results, chips and scroll → save two → Kısa listem → Karşılaştırma raporu (aligned rows, summary, sources) → print (the report's own page, rendered to a PDF) → a comparison with a fact one source leaves out ("Belirtilmemiş", not compared) → reload (search and shortlist kept) → zero results (the limit named, one widening applied only on tap) → keyboard on desktop (search field and İlanı aç reached with Tab, visible focus ring) → microphone denied (message; typing works). No console errors. The first photo and price are above the tab bar at 390 × 844; at 375 × 667, after a search, the photo is visible and the price needs a short scroll. The provider-unavailable state was checked with a build whose live source cannot be reached: an error with Tekrar dene, no listings in place of live ones, and the example selection only when tapped, labelled.

The Discover layout was checked in the web preview at 390 × 844 (iPhone-size, light and dark, Turkish and English): the opening screen, the parking change, the chip editor, the live-feed-unavailable state (a local build whose feed address cannot answer), and the investment tools on a listing.

### Try it yourself

1. Open the web preview on your phone, or run the app. It opens on Keşfet, on the example selection (four Sofia listings copied once; not a live search, and it says so).
2. Type or say: *Sofya’da 150 bin euroya kadar, tercihen otoparklı, kiraya vermek için 1+1 veya 2+1 daire bul.* → chips "150 bin €’ya kadar · 1+1 / 2+1 · Kiraya vermek için · Tercihen otoparklı" (the preference has a dashed edge), two results: the two Lux Building 9 flats, each saying "Otopark bilgisi belirtilmemiş".
3. Tap the budget chip and set 180.000 → the chip is marked as changed and a third flat appears.
4. **İlanı aç** opens the listing at Bulgarian Properties (a new tab on the web).
5. On the 2nd-floor flat, **Benzerlerini bul** → the flat stays pinned at the top; first "Aynı bina · bir kat yukarıda · alıcı komisyonu yok", then "Aynı mahalle · 9 m² daha geniş · 35.416 € daha pahalı". Go back: the list, chips and scroll are as they were.
6. Save two homes with the bookmark on their photo ("Kısa listende"), open **Kısa listem**, tap **Karşılaştırma raporu** → the key difference first ("Fiyatları ve alanları aynı. Farklar: kat … ve alıcı komisyonu …"), then the rows, with "Belirtilmemiş" where a source says nothing.
7. **Yazdır veya PDF kaydet** (web) prints the report or saves it as a PDF; on a phone **PDF olarak paylaş** opens the share sheet.
8. Reload: the search and the shortlist are still there.
9. Open **Filtreler**, choose *Otopark şart* → no match; the screen names the parking limit and offers "Otoparkı tercihe çevir" (the homes it adds do not state parking), applied only when tapped.
10. In a fresh browser, type *150 bin avroya kadar 1+1 daire bul* → the app asks only for the city.
11. Deny the microphone when asked → a message, and typing still works.
