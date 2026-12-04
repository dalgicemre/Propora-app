/**
 * Pure helpers for deriving entitlement state from a RevenueCat
 * "Get or Create Customer" response (GET /v1/subscribers/{app_user_id}).
 * The response lists expired entitlements too, so activity is computed:
 * an entitlement is active when it never expires (expires_date null, e.g. a
 * lifetime purchase) or when its expiry or grace-period expiry is in the future.
 */
export interface RcEntitlement {
  expires_date: string | null;
  grace_period_expires_date?: string | null;
  product_identifier?: string;
  purchase_date?: string;
}

export interface RcSubscription {
  store?: string;
  period_type?: string;
  is_sandbox?: boolean;
}

export interface RcSubscriberResponse {
  subscriber: {
    entitlements: Record<string, RcEntitlement>;
    subscriptions?: Record<string, RcSubscription>;
  };
}

export interface EntitlementRow {
  entitlement: string;
  is_active: boolean;
  product_id: string | null;
  store: string | null;
  period_type: string | null;
  expires_at: string | null;
  environment: string | null;
}

export function isEntitlementActive(e: RcEntitlement, now: Date): boolean {
  if (e.expires_date === null) return true;
  const expiry = Math.max(
    Date.parse(e.expires_date),
    e.grace_period_expires_date ? Date.parse(e.grace_period_expires_date) : 0,
  );
  return expiry > now.getTime();
}

export function entitlementRows(body: RcSubscriberResponse, now: Date): EntitlementRow[] {
  const subs = body.subscriber.subscriptions ?? {};
  return Object.entries(body.subscriber.entitlements ?? {}).map(([id, e]) => {
    const sub = e.product_identifier ? subs[e.product_identifier] : undefined;
    return {
      entitlement: id,
      is_active: isEntitlementActive(e, now),
      product_id: e.product_identifier ?? null,
      store: sub?.store ?? null,
      period_type: sub?.period_type ?? null,
      expires_at: e.expires_date,
      environment: sub?.is_sandbox === undefined ? null : sub.is_sandbox ? 'SANDBOX' : 'PRODUCTION',
    };
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** App user IDs mentioned by an event that look like Supabase user IDs. */
export function supabaseUserIds(event: Record<string, unknown>): string[] {
  const ids = new Set<string>();
  const add = (v: unknown) => {
    if (typeof v === 'string' && UUID.test(v)) ids.add(v.toLowerCase());
  };
  add(event.app_user_id);
  add(event.original_app_user_id);
  for (const key of ['aliases', 'transferred_from', 'transferred_to']) {
    const list = event[key];
    if (Array.isArray(list)) list.forEach(add);
  }
  return [...ids];
}

/** Constant-time string comparison for shared secrets. */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
