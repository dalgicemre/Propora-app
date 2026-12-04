# Release checklist

Work through this list before the **first** upload to the App Store or Google Play. Items marked **permanent** cannot be changed after publication.

## 1. Identity (decide once)

- [ ] **permanent** iOS bundle identifier and Android package name, set in `src/brand/brand.json` → `identifiers`. Use a domain the company owns (for example `com.yourcompany.propora`). Today both are `com.propora.app`, which is only a placeholder.
- [ ] **permanent** Subscription product IDs in App Store Connect and Google Play Console, for example `propora_pro_monthly` and `propora_pro_annual`. A product ID can never be reused, even after deletion.
- [ ] URL scheme (`brand.json` → `scheme`, now `propora`). It can be changed later, but email links already sent would stop working.
- [ ] Legal entity name in `brand.json` → `legal.entityName` (now marked "pending").
- [ ] Trademark search for the app name in each launch country. The name and logo must not resemble an existing brand.
- [ ] Domain registered, and `web.websiteUrl`, `privacyPolicyUrl`, `termsUrl`, `contact.supportEmail` and `contact.privacyEmail` in `brand.json` point to live pages and mailboxes.

## 2. Artwork

The images in `assets/images/` are **still the Expo template images** and must be replaced with PROPORA artwork:

| File | Size | Notes |
| --- | --- | --- |
| `icon.png` | 1024 × 1024 | iOS and default icon. No transparency, no rounded corners (the system adds them). |
| `android-icon-foreground.png` | 1024 × 1024 recommended | Logo inside the central safe zone; the edges get cropped by the launcher mask. |
| `android-icon-background.png` | same as foreground | Solid or simple background. |
| `android-icon-monochrome.png` | same as foreground | Single-colour version for Android themed icons. |
| `splash-icon.png` | about 1024 × 1024, transparent | Shown centred on ivory (light) or midnight (dark). |
| `favicon.png` | 48 × 48 | Web. |

Store listings also need screenshots for each required device size, a feature graphic (Google Play) and an app preview (optional). Screenshots must show the real app. If they show figures, use the clearly labelled sample data.

## 3. Legal texts

- [ ] Privacy policy published at `privacyPolicyUrl`. It must cover everything in [SECURITY.md](SECURITY.md): what is stored where, the processors (Supabase, RevenueCat, Sentry, Apple, Google), the regions, that crash reporting is on by default and can be turned off, that analytics is opt-in, retention, and how to delete the account.
- [ ] Terms of use published at `termsUrl`, including that PROPORA gives information, not investment, tax or legal advice, and that projections are not guarantees. The in-app wording is in `src/i18n/en.ts` (`disclaimer`) and [FINANCIAL_FORMULAS.md §14](FINANCIAL_FORMULAS.md).
- [ ] Have a lawyer review both texts, the in-app disclaimer and the subscription screen for each launch market (EU consumer law, Turkish KVKK, UK and US where relevant).
- [ ] Turkish translation reviewed by a native speaker with real estate vocabulary.

## 4. Store setup

**App Store Connect**
- [ ] App record with the final bundle ID.
- [ ] Subscription group with monthly and annual products, prices per country, optional free trial.
- [ ] App Privacy labels matching SECURITY.md.
- [ ] Age rating, category (Finance), support URL, marketing URL.
- [ ] Sign in with Apple capability. EAS sets it from `usesAppleSignIn` in `app.config.ts`.
- [ ] Review notes: a demo account (email and password) for the reviewer, and an explanation that sample data is labelled illustration.

**Google Play Console**
- [ ] App with the final package name.
- [ ] Subscriptions with base plans (monthly, annual) and prices per country.
- [ ] Data safety form matching SECURITY.md.
- [ ] Content rating questionnaire, target audience (adults), Finance category declarations.
- [ ] Closed testing track, if your account type requires it before production.

**RevenueCat**
- [ ] Both apps connected; products attached to the `investor` entitlement; `default` offering contains the packages.
- [ ] Webhook configured and the test event answered with 200 (see [SETUP.md](SETUP.md)).

## 5. Backend

- [ ] Production Supabase project created and migrations applied (`npx supabase db push`).
- [ ] Both Edge Functions deployed and their secrets set.
- [ ] Everything in the "Before launch" list in [SECURITY.md](SECURITY.md) is done.
- [ ] An end-to-end test on a real device against the production project: create an account, migrate guest data, upload a document, buy the Investor plan in sandbox, check that the `subscription_entitlements` row appears, restore purchases, delete the account, and check that the rows and files are gone.

## 6. Versioning and builds

- The user-visible version is `version` in `app.config.ts` (now `0.1.0`). Raise it for each store release (for example `1.0.0`, `1.0.1`, `1.1.0`).
- Build numbers are managed by EAS (`appVersionSource: remote`, `autoIncrement` in the production profile). Do not set them by hand.
- Over-the-air updates (`eas update`) can fix JavaScript and text. Anything that changes native code or permissions needs a new store build.

```bash
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --profile production --platform ios
npx eas-cli@latest submit --profile production --platform android
```

## 7. Final checks

- [ ] `npm run check`, `npm run test:db` and `npm run test:functions` pass, and CI is green.
- [ ] The Maestro flows pass on an iOS simulator and an Android emulator with a preview build (`APP_ID=com.yourcompany.propora.preview maestro test .maestro`).
- [ ] Tested with large text, VoiceOver and TalkBack, and in dark mode.
- [ ] Tested in Turkish and English, with a right-to-left-safe layout if Arabic is planned later.
- [ ] `EXPO_PUBLIC_DEV_UNLOCK_PRO` is not set in the production environment (it is ignored in store builds anyway).
- [ ] Sentry receives a test crash from a preview build. Release health and source maps are visible.
