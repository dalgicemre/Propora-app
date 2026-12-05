# Product requirements

This document turns the founder's master brief into a scope the team can build and check against. For each part of the brief it records what is built today, what is partly built and what is still open. It is kept in step with the code: when a requirement changes status, this file changes in the same commit.

Status words used below:

| Status | Meaning |
| --- | --- |
| **Done** | Works end to end in the app and has automated tests where it involves numbers or data access. Not yet tested on physical devices or against live services (see [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)). |
| **Partial** | Some of the requirement works; the missing part is named. |
| **Open** | Not built yet. Planned in [ROADMAP.md](ROADMAP.md). |
| **Later phase** | Belongs to Phase 2 or 3. Not built on purpose, and not sold. |

## 1. Product

**PROPORA** (working name, pending trademark clearance) is a global real estate intelligence app for iOS, Android and the web. Tagline: *Invest Beyond Borders.*

It serves the whole investment lifecycle (Discover → Analyze → Compare → Purchase → Manage → Grow) and is useful to people who do not own property yet.

**Who it is for:** first-time buyers, individual and international investors, residential landlords, owners of small and medium portfolios, agents and consultants, and high-net-worth individuals with assets abroad.

**Business model:** recurring subscriptions through the App Store and Google Play, with low running costs and little manual operation. See [MONETIZATION.md](MONETIZATION.md).

**Principles that never change:**

- Figures come from a deterministic, documented and tested finance engine ([FINANCIAL_FORMULAS.md](FINANCIAL_FORMULAS.md)), never from generative AI.
- No invented market data. Sample data is labelled as sample everywhere.
- Facts, estimates and assumptions are labelled. Asking, offer, agreed and transaction prices are kept apart.
- Nothing is presented as a guaranteed return or a guaranteed opportunity.
- Users keep access to their own data whatever their plan.

## 2. MVP scope (Phase 1)

The first commercial release contains: onboarding, accounts, the dashboard, the investment analyzer with mortgage and scenario projections, comparison, saved opportunities with a pipeline, portfolio management, rental tracking, multiple currencies, PDF reports, the FREE and INVESTOR plans, security, and automated tests.

It does **not** contain any AI feature, market data, opportunity matching or business accounts. Those are Phase 2 and 3 ([ROADMAP.md](ROADMAP.md)).

Added at the founder's request (December 2026): **property search** for one pilot market, Sofia. Selecting a market in Discover opens a list of properties for sale with filters, and any listing can be analysed without retyping its price. No licensed listing source is connected yet, so the search runs on clearly labelled demo listings ([DATA_PROVIDERS.md](DATA_PROVIDERS.md)).

## 3. Requirements and status

Section numbers refer to the master brief.

### §3 Brand and white-label configuration

| Requirement | Status | Notes |
| --- | --- | --- |
| Name, tagline, description, colours, typography, domain, support and privacy email, legal entity, slogans changeable without refactoring | Done | `src/brand/brand.json`; see [BRANDING.md](BRANDING.md). Translations use `{{appName}}`, and a test fails if the name is hard-coded. |
| Logo and app icon | Partial | Configurable, but the image files are still the Expo template images. Real artwork is needed. |
| Bundle identifiers and product IDs configurable until release | Done | `brand.json` → `identifiers`, `subscriptions`. Placeholders until decided ([RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md)). |

### §6 Technology stack

| Requirement | Status | Notes |
| --- | --- | --- |
| Expo (SDK 58), Expo Router, strict TypeScript, development builds, EAS Build and Submit | Done | `eas.json` has development, preview and production profiles. No build has been run on EAS yet (needs the founder's Expo account). |
| Supabase: PostgreSQL, Auth, RLS, Storage, Edge Functions | Done | Code and migrations are ready; no Supabase project is connected yet. |
| Scheduled server-side jobs | Open | Not needed until reminders and rate fetching exist. |
| TanStack Query and Zustand | Done | |
| Decimal finance engine with independent tests | Done | `src/lib/finance`, decimal.js. |
| RevenueCat with Apple and Google billing, server-side entitlement checks | Done in code | Not tested against the stores; needs store products and sandbox testing. |
| Sentry, privacy-conscious analytics | Done in code | Both inactive until keys are set. Analytics is opt-in. |
| Structured application logs | Partial | Errors go to Sentry; there is no separate log pipeline. |
| Unit, integration, component and end-to-end tests, GitHub Actions | Done | End-to-end Maestro flows are written but have not been run on a simulator in this environment. See [TEST_PLAN.md](TEST_PLAN.md). |

### §7 UI and UX

| Requirement | Status | Notes |
| --- | --- | --- |
| Brand colours, light and dark mode, design tokens, premium typography | Done | [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). |
| Charts and financial visualisations | Done | Line, bar and donut charts with a colour-blind-checked series order. |
| Accessibility: contrast, screen reader labels, dynamic font sizes | Done in code | Contrast is tested automatically. VoiceOver and TalkBack have not been tested on devices. |
| Empty states, skeleton loading, helpful errors, safe areas | Done | |
| Smooth, purposeful animations | Partial | Only system transitions and small touches. |
| Licensed property imagery | Open | No imagery is used. Users can add their own photos to a property. |

### §8 Navigation

| Requirement | Status | Notes |
| --- | --- | --- |
| Five tabs: Home, Discover, Analyze, Portfolio, Profile | Done | Native tabs on iOS and Android, a matching tab bar on the web. |
| Saved opportunities, comparison, calculators, reports, rental management, notifications, settings, subscription, help, privacy and security | Done | All are screens in `src/app/`. |

### §9 Onboarding and accounts

| Requirement | Status | Notes |
| --- | --- | --- |
| All eleven onboarding questions, all optional | Done | Language offers English and Turkish only (see §17). |
| Answers personalise the dashboard and tools | Done | Reporting currency, target countries, property types and expected yield are used. |
| Calculator before an account | Done | The whole app works as a guest; an account adds sync. |
| Email authentication | Done in code | Needs a Supabase project. |
| Social login with Apple's requirements | Done in code | Sign in with Apple on iOS. Google sign-in is not offered. |

### §10 Home dashboard

| Requirement | Status | Notes |
| --- | --- | --- |
| Widgets for users without property (calculator, recent analyses, saved opportunities, goals, learning, shortcuts) | Done | |
| Widgets for owners (value, cost, debt, equity, rent, cash flow, NOI, yields, occupancy, upcoming items, value history, allocation by country and currency) | Done | "Upcoming expenses" covers loan payments and document expiry; recurring expenses do not exist yet. |
| Customisable widgets | Done | Settings → Dashboard widgets. |
| Only real records or labelled sample data | Done | |

### §11 Investment analyzer

| Requirement | Status | Notes |
| --- | --- | --- |
| All property types, all listed inputs | Done | Size is entered in m² only (see §17). |
| Costs as fixed amounts or percentages; reusable cost templates | Done | |
| Facts vs estimates vs assumptions; price kinds | Done | Every input carries a provenance label (confirmed, from listing, estimate, assumption); data quality is scored and explained. |
| Start an analysis from a listing | Done | Price, currency, location and area are filled in and labelled "From listing". The user is asked only for rent and, optionally, running and purchase costs, labelled "Estimate". The saved analysis keeps a link to the listing. |

### §12 Financial calculation engine

| Requirement | Status | Notes |
| --- | --- | --- |
| Every listed metric, mortgage formula, zero-interest loans, IRR with explicit cash flows, unavailable results when undefined | Done | [FINANCIAL_FORMULAS.md](FINANCIAL_FORMULAS.md). |
| Pessimistic, base and optimistic scenarios; 1, 5, 10, 20 and 30-year projections | Done | |
| Nominal, inflation-adjusted and currency-adjusted returns | Done | |
| Tests for zero values, negative cash flow, high vacancy, missing values, zero interest, currencies, irregular flows, extreme inputs | Done | The worked example in the formulas document is itself a test. |
| Independent review of the formulas | Open | Needs a qualified person outside the project ([RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md)). |

### §13 Comparison

| Requirement | Status | Notes |
| --- | --- | --- |
| Side-by-side comparison on the listed criteria, user priorities, documented weighting, data-quality indicators, no arbitrary risk scores | Done | Weighting is documented in [FINANCIAL_FORMULAS.md](FINANCIAL_FORMULAS.md). |
| Downloadable comparison report | Open | PDF reports exist for a single analysis and the portfolio only. |

### §14 Portfolio

| Requirement | Status | Notes |
| --- | --- | --- |
| Property name, type, location, photos, purchase date and price, ownership share, mortgage, rent, documents, notes, agent contact | Done | Mortgage details are stored with the property, not in a separate table. |
| Valuation history that is never overwritten | Done | Append-only in the database. |
| Rental history, expenses, renovation history, insurance policies | Partial | One income and expense ledger per property with categories (renovation and insurance included), and documents with expiry dates. There is no dedicated renovation log or insurance policy record. |
| Totals in one reporting currency on an ownership basis | Done | Uses the user's dated exchange rates; amounts without a rate are left out and flagged. |

### §15 Rental management

| Requirement | Status | Notes |
| --- | --- | --- |
| Expected vs received rent | Partial | The Rentals screen shows this month's expected rent per let property against the rent income recorded. |
| Expense categories, maintenance costs | Done | Ledger categories. |
| Tenant records, leases with start and end dates, recurring schedules, partial and outstanding payments, security deposits kept apart from income | Open | Needs the `tenants`, `leases`, `rental_schedules` and `rental_payments` tables ([DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)). Tenant data will be kept to a minimum. |
| Rent, renewal and rent-increase reminders | Partial | Rent days, loan payments and document expiry appear in the in-app Notifications list. No push notifications or lease-based reminders. |
| Monthly and annual income statements | Open | |
| No payment processing; no legal or eviction advice | Done | Nothing of the kind exists, by design. |

### §16 Saved opportunities and CRM

| Requirement | Status | Notes |
| --- | --- | --- |
| Nine pipeline stages | Done | Discovered, Under review, Contacted agent, Viewing scheduled, Negotiating, Offer submitted, Due diligence, Purchased, Rejected. |
| Save listings with notes and listing URL | Done | |
| Convert a purchased opportunity into a portfolio property without re-entering it | Done | "Mark as purchased" on the analysis. |
| Attach screenshots, track price changes, record offers, follow-up reminders | Open | |
| Works without listing integrations | Done | Everything works without a listing source. Listings found in Discover can be analysed, saved and compared like any other analysis. |

### §17 Internationalisation

| Requirement | Status | Notes |
| --- | --- | --- |
| English and Turkish | Done | Turkish needs review by a native speaker ([RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md)). |
| German | Open | The type system already demands every key in every language, so adding it is translation work. |
| Architecture ready for Spanish, French, Arabic, Bulgarian, Portuguese, Italian | Done | Typed translation keys; a test checks that every language has every key. |
| Right-to-left layouts | Partial | Layouts mostly use symmetric spacing and flex rows, which React Native mirrors in right-to-left mode, but right-to-left has not been switched on or tested. |
| USD, EUR, GBP, TRY, AED, CHF, CAD, AUD | Done | And 30 more. |
| Original currency and amount kept on every record | Done | |
| Exchange rates with source and rate date | Done | Rates carry a source (`user` or a named provider) and the date they apply to. |
| Retrieval timestamp; external rate provider | Open | All rates are entered by the user today. A provider needs usage rights and a decision ([DATA_PROVIDERS.md](DATA_PROVIDERS.md)). |
| Manual overrides; stale and missing rates shown, never invented | Done | Rates older than 30 days are marked stale. |
| Separate appreciation from currency effects | Partial | The analyzer separates currency-adjusted returns. The portfolio does not yet split a value change into appreciation and currency translation. |
| Local number, date and decimal formats | Done | `Intl` formatting by locale. |
| Square metres and square feet | Open | Areas are entered and shown in m² only. |
| No hard-coded tax or legal assumptions | Done | All taxes and fees are user inputs or the user's own templates. |

### Property search (founder request, December 2026)

| Requirement | Status | Notes |
| --- | --- | --- |
| Selecting a market in Discover opens a searchable list of properties for sale | Done | Sofia is the only market. Countries without a market offer manual analysis instead. |
| Filters: city, price range, currency, property type, bedrooms, parking | Done | Prices in another currency are converted with the user's own rates; a missing rate is shown, never guessed. |
| Plain-language search that shows the filters it understood | Done | English, Turkish and Bulgarian keywords. The understood filters are listed and set in the filter fields, where the user can change them. |
| Results show price, currency, neighbourhood, area, photo when available, source and a link to the original | Done | Demo listings have no photo and no original link, and say so. |
| "Parking required" shows only listings that confirm parking | Done | A listing that does not mention parking is excluded. |
| "Analyze investment" prefills the analysis and asks only for missing inputs | Done | See §11. |
| Save and compare with another listing | Done | "Compare with another property" on a saved analysis. |
| One real data source for the pilot market | Open | No source allows in-app display without a commercial agreement. What is needed is in [DATA_PROVIDERS.md](DATA_PROVIDERS.md). |
| Demo listings clearly labelled and kept apart from live results | Done | Separate Demo and Live modes; "Demo listing" label on every card, the listing page, the analysis and the saved analysis. |

### §18–21 AI scanner, market explorer, opportunity radar, AI assistant

**Later phase.** Not built and not mentioned in the app or on the paywall. The property search above is a first, narrow step towards the market explorer (§19); market statistics are not built. When these features are started, they go behind a feature flag, and the flag mechanism itself does not exist yet. See [ROADMAP.md](ROADMAP.md) and [DATA_PROVIDERS.md](DATA_PROVIDERS.md).

### §22 Reports

| Requirement | Status | Notes |
| --- | --- | --- |
| Single analysis and portfolio PDF reports with brand, metrics, assumptions, date and disclaimers | Done | Investor plan. Shared with the system share sheet. |
| Charts inside the PDF | Open | The PDFs contain tables only. |
| Comparison, annual rental income, cash-flow projection and amortisation reports | Open | |
| CSV export | Open | |
| User data export without a paid plan | Done | Privacy and security → Export my data (JSON), on every plan. |

### §23 Subscriptions

See [MONETIZATION.md](MONETIZATION.md) for the plan contents and how purchases flow.

| Requirement | Status | Notes |
| --- | --- | --- |
| Only FREE and INVESTOR at launch | Done | |
| Free: calculator, one property, three saved opportunities | Done | `src/features/subscription/plan.ts`. |
| Store-derived prices, paywall with renewal terms, restore, manage subscription, cancellation guidance | Done in code | Not tested against real stores. |
| Expiry, billing retry and grace period | Done in code | The server counts an entitlement as active until its expiry or grace-period end. |
| Webhook verification, idempotency, server-side entitlements, cross-device sync | Done in code | |
| Data kept after expiry and still viewable, exportable and deletable | Done | Limits only stop adding new items; documents stay viewable. |
| Cloud sync as an Investor feature | Open decision | Today any signed-in user syncs. The founder should decide (see [MONETIZATION.md](MONETIZATION.md)). |
| No ads, no manipulative paywall | Done | |

### §24 Database

**Partial.** Migrations, foreign keys, indexes, exact money types, `timestamptz`, RLS and storage policies exist, and 30 automated checks cover cross-user access and data rules. The table layout is simpler than the target list (for example, leases and tenants do not exist yet). [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) maps every target table to what exists. Development seed data is generated in the app (labelled sample data), not stored in the database.

### §25 Security and privacy

Detailed in [SECURITY.md](SECURITY.md).

| Requirement | Status | Notes |
| --- | --- | --- |
| Secure auth and session storage, RLS, private documents, short-lived signed URLs (5 minutes), server-side validation, webhook verification, idempotency, no secrets in the app | Done | |
| User A cannot reach User B's records, files or paid resources | Done | Automated database checks. |
| Rate limiting and API abuse prevention | Partial | Supabase Auth has its own limits. The analytics table accepts inserts from anyone with the public key, size-limited but not rate-limited. |
| Personal-data redaction in logs | Done | Crash reports drop user, request, console and touch data, and strip query strings. |
| Dependency security scanning | Done | `npm audit` runs in CI and fails on high or critical issues. |
| Backup and recovery documentation | Partial | Listed in the security checklist. No restore procedure has been rehearsed. |
| Privacy settings, account deletion, data export, third-party disclosures | Done | |
| Retention policy | Open | Needs a decision and the privacy policy text. |
| Notification consent | Open | Not needed yet: the app sends no push notifications. |
| External AI processing disclosure | Not applicable yet | No AI is used. |
| GDPR and KVKK review | Open | The app supports export and deletion, but nothing has been reviewed by a lawyer. No compliance is claimed. |

### §26 Performance and reliability

| Requirement | Status | Notes |
| --- | --- | --- |
| Lazy loading, query caching, retries, offline calculators, secure local persistence, local calculations | Done | |
| Paginated lists | Open | Lists load all of a user's records, which is fine for hundreds of records but not thousands. |
| Optimised images | Partial | Photos are re-encoded at 80% quality when picked; there is no thumbnail service. |
| Explicit handling of sync failures | Done | Guest-to-account upload resumes without losses or duplicates. |

### §27 Analytics and retention

| Requirement | Status | Notes |
| --- | --- | --- |
| Opt-in, privacy-conscious events | Done | No amounts, addresses or account ids. |
| Events for first analysis, first saved opportunity, subscription expired | Partial | Analysis, save, property, comparison, paywall, purchase and report events exist; "first" is derived in analysis, and expiry is in the server's entitlement table, not an event. |
| Dashboards (activation, retention, conversion, churn, MRR, LTV, CAC) | Open | RevenueCat provides the revenue charts; the rest needs a query or BI tool. |
| Retention features (monthly summaries, reminders, follow-ups, reviews) | Open | Need push notifications and consent controls. |

### §28 Project structure

**Done**, with names adapted to Expo Router's `src/app/` convention. See [ARCHITECTURE.md](ARCHITECTURE.md).

### §29 Store readiness

**Partial.** EAS profiles, environments, deep links, permissions, account deletion and subscription disclosures are in place. Artwork, legal texts, store listings, a public account-deletion page, review notes and sandbox testing are open. The full list is [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md). Nothing is published without the founder's approval.

### §33 Acceptance criteria for a commercial MVP

| Criterion | Status |
| --- | --- |
| Core flows work on iOS and Android | Not verified: no device or simulator test yet. The web build was tested in an emulated iPhone browser. |
| Formulas pass tests and independent review | Tests pass; review open. |
| Create, save, edit and compare analyses | Done |
| Portfolio values reconcile with property records | Done (tested) |
| Multi-currency results are reproducible | Done (tested) |
| Rental records are accurate | Partial: ledger only; leases and payments open. |
| PDF reports contain correct data | Built from the same engine results; not reviewed by a person yet. |
| Purchases and restore pass sandbox testing | Open |
| Cross-user access blocked | Done (tested) |
| Account deletion works | Done in code and database tests; not run against a live project. |
| No production secrets in the bundle | Done |
| No demo data presented as real | Done |
| Loading, empty, offline and error states | Done |
| Store readiness checks | Open |
| Known limitations documented | Done: [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) |
