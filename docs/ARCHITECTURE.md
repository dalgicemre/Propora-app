# Architecture

PROPORA is one Expo app (iOS, Android, web) backed by Supabase. This document explains where things live and why, for developers joining the project.

## Layers

```
src/app/            Screens (Expo Router: every file is a route)
src/components/     Reusable UI: ui/ (design system), forms/, charts/, lists/, analysis/, common/
src/features/       Feature logic used by screens (analysis drafts, property forms, listings search, reports, sample data, plan limits)
src/data/           Data access: repositories, TanStack Query hooks, auth, subscriptions, guest → account sync
src/domain/         Domain types and portfolio maths built on the finance engine
src/lib/finance/    The finance engine (pure TypeScript, no React, no I/O)
src/lib/            Formatting, storage adapter, analytics, crash reporting
src/stores/         Zustand stores for settings and the onboarding profile (persisted on the device)
src/theme/          Colour tokens (light/dark), typography, spacing; contrast tests
src/i18n/           Translations (English, Turkish) with typed keys
src/brand/          White-label configuration (brand.json) and typed access
supabase/           Database migrations, Edge Functions, local config, RLS test
```

Code only depends downwards. `lib/finance` imports nothing from the app, so it can be tested in isolation and reused (for example in a future web report service).

## The finance engine (`src/lib/finance`)

- All money and rates are `Decimal` (decimal.js), never JavaScript floats. Rounding happens only for display.
- Inputs are validated with zod (`inputs.ts`). Invalid or missing values return error codes, not exceptions, and every screen shows them next to the field.
- Modules: acquisition costs, income and NOI, headline metrics, mortgages (amortisation), projections and exit, IRR/XIRR, scenarios, data quality, comparison scoring, and risk flags.
- Every formula is documented with its source in [FINANCIAL_FORMULAS.md](FINANCIAL_FORMULAS.md), and the worked example in that document is a test.
- Generative AI is never used to produce a number. If AI features are added later, they may only explain results the engine has already calculated.

## Data: guest first, account optional

`DataRepository` (`src/data/repository.ts`) has two implementations:

| | `localRepository` | `supabaseRepository` |
| --- | --- | --- |
| When | Guest, or no Supabase configured | Signed in |
| Storage | Zustand persisted to AsyncStorage; files in the app's document folder | PostgreSQL tables; files in the private `property-files` bucket |
| Isolation | The app sandbox | Row Level Security per user |

`useRepository()` picks the active one from the auth session. Screens never talk to storage directly; they use the TanStack Query hooks in `src/data/hooks.ts`. Query keys include the backend, the user id and the sample-data switch, so cached data from one account is never shown in another.

**Guest → account.** After sign-in, `migrateLocalData` (`src/data/sync.ts`) uploads guest properties with their valuations, transactions and documents, then analyses and cost templates. Each record is removed from the device only after it has been saved on the server, so an interrupted upload resumes without duplicates or losses. Tested in `src/data/__tests__/sync.test.ts`.

**Sample data** (`src/features/sample`) is merged into query results in memory only. It is never written to any storage, every sample record is labelled, and edits to sample records are rejected. Sample exchange rates are never applied to the user's own data.

**Listings** (`src/features/listings`) are properties for sale found in Discover. Providers are grouped by kind, `demo` or `live`, and a search runs in one kind only, so demo listings never appear among live results. Only a demo provider for Sofia exists today; a live provider must call a licensed source from an Edge Function ([DATA_PROVIDERS.md](DATA_PROVIDERS.md)). Filtering, currency conversion and the plain-language search parser are pure functions with tests. `toDraft.ts` turns a listing into an analysis draft with the price and area labelled "From listing" and the user's inputs labelled "Estimate"; the saved analysis keeps a `listingOrigin`.

**History, not overwrites.** Valuations and transactions are append-only. The database has no update policy for them; a wrong entry is deleted and re-entered.

## Currencies

Each property and analysis keeps its own currency. Totals in the reporting currency use exchange rates the user entered, each with a date (`exchange-rates.tsx`). The app does not fetch or invent rates. Without a rate, an amount is left out of the total, and the screen says so. Rates older than 30 days are marked as stale.

## Subscriptions

- `src/data/subscriptions.ts` wraps RevenueCat (`react-native-purchases`). The client unlocks Investor features right after purchase.
- The server keeps its own entitlement table, written only by the `revenuecat-webhook` Edge Function. The function treats each webhook as a trigger, fetches the subscriber from RevenueCat's REST API with the secret key, and stores the result. Clients can read their own entitlement but never write it.
- What is free and what the Investor plan adds is defined in one place: `src/features/subscription/plan.ts`.

## Navigation

Expo Router with typed routes. The root `_layout.tsx` sets up fonts, the theme, TanStack Query, auth, subscriptions and crash reporting, and declares the stack. `(tabs)/` holds Home, Discover, Analyze, Portfolio and Profile. Other screens (calculator, compare, saved, property, analysis, listings, reports, rentals, notifications, settings, subscription, help, privacy, learn) are stack routes.

Onboarding is shown once. Every question is optional, and the calculator works before sign-up.

## Design system

`src/theme/colors.ts` derives semantic tokens (background, surface, text, accent, positive, negative and so on) for light and dark mode from the five brand colours. Components use tokens only. `src/theme/__tests__/contrast.test.ts` checks WCAG AA contrast for every text/background pair, so a rebrand that breaks contrast fails CI.

Typography: Newsreader for display text, Inter for body text, both bundled via `@expo-google-fonts`. Font sizes respect the system text size.

## Testing

| Level | Tool | Where |
| --- | --- | --- |
| Finance engine, domain, features | Jest | `src/**/__tests__` |
| Components | React Native Testing Library | `src/components/__tests__` |
| Database and RLS | PGlite (Postgres in WebAssembly) | `supabase/tests/rls.check.mjs` |
| Edge Functions | Deno test | `supabase/functions/_shared/*.test.ts` |
| End-to-end | Maestro | `.maestro/` |

CI (`.github/workflows/ci.yml`) runs everything except Maestro, which needs a device or simulator.

## Builds and environments

`app.config.ts` builds the Expo config from `brand.json`. The `APP_VARIANT` variable (set by the profiles in `eas.json`) adds `.development` or `.preview` to the identifiers and the app name, so all three variants can be installed side by side. Environment variables are documented in `.env.example` and [SETUP.md](SETUP.md).
