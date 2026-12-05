# Branding and white-label

Everything brand-specific comes from one file: **`src/brand/brand.json`**. The app reads it through `src/brand/index.ts`, and `app.config.ts` reads it for the store-facing configuration. No screen hard-codes the name, colours, links or identifiers.

To make a rebranded copy of the app, change `brand.json` and the images in `assets/images/`, then rebuild. No code changes are needed.

## Fields

| Field | Used for | Can change after release? |
| --- | --- | --- |
| `appName` | Name under the icon, every text that mentions the app (`{{appName}}` in translations), reports | Yes (with a store update) |
| `shortName` | Store listings and marketing material (not shown in the app) | Yes |
| `tagline` | Welcome screen | Yes |
| `productDescription` | Line under the tagline on the welcome screen | Yes |
| `slug` | Expo project slug | Avoid: it ties builds and updates to the Expo project |
| `scheme` | Deep links and email sign-in links (`propora://auth-callback`) | Avoid: links already sent stop working. Update the Supabase redirect URLs too. |
| `identifiers.iosBundleId` | iOS bundle identifier | **No, permanent once published** |
| `identifiers.androidPackage` | Android package name | **No, permanent once published** |
| `web.websiteUrl` | Report footers | Yes |
| `web.domain` | Reference for the web version and email setup | Yes |
| `web.privacyPolicyUrl`, `web.termsUrl` | Sign-in, subscription and profile screens; store listings | Yes (pages must stay online) |
| `contact.supportEmail` | Help screen | Yes |
| `contact.privacyEmail` | Privacy and security screen | Yes |
| `legal.entityName` | Profile screen and report footers | Yes |
| `legal.copyrightHolder` | Report footers | Yes |
| `marketing.slogans` | Store listings and marketing material (not shown in the app) | Yes |
| `assets.*` | Icons, splash screen, favicon | Yes (with a store update) |
| `palette.*` | All colours (see below) | Yes |
| `typography.displayFamily`, `typography.bodyFamily` | Reference for designers; the app's fonts are set in code (see below) | Yes, with a code change |
| `subscriptions.entitlementId` | RevenueCat entitlement that unlocks the Investor plan (`investor`) | Must match RevenueCat |
| `subscriptions.offeringId` | RevenueCat offering shown on the paywall (`default`) | Must match RevenueCat |

Store product IDs are not in `brand.json`. They are configured in App Store Connect, Google Play Console and RevenueCat, and the app reads whatever the offering contains.

## Before the identifiers are final

During development, identifiers can be overridden per build without editing `brand.json`:

```bash
APP_IOS_BUNDLE_ID=com.example.test APP_ANDROID_PACKAGE=com.example.test npx expo start
```

The development and preview profiles in `eas.json` add `.development` and `.preview` automatically.

## Colours

The brand colours:

| Name | Default | Role |
| --- | --- | --- |
| `midnight` | `#0B1420` | Dark backgrounds, text on light backgrounds |
| `champagne` | `#DFC38C` | Report header rule |
| `sage` | `#4E7D63` | Accent in light mode: highlights, selected states, active tab (as `#2E5E46` for text) |
| `sageLight` | `#8CC2A1` | Accent and primary action in dark mode |
| `ivory` | `#F6F3ED` | Light backgrounds, text on dark backgrounds |
| `emerald` | `#39A17B` | Positive values |
| `slate` | `#94A3B8` | Secondary text and borders |

`src/theme/colors.ts` derives every semantic colour for light and dark mode from these. The contrast test (`src/theme/__tests__/contrast.test.ts`) checks that text stays readable (WCAG AA). If a new palette fails it, adjust the derived tokens in `colors.ts` rather than turning the test off.

Do not copy another company's colours, logo or visual style.

## Fonts

Newsreader (display) and Inter (body) are open-licence Google Fonts loaded in `src/theme/fonts.ts` through `@expo-google-fonts`. To change a font, install the matching `@expo-google-fonts/<family>` package with `npx expo install`, update the imports in `fonts.ts` and the names in `src/theme/tokens.ts`, and update `typography` in `brand.json` so designers see the same names. Check the licence of any commercial font before bundling it.

## Text

All wording is in `src/i18n/en.ts` and `src/i18n/tr.ts`. Translations never spell out the app name: they use `{{appName}}`, which is filled in from `brand.json`. After a rename, check the Turkish strings that attach a suffix to the name (for example `{{appName}}’yı`), because the correct suffix depends on the new name's last vowel.

To add a language, copy `en.ts`, translate it and register it in `src/i18n/index.ts`. TypeScript reports any missing key.
