# Setting up PROPORA: a guide for the founder

This guide is for a non-developer. It explains which accounts PROPORA needs, what each one is for, and which values to copy where. A developer can do the technical steps with you; the decisions and the accounts should be in the company's name.

You can do the steps in any order. **The app already works without any of them**: as a guest, all data stays on the phone. Each service adds one capability.

| Service | What it adds | Cost (check current pricing) |
| --- | --- | --- |
| Expo / EAS | Builds the iOS and Android apps in the cloud, sends updates | Free tier, paid plans for more builds |
| Apple Developer Program | Publishing on the App Store, Sign in with Apple | Yearly fee |
| Google Play Console | Publishing on Google Play | One-time fee |
| Supabase | Accounts, cloud backup of user data, file storage | Free tier, paid plans for production |
| RevenueCat | Subscriptions (the Investor plan) on both stores | Free up to a revenue threshold |
| Sentry | Crash reports | Free tier |

> Use a shared company email address (for example `tech@yourcompany.com`) for every account, and turn on two-factor authentication everywhere. Keep passwords in a password manager, never in a document or chat.

---

## 1. Decide the final identifiers (do this first)

Before the first store upload you must choose:

1. **App name** shown under the icon (now `PROPORA`).
2. **Bundle identifier / package name**, for example `com.yourcompany.propora`. This is permanent: once an app is published, it **cannot be changed**. It should use a domain your company owns.
3. **Subscription product IDs**, for example `propora_pro_monthly` and `propora_pro_annual`. These are also permanent in the stores.

Where to put them: `src/brand/brand.json` (`identifiers`) for the app, and the product IDs in App Store Connect, Google Play Console and RevenueCat (section 5). Details in [BRANDING.md](BRANDING.md).

Also confirm with a lawyer: the company name for `legal.entityName`, a trademark search for the name "PROPORA" in your target countries, and the terms of use and privacy policy texts (see [RELEASE.md](RELEASE.md)).

---

## 2. Expo account (builds)

1. Create an account at <https://expo.dev> and create an **organization** for the company.
2. A developer runs `npx eas-cli@latest init` in the project. This creates the project on Expo and prints a **project ID**.
3. Save that ID as `EAS_PROJECT_ID` (see "Where keys go" below).

## 3. Apple and Google developer accounts

**Apple:** enrol the company at <https://developer.apple.com/programs/>. You need a D-U-N-S number for the company. Enrolment can take several days.

**Google:** create a developer account at <https://play.google.com/console> as an organization. Google verifies the organization and, for new personal accounts, requires a closed test before production. Read the current requirements when you sign up.

EAS can create the signing certificates for you during the first build. Let it manage them.

## 4. Supabase (accounts and cloud data)

1. Create an organization and a project at <https://supabase.com>. Pick the region closest to most of your users. For EU users, choose an EU region.
2. In **Project Settings → API**, copy:
   - **Project URL** → `EXPO_PUBLIC_SUPABASE_URL`
   - **anon public key** → `EXPO_PUBLIC_SUPABASE_ANON_KEY` (safe to ship in the app; the security rules protect the data)
   - The **service_role key** is secret. Never put it in the app or in `.env.local`. Supabase gives it to the server functions automatically.
3. A developer applies the database structure and security rules:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   npx supabase functions deploy revenuecat-webhook --no-verify-jwt
   npx supabase functions deploy delete-account
   npx supabase functions deploy search-assistant
   npx supabase functions deploy listings-feed
   ```
   The last two power property search on Discover. They answer "not configured" until their secrets are set (see [ASSISTANT.md](ASSISTANT.md) and [DATA_PROVIDERS.md](DATA_PROVIDERS.md)), and the app then keeps working with on-device reading and demo listings.
4. In **Authentication → URL Configuration**, add `propora://auth-callback` to the redirect URLs (use your own scheme if you changed it in `brand.json`).
5. In **Authentication → Providers → Apple**, enable Sign in with Apple. Enter your app's bundle identifier as an authorized client ID. Follow the Supabase guide for native Apple sign-in.
6. In **Authentication → Emails**, set up a custom SMTP sender (your own domain) before launch. The built-in sender is only for testing and is heavily rate-limited.

## 5. RevenueCat (subscriptions)

1. Create the subscription products in **App Store Connect** (Subscriptions) and **Google Play Console** (Monetize → Subscriptions). Use the product IDs you chose in step 1. Prices and free trials are set there, per country.
2. Create a project at <https://www.revenuecat.com>. Add an iOS app and an Android app, and connect them to the stores following RevenueCat's instructions (App Store Connect API key, Google service account).
3. Create an **entitlement** with the identifier `investor` and attach both products to it.
4. Create an **offering** with the identifier `default`. Add the monthly and annual products as packages (the `$rc_monthly` and `$rc_annual` package types).
5. Copy the **public app-specific API keys** → `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`.
6. Server-side verification (so a modified app can never unlock the Investor plan on the server):
   - Create a **secret API key** in RevenueCat.
   - Add a **webhook** pointing to `https://<project-ref>.supabase.co/functions/v1/revenuecat-webhook`, and set an Authorization header value of your choice (a long random string).
   - Give both to Supabase:
     ```bash
     npx supabase secrets set REVENUECAT_SECRET_API_KEY=sk_... REVENUECAT_WEBHOOK_AUTH="Bearer <your random string>"
     ```
   - Send a test event from the RevenueCat dashboard. It should be answered with `200`.

The identifiers `investor` and `default` are set in `src/brand/brand.json` (`subscriptions`). Change them there if you use different ones.

## 6. Sentry (crash reports)

1. Create an organization and a **React Native** project at <https://sentry.io>. Choose the EU data region if most users are in Europe.
2. Copy the **DSN** → `EXPO_PUBLIC_SENTRY_DSN`. Set `SENTRY_ORG` and `SENTRY_PROJECT` to the organization and project slugs.
3. Create an auth token for uploading source maps and store it **only** as an EAS secret named `SENTRY_AUTH_TOKEN`.

Crash reports never include property figures or personal details, and users can turn them off in Settings.

---

## Where keys go

There are three places. Never put a secret in the code or commit it to Git.

| Value | Local development | Cloud builds (EAS) | Supabase |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_*` (public keys) | `.env.local` | EAS environment variables | — |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `EAS_PROJECT_ID` | `.env.local` | EAS environment variables | — |
| `SENTRY_AUTH_TOKEN` | not needed | EAS secret | — |
| `REVENUECAT_SECRET_API_KEY`, `REVENUECAT_WEBHOOK_AUTH` | — | — | `supabase secrets set` |
| `ANTHROPIC_API_KEY` (AI search assistant) | — | — | `supabase secrets set` |
| `LISTINGS_FEED_URL`, `LISTINGS_FEED_SOURCE_NAME`, `LISTINGS_FEED_USERNAME`, `LISTINGS_FEED_PASSWORD` and the other `LISTINGS_FEED_*` settings | — | — | `supabase secrets set` |
| `EXPO_PUBLIC_ASSISTANT_AI`, `EXPO_PUBLIC_LIVE_LISTINGS` (switches, not secrets) | `.env.local` | EAS environment variables | — |

To add a value for cloud builds (once per environment: `development`, `preview`, `production`):

```bash
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value https://xyz.supabase.co --visibility plaintext
npx eas-cli@latest env:create --environment production --name SENTRY_AUTH_TOKEN --value <token> --visibility secret
```

`.env.example` lists every variable with an explanation.

> **Public vs secret:** anything starting with `EXPO_PUBLIC_` is compiled into the app, and anyone can extract it. That is fine for the Supabase anon key, RevenueCat public keys and the Sentry DSN, which are designed for this. Secret keys (Supabase service role, RevenueCat secret key, Sentry auth token) must never get that prefix.

---

## Building the app

| Purpose | Command | Who installs it |
| --- | --- | --- |
| Development build (for developers) | `npx eas-cli@latest build --profile development` | Team devices |
| Preview build (for testers) | `npx eas-cli@latest build --profile preview` | Testers via a link |
| Store build | `npx eas-cli@latest build --profile production` | Uploaded to the stores |
| Upload to the stores | `npx eas-cli@latest submit --profile production` | App Store Connect / Play Console |

Development and preview builds get `.development` / `.preview` added to the bundle identifier, so they can sit next to the store version on the same phone.

Before the first production build, work through [RELEASE.md](RELEASE.md).

## Testing what you built

- **Without any keys:** the whole app works as a guest. Turn on **Settings → Show sample data** to see a filled-in dashboard (clearly labelled as sample data).
- **Investor features during development:** set `EXPO_PUBLIC_DEV_UNLOCK_PRO=true` in `.env.local`. This only works in development builds and is ignored in store builds.
- **Real purchases:** use App Store sandbox testers and Google Play license testers. They are not charged.
