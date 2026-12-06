# Data providers

PROPORA shows outside data in two places: properties for sale (Discover → market search) and, later, exchange rates. This document records which sources were checked, which may be used, and what is needed before a real source is connected.

**Live search, December 2026.** One live source returns verified listings for **Sofia and Plovdiv**: the public sales register of the Bulgarian Chamber of Private Enforcement Agents (BCPEA, `sales.bcpea.org`). Its notices are forced sales by public auction, and the app labels them so ("İcra satışı · başlangıç fiyatı", with the bidding dates). **Sofia's second independent source is not connected yet**: every candidate needs an agreement, an access approval or a paid key (see "Live sources: operational and pending" below). The four fixed Bulgarian Properties listings remain as an explicitly labelled **demo mode** ("Demo modu · örnek seçki, canlı arama değil"), shown only when the user switches to it. Exchange rates are entered by the user.

Rules that apply to every source (from §32 of the brief):

- Only sources whose terms, or the law that makes them public, allow their data to be shown inside an app. No scraping of sites that do not allow it, no getting round a bot check, and no scraping service bought from someone else.
- No paid API or production service is connected without the founder's approval.
- API keys stay on the server, in a Supabase Edge Function secret. The app never contains them.
- Demo data is never shown as real. Demo and live results are separate modes. The example selection says on Keşfet, on every card, on the listing, on the shortlist and in the comparison report that it is a fixed copy with its date; made-up listings say they are not real.

## 1. Property listings

### What the app needs from a source

For each property for sale:

| Field | Required | Notes |
| --- | --- | --- |
| Asking price and currency | Yes | Shown as stated. Prefilled into the analysis as "From listing". |
| City and neighbourhood | Yes | |
| Property type | Yes | Apartment, house, villa, office, land and so on. |
| Floor area (m²) | Strongly preferred | Prefilled into the analysis when present. |
| Rooms or bedrooms | Strongly preferred | Bulgarian listings count the living room as a room: a "2-room" flat has one bedroom. |
| Parking | Preferred | The "parking required" filter only shows listings that **state** a garage or parking space. A listing that says nothing is not assumed to have parking. |
| Photos | Preferred | Only if the licence allows showing them in the app. |
| Link to the original listing | Yes | Shown as "Open original listing". |
| Listing id and last-updated time | Yes | Used to refresh and to remove sold or withdrawn listings. |

### Sofia: sources checked (November–December 2026)

| Source | What it offers | Usable today? |
| --- | --- | --- |
| **imot.bg** (Rezon OOD) | The largest Bulgarian portal. Its API (`api.imot.bg/import_doc`) is an *import* API for agencies with at least 500 active ads, for managing their own listings. It does not provide other people's listings. The site terms do not grant reuse. | No. Would need a separate commercial data licence from Rezon OOD. |
| **homes.bg** (Jobs.bg EOOD) | Portal. No public read API found. The terms (updated 16 Feb 2024) forbid copying content to other platforms. | No. Would need a written licence. |
| **OLX.bg Partner API** | For publishing and managing your *own* adverts. The OLX FAQ says plainly: "Can I use API to read other people ads? It is not possible." | No. |
| **Global Listings** (globallistings.com) | Sells listing-API licences (key sent in a `GL-KEY` header; the licence decides which locations you may show). Its Sofia page showed only 2 residential properties for sale (a €2.67 m house and land), so it cannot answer a €100,000–€150,000 apartment search. | Technically possible, but too few Sofia listings to be useful. |
| **BULGARIAN PROPERTIES** (bulgarianproperties.com) | A large agency, about 830 Sofia properties for sale and rent on its site. No public API. Agencies like this usually have an XML feed they send to portals. | Possible, through a direct agreement for their feed. |
| **Indomio** | Its feed API loads an agency's properties *into* Indomio. Not a way to read listings. | No. |
| **Agentiz** | Imports agency feeds (Sofia, the coast and other cities). Says it does not pass data to third parties. | No. |
| **Properstar / ListGlobally** | International syndication network, now one platform. Partnerships with portals and apps are by agreement. | Possible, by partnership. Coverage of Sofia unknown. |
| **CASAFARI** (property data API) | Commercial, deduplicated listings in 20+ European countries, with terms on caching and storage. | Possible, by commercial contract. Bulgaria coverage and price must be confirmed with them. |
| **Stream.Estate** | Commercial listings API, from €99 a month. Live in France and Belgium only. | Not for Bulgaria yet. |
| **Scraping services** (Apify actors, Listingrail and similar) | Read portals that have no read API, without the portals' permission. | **No. Rejected:** this is unauthorised scraping (§32). |
| **BCPEA public sales register** (sales.bcpea.org) | Notices of forced sales by private bailiffs, published by law (Civil Procedure Code), searchable by court district and property type. Each notice has its own page with the starting price, floor area, floor, district and the bidding dates. `robots.txt` allows every page except `/upload/` (the photos). | **Yes, operational** for Sofia and Plovdiv (see below). Legal review recommended before a commercial launch. |
| **Ministry of Justice sales platform** (zapori.mjs.bg) | Public bailiffs' sale notices. The site is a single-page app that reads its own internal API; there is no published open-data feed or API terms. | **Pending.** Needs API or open-data access from the Ministry. Its internal API was not called. |
| **National Revenue Agency sales** (sales.nra.bg) | Sales of property seized for tax debts. Answers automated requests with a bot challenge. | **Pending.** Needs NAP's permission or an API. The challenge was not worked around. |
| **Brave Search API** | Web search results with links to listing pages on portals. Each result would still need checking against its own page, and portals' terms limit what may be shown. | **Pending.** Needs a paid key and the founder's cost approval. Not built. |
| **Keenable** | Web search for agents. Its terms allow personal use only. | No. |

**Conclusion.** No portal or agency can show its Sofia listings in the app without a commercial agreement. The one source that can be read today is the BCPEA register, because its notices are public by law and its `robots.txt` allows them. It covers forced sales only, so it is a small and particular slice of the market: an agency feed is still the route to ordinary listings.

### Recommended route for the Sofia pilot

In order of preference:

1. **A direct feed from one or two Sofia agencies** (for example BULGARIAN PROPERTIES). This is the fastest and cheapest route. Agencies want buyers to see their properties, and many already produce an XML feed for portals. Coverage is limited to that agency's stock, which is fine for a pilot.
2. **A data licence from imot.bg (Rezon OOD).** The widest coverage of Sofia, but expect a commercial negotiation.
3. **A commercial data API (CASAFARI or similar)**, if it covers Sofia well enough at an acceptable price.

### What to ask for in the agreement

Whichever route is chosen, the written agreement (or the licence terms) must say:

1. **In-app display** is allowed: listing text, price, facts, and **photos**, inside a mobile and web app that charges a subscription.
2. **Attribution:** how the source must be named, and whether its logo must be shown. The app already shows "Source: *name*" on every listing.
3. **Link back:** that the app links to the original listing (it does, with "Open original listing").
4. **Storage:** how long listing data may be kept. PROPORA keeps only a small record (source, listing id, link) on analyses the user saves; it does not keep a copy of the listings.
5. **Refresh frequency and removal:** how often the feed may be read, and how sold or withdrawn listings are flagged.
6. **Format and access:** XML or JSON feed or API, the fields included (see the table above), and how the key or credentials are issued.
7. **Price:** free, fixed monthly fee, or per listing.
8. **Personal data:** whether agent names and phone numbers are included, and what may be shown (this affects the privacy policy).

### What the founder needs to provide

- The signed agreement or the licence terms (so the display rules above can be checked).
- The feed address or API documentation.
- The API key or credentials. **Do not paste them into chat or into the code.** They go into a Supabase secret (`npx supabase secrets set …`), which a developer sets up once.
- Approval for any monthly cost.

### Live sources: operational and pending

A source counts as **operational** only after an end-to-end search in the app returned its listings and their original pages were opened and matched.

| Source | Cities | Status | Verified how |
| --- | --- | --- | --- |
| BCPEA public sales register (`sales.bcpea.org`) | Sofia, Plovdiv | **Operational** | 6 December 2026, through the app at 390 × 844: the search returned 18 current Sofia flat notices and 10 in Plovdiv. Three "Orijinal ilanı aç" links were opened (Sofia notices 93682 and 94054, Plovdiv notice 94609); each page showed the same flat at the same starting price in the same town. |

Pending connections:

| Provider | What is needed | Where it is configured |
| --- | --- | --- |
| **An agency feed** (BULGARIAN PROPERTIES or another Sofia agency) | A written agreement that lets PROPORA show their listings (the points under "What to ask for" above), and access to their feed in Kyero XML v3. This would be Sofia's second independent source. | Supabase secrets `LISTINGS_FEED_URL`, `LISTINGS_FEED_SOURCE_NAME` (required), `LISTINGS_FEED_MARKETS` (e.g. `sofia,plovdiv`; default `sofia`), `LISTINGS_FEED_USERNAME` / `LISTINGS_FEED_PASSWORD` (if protected), `LISTINGS_FEED_SOURCE_WEBSITE`, `LISTINGS_FEED_PHOTOS=allowed` (only if the agreement allows photos). The reader is built and tested with a made-up sample feed; no real feed has been read. |
| **Ministry of Justice** (zapori.mjs.bg) | API or open-data access, with terms that allow display in an app, from the Ministry of Justice. | A new reader in `supabase/functions/listings-feed/`, next to `bcpea.ts`, and the host in the environment's allowed hosts. Not built. |
| **National Revenue Agency** (sales.nra.bg) | NAP's permission or an API: the site answers automated requests with a bot challenge, which PROPORA does not get round. | A new reader in `listings-feed`. Not built. |
| **Brave Search API** | An API key (paid) and the founder's approval of the cost. Results would only be shown after each one is checked on its own page. | A Supabase secret for the key and a reader in `listings-feed`. Not built. |

### The live search as built (for developers)

`supabase/functions/listings-feed/` answers `POST { "city": "Sofia", "country": "BG" }` with `{ market, sources, listings, rentals }`:

- **Cities** are listed in `markets.ts`: Sofia (BCPEA court district 28) and Plovdiv (court district 16). Another city is one entry there.
- **Sources** are read in parallel (`search.ts`). Each is reported on its own: `ok`, `stale` (the last read failed, so its last successful read is shown and dated, within `LISTINGS_FRESH_HOURS`, default 6) or `failed`. A source is read again at most every `LISTINGS_REFRESH_SECONDS` (default 900). One source failing never hides the others.
- **The register reader** (`bcpea.ts`) lists every flat type in the city's court district, keeps the city's own notices, and then reads **each notice's own page**. A notice whose page is gone is dropped (`removed_at_source`), a notice whose bidding has ended is dropped (`sale_closed`), and a notice that no longer appears in the register's search is not shown. A notice page is read again at most every 30 minutes; the first search of a city after a restart takes about 20 to 30 seconds.
- **What is kept from a notice:** the starting price and currency, floor area, floor, district, flat type (mapped from the Bulgarian room count: двустаен = 2 rooms, 1 bedroom = 1+1), the bidding dates, parking only when the notice says a garage or parking space is sold with the flat, and the link to the notice. **Never kept:** the address, the owner, the bailiff's name and contacts, or the notice text. Photos are not copied (`/upload/` is excluded by `robots.txt`); the card says the photos are on the listing.
- **Every live listing** carries its source, an `https` link to its own page, the price and currency, and `retrievedAt`, the time of the successful read. The card shows it as "son kontrol …".
- **Access.** Signed-in users only. `LISTINGS_ALLOW_ANONYMOUS=on` lifts that for a local preview only.
- **App side.** `src/features/listings/providers.ts` asks the function for each covered city when `EXPO_PUBLIC_LIVE_LISTINGS=on`. When every source failed, the screen says the listings cannot be loaded and how each source answered; when some failed, the status line says "kısmi kapsam" and names them; when every source answered and nothing fits, it says so and that it is not an outage, and offers the smallest broader search.
- **Tests.** `bcpea.test.ts` (made-up pages in the register's markup, `fixtures/bcpea-*.html`), `search.test.ts`, `kyero.test.ts`, and in the app `liveSearch.test.ts`.

To run the live search locally (no Supabase needed):

```bash
npm run serve:listings          # the function on http://localhost:8000, signed-out access allowed
EXPO_PUBLIC_LIVE_LISTINGS=on EXPO_PUBLIC_LISTINGS_ENDPOINT=http://127.0.0.1:8000/ npx expo start --web
```

To deploy it:

```bash
npx supabase functions deploy listings-feed
```

Then build the app with `EXPO_PUBLIC_LIVE_LISTINGS=on` (and without `EXPO_PUBLIC_LISTINGS_ENDPOINT`), sign in, search, and open a listing's **Orijinal ilanı aç**.

**Legal review.** The register's notices are published by law and its `robots.txt` allows the notice pages, but this has not been reviewed by a lawyer. Before a public launch, have counsel confirm that showing notice facts (not personal data) with a link back is acceptable, and whether the Chamber wants to be asked.

Analyses started from a listing store a `listing_origin` (source, demo or live, listing id, link). See [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

### Example selection (four real listings, a fixed copy)

`src/features/listings/demo/sofiaReference.ts` holds four Sofia apartments in Malinova Dolina as Bulgarian Properties listed them on 5 December 2026 (AD91534BG and AD91533BG, two flats of Lux Building 9 on floors 3 and 2; AD89431BG, a top-floor flat with a roof terrace in Lux Building 6; AD89424BG, a two-bedroom flat). Price, area, floor, building, who pays the buyer's commission, facing and terrace are as the agency stated them; parking is "not stated" because the listings do not say. It is shown only in demo mode, which the user opens from the status line under the search ("Demo kayıtlarına geç"), and it is never presented as a live search.

- **Links.** Each listing keeps the address of its original page. The addresses follow the agency's URL pattern and could not be opened from the build environment (its network does not reach the site): check each one opens the right listing before showing the selection to anyone.
- **Photos.** One photo per listing (`assets/listings/bulgarian-properties/`), labelled as a floor plan, exterior or interior. They are the agency's photos, with its watermark, bundled for the private preview only. Showing them, or the listings, in a public release needs the agency's written permission; until then use the made-up listings or a licensed feed.
- **Why not more.** Copying more listings by hand would be the scraping this document rules out. Real coverage comes from a licensed feed (section 1).

### Made-up demo listings

The made-up listings below are no longer listed by the search; they stay readable by id for listings saved or analysed before, and as test data.

`src/features/listings/demo/sofia.ts` holds 24 made-up Sofia listings (source "PROPORA demo listings"). They have no photos and no link to an original listing, because no original exists. Their prices, sizes and neighbourhoods are realistic, but they do not describe real properties for sale. They are designed to test the filters: 7 match the pilot search (apartment, €100,000–€150,000, 1 or 2 bedrooms, parking), and the rest are close misses (no parking stated, over budget, three bedrooms, and so on).

`src/features/listings/demo/sofiaAgency.ts` adds 4 listings from a second made-up agency ("PROPORA demo agency"), to try how the same home listed by two agencies is handled. Three are the same homes as demo listings 002, 003 and 012, rounded a little differently and at a slightly different price; the app shows each of them once, at the lower price, and names the other source on the card ("ve 1 kaynakta daha") and on the listing. The fourth is a different flat in Mladost 1 that looks alike (another floor) and stays separate.

**Same home, several sources.** `src/features/listings/dedupe.ts` merges two listings only when the evidence agrees: different sources; same market, type, currency and bedrooms; floor area within 2 % (at least 1 m²); price within 5 %; same neighbourhood or within 150 m; and the same floor, number of floors and year wherever both listings state them. The cheapest copy is kept, and the card keeps a link to every other source's original listing ("*Source* ilanını aç"). Two listings from one source are never merged: on 6 December two register notices in Sofia had the same district, floor, area and starting price but different room counts, and both stay, because the evidence disagrees. The two Lux Building 9 flats on floors 2 and 3 stay separate even when two sources list them (regression test in `dedupe.test.ts`). With a live feed this applies across agencies in the same way. Demo listings are always labelled "Örnek" / "Demo" and never mixed with live ones.

### Demo rentals

`src/features/listings/demo/sofiaRentals.ts` holds made-up Sofia flats for rent (no links), used to try rent estimates. Each is an **asking** rent, not a rent a tenant agreed to pay. The evidence is deliberately uneven: some neighbourhoods have three or more comparables (an estimate is shown), some have fewer (the app says what is missing and asks for the user's own rent), some have none.

### Metro stations

Ranking by distance to the metro uses station coordinates from the public GTFS data of the Sofia Urban Mobility Centre / Sofia Municipality (CC BY 4.0, commercial use allowed with attribution, shown in the app). Distances are straight-line, not walking distance. Three stations whose coordinates could not be confirmed are left out; the app says when that may overstate a distance. Refresh from the official GTFS before a live launch. File: `src/features/listings/metro/sofia.ts`.

## 2. Exchange rates

Today every rate is entered by the user, with the date it applies to, and is labelled with source `user`. Amounts in a currency without a rate are left out of totals and flagged, never converted with a guessed rate.

A rate provider is a later step. Before one is chosen, check:

- That its terms allow use in a commercial app, and what attribution is required.
- Whether it gives the rate date and the time it was retrieved, which the app records.
- How often it updates, and its cost.

Free central-bank reference rates (for example the European Central Bank's daily euro reference rates) are a likely first candidate, called from a scheduled Edge Function. Their terms must still be read before use. User-entered rates will stay possible as a manual override.
