# PROPORA

**Invest Beyond Borders.** A global real estate intelligence app for iOS, Android and the web.

PROPORA helps people analyse a property before they buy, compare opportunities by their own priorities, and track the properties they own across countries and currencies. All calculations are done by a deterministic, tested finance engine. No AI is used for any figure, and no market data is invented.

> **Status:** pre-release. The app runs fully offline as a guest. Accounts, cloud sync, subscriptions and crash reporting switch on once their keys are added. See [docs/SETUP.md](docs/SETUP.md).

## What is in this repository

| Area | Where | Notes |
| --- | --- | --- |
| Mobile and web app | `src/` | Expo SDK 58, Expo Router, TypeScript (strict) |
| Finance engine | `src/lib/finance/` | Decimal arithmetic; every formula in [docs/FINANCIAL_FORMULAS.md](docs/FINANCIAL_FORMULAS.md) |
| Database, security rules, file storage | `supabase/migrations/` | PostgreSQL with Row Level Security |
| Server functions | `supabase/functions/` | Subscription verification, account deletion |
| Brand (white-label) | `src/brand/brand.json` | Name, colours, identifiers, links. See [docs/BRANDING.md](docs/BRANDING.md) |
| End-to-end tests | `.maestro/` | Maestro flows for the main journeys |
| Continuous integration | `.github/workflows/ci.yml` | Runs on pull requests and on pushes to `main` |

## Quick start (developers)

Requirements: Node.js 22, npm, and a phone with a development build, or an iOS simulator / Android emulator.

```bash
npm ci
cp .env.example .env.local     # optional: the app works without any keys
npx expo start
```

Native modules (purchases, Apple sign-in, Sentry) need a [development build](https://docs.expo.dev/develop/development-builds/introduction/), not Expo Go:

```bash
npx eas-cli@latest build --profile development --platform ios
```

## Checks

```bash
npm run typecheck      # TypeScript
npm run lint           # ESLint (expo lint)
npm test               # unit and component tests (Jest)
npm run test:db        # database migrations and Row Level Security
npm run test:functions # server functions (needs Deno)
maestro test .maestro  # end-to-end, against a running development build
```

All of these except Maestro run in CI.

## Documentation

- [docs/SETUP.md](docs/SETUP.md): step-by-step setup for the founder (accounts, keys, first build)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the app is put together
- [docs/FINANCIAL_FORMULAS.md](docs/FINANCIAL_FORMULAS.md): every calculation, with sources and a worked example
- [docs/SECURITY.md](docs/SECURITY.md): data protection, privacy and secrets
- [docs/RELEASE.md](docs/RELEASE.md): checklist before publishing to the App Store and Google Play
- [docs/BRANDING.md](docs/BRANDING.md): changing the name, colours, icons and identifiers

## Important product rules

These rules are enforced in code and tests, and should stay that way:

- Financial results come only from the documented formulas, never from generative AI.
- No live market data is shown unless it comes from a named, licensed provider. Sample data is always labelled.
- Nothing is presented as a guaranteed return or a guaranteed opportunity. There are no invented risk scores.
- Facts, estimates and assumptions are labelled. Asking, agreed and transaction prices are kept apart.
- Valuations are added to a history; earlier values are never overwritten.
- Exchange rates are only ones the user entered (with a date), never guessed.
