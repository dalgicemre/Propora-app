/**
 * Typed access to the white-label brand configuration.
 * Everything brand-specific in the app reads from here, never from literals.
 */
import brandJson from './brand.json';

export interface BrandConfig {
  readonly appName: string;
  readonly shortName: string;
  readonly tagline: string;
  readonly productDescription: string;
  readonly slug: string;
  readonly scheme: string;
  readonly identifiers: { readonly iosBundleId: string; readonly androidPackage: string };
  readonly web: {
    readonly domain: string;
    readonly websiteUrl: string;
    readonly privacyPolicyUrl: string;
    readonly termsUrl: string;
  };
  readonly contact: { readonly supportEmail: string; readonly privacyEmail: string };
  readonly legal: { readonly entityName: string; readonly copyrightHolder: string };
  readonly marketing: { readonly slogans: readonly string[] };
  readonly palette: {
    readonly midnight: string;
    /** Text and primary actions in light mode: a warm, deep charcoal. */
    readonly charcoal: string;
    readonly champagne: string;
    /** The accent: a restrained green for highlights, selected states and links. */
    readonly sage: string;
    /** The accent on dark backgrounds. */
    readonly sageLight: string;
    readonly ivory: string;
    readonly emerald: string;
    readonly slate: string;
  };
  readonly typography: { readonly displayFamily: string; readonly bodyFamily: string };
  readonly subscriptions: { readonly entitlementId: string; readonly offeringId: string };
}

export const brand: BrandConfig = brandJson;
