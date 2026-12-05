# Data providers

PROPORA shows outside data in two places: properties for sale (Discover → market search) and, later, exchange rates. This document records which sources were checked, which may be used, and what is needed before a real source is connected.

**Today no live data source is connected.** Property search runs on the *example selection*: four real Sofia listings copied once from Bulgarian Properties on 5 December 2026, labelled on every screen as a fixed copy that is not a live search ("Örnek seçki · canlı arama değil"). Each links to its original listing. The server side for a real source is built and tested (the `listings-feed` Edge Function, section 1), but it is not connected to a real feed: that needs a signed agreement with an agency. Exchange rates are entered by the user.

Rules that apply to every source (from §32 of the brief):

- Only sources that allow their data to be shown inside an app, in writing. No scraping, and no scraping service bought from someone else.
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

**Conclusion.** No source can show real Sofia listings in the app without a commercial agreement. The flow was therefore built and tested with demo listings, and the code is ready for a licensed source to be added.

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

### What is blocking real listings today

| | |
| --- | --- |
| **Provider** | BULGARIAN PROPERTIES (bulgarianproperties.com), or another Sofia agency with its own stock |
| **What is needed** | A written agreement that lets PROPORA show their listings in the app (the points under "What to ask for" above), and access to their property feed in **Kyero XML v3** format, the format many agencies already send to international portals. If they use another format, a developer adds a reader for it next to the Kyero one. |
| **Configuration** | Supabase secrets `LISTINGS_FEED_URL` and `LISTINGS_FEED_SOURCE_NAME` (required), `LISTINGS_FEED_USERNAME` / `LISTINGS_FEED_PASSWORD` (if the feed is protected), `LISTINGS_FEED_SOURCE_WEBSITE`, `LISTINGS_FEED_PHOTOS=allowed` (only if the agreement allows photos), `LISTINGS_FEED_REFRESH_SECONDS` (default 900). In the app: `EXPO_PUBLIC_LIVE_LISTINGS=on`. |
| **Verified with real listings?** | **No.** No feed is connected, so no real listing has been loaded, and no original listing link or real photo has been opened. The reader is tested with a made-up sample feed in the same format. In the discovery journey test of 5 December 2026, no live source returned listings: every result came from the labelled example selection. |

### The live source as built (for developers)

`supabase/functions/listings-feed/` reads the agency feed on the server and returns listings for sale and monthly rentals:

- **Every live listing has** the source's name, an `https` link to the original listing, the asking price, the currency, and `retrievedAt` (when the feed was read). A property missing any of these is left out, and the answer counts how many were left out and why (`excluded`).
- **Unknown stays unknown.** Parking is `not_stated` unless a feature names a garage or parking space (or says there is none). Coordinates more than 30 km from the centre of Sofia are dropped, so no metro distance is shown for them. Kyero's `<date>` is the last update, so it is not shown as a listing date. Size, bedrooms and neighbourhood are left empty when the feed leaves them out.
- **Rent evidence.** Properties with `price_freq` `month` become rentals: asking rents with their link and retrieval date. Live rents are only ever compared with live listings.
- **Access.** Signed-in users only, so the licensed feed is not open to anyone who has the app's public key. The feed is read at most once per refresh interval per server instance.
- **App side.** `src/features/listings/providers.ts` calls the function when `EXPO_PUBLIC_LIVE_LISTINGS=on`. If the source fails, the search screen and the assistant say why ("not set up", "sign in", "did not answer", "could not be read") and show nothing in place of the live listings: demo listings never fill in for live ones.
- **Tests.** `supabase/functions/listings-feed/kyero.test.ts` with `fixtures/kyero-sample.xml` (made-up properties).

To switch it on once the agreement is signed:

```bash
npx supabase secrets set LISTINGS_FEED_URL="https://…" LISTINGS_FEED_SOURCE_NAME="BULGARIAN PROPERTIES"
npx supabase secrets set LISTINGS_FEED_USERNAME="…" LISTINGS_FEED_PASSWORD="…"   # only if the feed is protected
npx supabase functions deploy listings-feed
```

Then set `EXPO_PUBLIC_LIVE_LISTINGS=on`, sign in, choose **Live listings** in the search, and check that a listing's **Open original listing** opens the agency's page. Only then can the live integration be called verified.

Analyses started from a listing store a `listing_origin` (source, demo or live, listing id, link). See [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

### Example selection (four real listings, a fixed copy)

`src/features/listings/demo/sofiaReference.ts` holds four Sofia apartments in Malinova Dolina as Bulgarian Properties listed them on 5 December 2026 (AD91534BG and AD91533BG, two flats of Lux Building 9 on floors 3 and 2; AD89431BG, a top-floor flat with a roof terrace in Lux Building 6; AD89424BG, a two-bedroom flat). Price, area, floor, building, who pays the buyer's commission, facing and terrace are as the agency stated them; parking is "not stated" because the listings do not say. It is the search's data when no live source is connected, and it is never presented as a live search.

- **Links.** Each listing keeps the address of its original page. The addresses follow the agency's URL pattern and could not be opened from the build environment (its network does not reach the site): check each one opens the right listing before showing the selection to anyone.
- **Photos.** One photo per listing (`assets/listings/bulgarian-properties/`), labelled as a floor plan, exterior or interior. They are the agency's photos, with its watermark, bundled for the private preview only. Showing them, or the listings, in a public release needs the agency's written permission; until then use the made-up listings or a licensed feed.
- **Why not more.** Copying more listings by hand would be the scraping this document rules out. Real coverage comes from a licensed feed (section 1).

### Made-up demo listings

The made-up listings below are no longer listed by the search; they stay readable by id for listings saved or analysed before, and as test data.

`src/features/listings/demo/sofia.ts` holds 24 made-up Sofia listings (source "PROPORA demo listings"). They have no photos and no link to an original listing, because no original exists. Their prices, sizes and neighbourhoods are realistic, but they do not describe real properties for sale. They are designed to test the filters: 7 match the pilot search (apartment, €100,000–€150,000, 1 or 2 bedrooms, parking), and the rest are close misses (no parking stated, over budget, three bedrooms, and so on).

`src/features/listings/demo/sofiaAgency.ts` adds 4 listings from a second made-up agency ("PROPORA demo agency"), to try how the same home listed by two agencies is handled. Three are the same homes as demo listings 002, 003 and 012, rounded a little differently and at a slightly different price; the app shows each of them once, at the lower price, and names the other source on the card ("ve 1 kaynakta daha") and on the listing. The fourth is a different flat in Mladost 1 that looks alike (another floor) and stays separate.

**Same home, several sources.** `src/features/listings/dedupe.ts` merges two listings only when the evidence agrees: different sources; same market, type, currency and bedrooms; floor area within 2 % (at least 1 m²); price within 5 %; same neighbourhood or within 150 m; and the same floor, number of floors and year wherever both listings state them. The cheapest copy is kept; the others stay reachable through their own links. With a live feed this applies across agencies in the same way. Demo listings are always labelled "Örnek" / "Demo" and never mixed with live ones.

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
