# Data providers

PROPORA shows outside data in two places: properties for sale (Discover → market search) and, later, exchange rates. This document records which sources were checked, which may be used, and what is needed before a real source is connected.

**Today no live data source is connected.** Property search runs on clearly labelled demo listings for Sofia. Exchange rates are entered by the user.

Rules that apply to every source (from §32 of the brief):

- Only sources that allow their data to be shown inside an app, in writing. No scraping, and no scraping service bought from someone else.
- No paid API or production service is connected without the founder's approval.
- API keys stay on the server, in a Supabase Edge Function secret. The app never contains them.
- Demo data is never shown as real. Demo and live results are separate modes, and a demo listing has a "Demo listing" label on every screen it appears on.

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

### How a live source is added (for developers)

1. Write a Supabase Edge Function that reads the source with the key from its secret, maps each listing to the `Listing` type in `src/features/listings/types.ts` (with `source.kind: 'live'`, a `url` to the original and `retrievedAt`), and returns it. Never send the key to the app.
2. Add a provider to `PROVIDERS.live` in `src/features/listings/providers.ts` that calls this function. The Live / Demo switch on the search screen then shows live results; demo listings never appear in live mode.
3. Map parking strictly: `garage` or `parking_space` only when the listing says so; otherwise `not_stated`.
4. If the source returns many listings, pass the filters to the function and add them to the query key in `useListingSearch`, so filtering happens on the server.
5. Add the source's attribution text to `listings.source` if it needs more than its name.
6. Add tests with a recorded sample of the feed, and run the Maestro flow `.maestro/05-listing-search.yaml`.

Analyses started from a listing store a `listing_origin` (source, demo or live, listing id, link). See [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

### Demo listings

`src/features/listings/demo/sofia.ts` holds 24 made-up Sofia listings (source "PROPORA demo listings"). They have no photos and no link to an original listing, because no original exists. Their prices, sizes and neighbourhoods are realistic, but they do not describe real properties for sale. They are designed to test the filters: 7 match the pilot search (apartment, €100,000–€150,000, 1 or 2 bedrooms, parking), and the rest are close misses (no parking stated, over budget, three bedrooms, and so on).

## 2. Exchange rates

Today every rate is entered by the user, with the date it applies to, and is labelled with source `user`. Amounts in a currency without a rate are left out of totals and flagged, never converted with a guessed rate.

A rate provider is a later step. Before one is chosen, check:

- That its terms allow use in a commercial app, and what attribution is required.
- Whether it gives the rate date and the time it was retrieved, which the app records.
- How often it updates, and its cost.

Free central-bank reference rates (for example the European Central Bank's daily euro reference rates) are a likely first candidate, called from a scheduled Edge Function. Their terms must still be read before use. User-entered rates will stay possible as a manual override.
