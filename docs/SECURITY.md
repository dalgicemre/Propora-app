# Security and privacy

What PROPORA protects, how, and what still has to be done before launch.

## Data the app holds

| Data | Guest (no account) | Signed in |
| --- | --- | --- |
| Properties, valuations, transactions, analyses, cost templates | On the device only | Supabase PostgreSQL, readable only by the owner |
| Photos and documents | App's private folder on the device | Private storage bucket, owner-only folder |
| Onboarding answers and settings | On the device only | On the device; profile fields in the `profiles` table |
| Login session | — | Device keychain / keystore |
| Subscription status | RevenueCat | RevenueCat, plus a server copy written only by the server |

Guest data lives in the app's sandbox (AsyncStorage and the app's document folder). It is protected by the operating system and the device's encryption, but it is not separately encrypted by the app. Removing the app removes it.

## Database: Row Level Security

Every table in `public` has RLS enabled. The migrations in `supabase/migrations/` define:

- **Own rows only:** properties, analyses and cost templates are readable and writable only where `user_id = auth.uid()`.
- **Child records:** valuations, transactions and documents are checked through the parent property (`owns_property()`).
- **Append-only history:** valuations and transactions have no update policy. A value can be added or deleted, never silently changed.
- **Entitlements:** users can read their own subscription state. No client can insert or update it. Only the `revenuecat-webhook` function (service role) writes it.
- **Analytics events:** insert-only. No client, including the one that sent them, can read them back.
- **RevenueCat event log:** no client access.
- **Account deletion:** deleting the auth user cascades to every row.

`npm run test:db` applies the migrations to an in-process PostgreSQL and checks these rules with two users (24 checks), including that one user cannot read, change or delete another user's data, and cannot grant themselves a paid plan. It runs in CI.

## Files

- The `property-files` bucket is **private**, limited to 20 MB per file and to JPEG, PNG, HEIC, WebP and PDF.
- Storage policies only allow paths that start with the user's own id (`<user id>/<property id>/<file>`).
- Files are shown through **signed URLs that expire after 5 minutes**. There are no public links.

## Authentication

- Supabase Auth with email and password, magic links by email, and Sign in with Apple.
- Email links use **PKCE**: the one-time code can only be exchanged on the device that asked for it.
- The session is stored in the **iOS Keychain / Android Keystore** via `expo-secure-store`. Long sessions are split into chunks. On the web, the browser's storage is used.
- Tokens are refreshed only while the app is in the foreground.
- Before launch, configure custom SMTP, email rate limits and password rules in the Supabase dashboard (see [SETUP.md](SETUP.md)).

## Subscriptions

The app unlocks Investor features as soon as RevenueCat confirms a purchase on the device. Anything the server enforces relies on the server's own entitlement table, which is filled only after the webhook function asks RevenueCat's API directly. A modified app cannot unlock server-side features. The webhook checks its Authorization header with a constant-time comparison, and every event is processed idempotently.

`EXPO_PUBLIC_DEV_UNLOCK_PRO` works only in development builds (`__DEV__`). Store builds ignore it.

## Account deletion

**Profile → Privacy and security → Delete account** calls the `delete-account` Edge Function. It verifies the caller's token, deletes their files, deletes the RevenueCat customer if a secret key is configured, and deletes the auth user, which removes all their rows. Store subscriptions are billed by Apple or Google, so the app tells the user to cancel there first. Both stores require in-app account deletion.

## Analytics and crash reports

- **Product analytics is off by default** and only starts when the user turns it on in Settings. It is first-party (a Supabase table). Events come from a fixed list and carry no amounts, no free text, no location and no account id, only a random per-install id.
- **Crash reporting is on by default** and can be turned off in Settings. It only runs if a Sentry DSN is configured. Before sending, the app removes user and request details, drops console and touch breadcrumbs (which could contain typed amounts), and strips query strings from URLs. No screenshots or view hierarchies are attached. **The privacy policy must say that crash reporting is on by default, and for EU users, a lawyer should confirm whether it may be on by default or must be opt-in.**

## Secrets

| Secret | Where it lives | Never in |
| --- | --- | --- |
| Supabase service role key | Supabase (given to Edge Functions automatically) | The app, `.env.local`, Git |
| RevenueCat secret API key | `supabase secrets` | The app, Git |
| RevenueCat webhook auth value | `supabase secrets` and the RevenueCat dashboard | The app, Git |
| Sentry auth token | EAS secret | The app, Git |
| AI model API key (`ANTHROPIC_API_KEY`) | `supabase secrets` (used only by `search-assistant`) | The app, Git |
| Listings feed address and credentials (`LISTINGS_FEED_*`) | `supabase secrets` (used only by `listings-feed`) | The app, Git |

`EXPO_PUBLIC_*` values are compiled into the app and must only be public keys. `.env`, `.env.local` and `coverage/` are git-ignored.

## Voice and the search assistant

- The microphone is requested only when the user taps it on Discover, with the purpose shown in the system prompt. Speech is turned into text by the phone's (or browser's) own speech recognition; the app keeps no audio.
- The text appears in the input before anything else happens, so the user can correct it. With the AI assistant switched off, requests are read on the device and leave it only as the search they produce.
- With it switched on (`EXPO_PUBLIC_ASSISTANT_AI=on`), the text of a request, the current criteria, and the facts of the results on screen (position, neighbourhood, price, bedrooms, parking, metro distance) go to the `search-assistant` Edge Function and from there to the AI model provider. No account data, listing ids or links are sent. The function is for signed-in users only.
- The model can only call the app's actions; the app checks every call (on the server and again on the device) and writes every reply from its own data. Prices, links, rents and yields never come from the model.
- Analytics record how a request was made (typed, spoken, tapped), which reader handled it and which actions ran, never its words.
- Before launch: name the AI model provider as a processor in the privacy policy, and check its data-retention terms.

## Before launch

- [ ] Apply the migrations to the production project and run the RLS check against it.
- [ ] Turn on Supabase's leaked-password protection and set password rules.
- [ ] Set up custom SMTP and review email templates and rate limits.
- [ ] Restrict the Auth redirect URLs to the app's scheme and the real web domain.
- [ ] Review the Supabase Security Advisor in the dashboard and fix any warnings.
- [ ] Enable backups (Point-in-Time Recovery on a paid plan).
- [ ] Publish the privacy policy and terms, and fill in the App Store privacy labels and Google Play data safety form to match this document.
- [ ] Decide data residency (Supabase and Sentry regions) and record it in the privacy policy.

## Reporting a vulnerability

Send security reports to the privacy contact in `src/brand/brand.json` (`contact.privacyEmail`) until a dedicated security address exists.
