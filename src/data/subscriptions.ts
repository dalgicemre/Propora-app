/**
 * Subscriptions via RevenueCat (Apple In-App Purchase and Google Play Billing).
 *
 * The client SDK unlocks features immediately after purchase. The server keeps
 * its own copy of entitlements, written only by the revenuecat-webhook Edge
 * Function after verifying with RevenueCat's REST API, so server-side features
 * can never be unlocked by a modified client.
 *
 * Environment (public SDK keys, safe to ship in the app):
 *   EXPO_PUBLIC_REVENUECAT_IOS_KEY, EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import Purchases, { LOG_LEVEL, type CustomerInfo, type PurchasesOffering, type PurchasesPackage } from 'react-native-purchases';
import { create } from 'zustand';

import { brand } from '@/brand';

const apiKey = Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
});

/** Native store purchases need a development or store build (not Expo Go, not web). */
export const isPurchasingAvailable =
  Boolean(apiKey) && Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

/** Development-only switch to preview Pro features without a store account. Never honoured in production builds. */
const devUnlock = __DEV__ && process.env.EXPO_PUBLIC_DEV_UNLOCK_PRO === 'true';

interface SubscriptionState {
  readonly isPro: boolean;
  readonly customerInfo: CustomerInfo | null;
  readonly managementUrl: string | null;
}

export const useSubscription = create<SubscriptionState>(() => ({
  isPro: devUnlock,
  customerInfo: null,
  managementUrl: null,
}));

function apply(info: CustomerInfo) {
  useSubscription.setState({
    customerInfo: info,
    isPro: devUnlock || info.entitlements.active[brand.subscriptions.entitlementId] !== undefined,
    managementUrl: info.managementURL,
  });
}

let configured = false;
export function configurePurchases(): void {
  if (configured || !isPurchasingAvailable) return;
  configured = true;
  if (__DEV__) void Purchases.setLogLevel(LOG_LEVEL.WARN);
  Purchases.configure({ apiKey: apiKey! });
  Purchases.addCustomerInfoUpdateListener(apply);
  void Purchases.getCustomerInfo().then(apply).catch(() => undefined);
}

/** Link purchases to the signed-in Supabase user so the server can verify them. */
export async function identifyPurchaser(userId: string | null): Promise<void> {
  if (!configured) return;
  try {
    if (userId) apply((await Purchases.logIn(userId)).customerInfo);
    else if (!(await Purchases.isAnonymous())) apply(await Purchases.logOut());
  } catch {
    // Non-fatal: entitlements refresh on the next CustomerInfo update.
  }
}

export async function getCurrentOffering(): Promise<PurchasesOffering | null> {
  if (!configured) return null;
  const offerings = await Purchases.getOfferings();
  return offerings.all[brand.subscriptions.offeringId] ?? offerings.current;
}

export async function purchase(pkg: PurchasesPackage): Promise<'purchased' | 'cancelled'> {
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    apply(customerInfo);
    return 'purchased';
  } catch (e) {
    if (e && typeof e === 'object' && 'userCancelled' in e && e.userCancelled) return 'cancelled';
    throw e;
  }
}

export async function restorePurchases(): Promise<boolean> {
  if (!configured) return false;
  const info = await Purchases.restorePurchases();
  apply(info);
  return useSubscription.getState().isPro;
}

export type PackagePeriod = 'monthly' | 'annual' | 'lifetime' | 'other';

/** The billing period of a package, from the RevenueCat package type. */
export function packagePeriod(pkg: PurchasesPackage): PackagePeriod {
  switch (pkg.packageType) {
    case Purchases.PACKAGE_TYPE.MONTHLY:
      return 'monthly';
    case Purchases.PACKAGE_TYPE.ANNUAL:
      return 'annual';
    case Purchases.PACKAGE_TYPE.LIFETIME:
      return 'lifetime';
    default:
      return 'other';
  }
}
