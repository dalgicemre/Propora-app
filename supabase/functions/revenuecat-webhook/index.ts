/**
 * RevenueCat webhook → server-side entitlement state.
 *
 * Following RevenueCat's guidance, the webhook is only a trigger: for every
 * user it mentions we call GET /v1/subscribers/{app_user_id} with the secret
 * API key and store the authoritative entitlement state. The webhook is
 * authenticated with the Authorization header value configured in the
 * RevenueCat dashboard, and processing is idempotent (events are keyed by id).
 *
 * Secrets (set with `supabase secrets set`):
 *   REVENUECAT_WEBHOOK_AUTH       — the exact Authorization header value set in RevenueCat
 *   REVENUECAT_SECRET_API_KEY     — RevenueCat secret API key (server only)
 * Provided by Supabase: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

import { entitlementRows, safeEqual, supabaseUserIds, type RcSubscriberResponse } from '../_shared/entitlements.ts';

const REVENUECAT_API = 'https://api.revenuecat.com/v1';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const expected = Deno.env.get('REVENUECAT_WEBHOOK_AUTH');
  const secretKey = Deno.env.get('REVENUECAT_SECRET_API_KEY');
  if (!expected || !secretKey) {
    console.error('revenuecat-webhook: missing REVENUECAT_WEBHOOK_AUTH or REVENUECAT_SECRET_API_KEY');
    return new Response('Not configured', { status: 500 });
  }
  if (!safeEqual(req.headers.get('Authorization') ?? '', expected)) {
    return new Response('Unauthorized', { status: 401 });
  }

  let body: { event?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  const event = body.event;
  if (!event || typeof event.id !== 'string' || typeof event.type !== 'string') {
    return new Response('Invalid event', { status: 400 });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Idempotency log. A duplicate delivery is harmless because state is re-fetched,
  // but we record every event once for auditing.
  await admin
    .from('revenuecat_events')
    .upsert(
      { id: event.id, type: event.type, app_user_id: String(event.app_user_id ?? ''), payload: body },
      { onConflict: 'id', ignoreDuplicates: true },
    );

  if (event.type === 'TEST') return new Response('ok', { status: 200 });

  const now = new Date();
  for (const userId of supabaseUserIds(event)) {
    const res = await fetch(`${REVENUECAT_API}/subscribers/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
    });
    if (!res.ok) {
      console.error(`revenuecat-webhook: subscriber fetch failed (${res.status}) for event ${event.id}`);
      // Non-200 makes RevenueCat retry later with exponential backoff.
      return new Response('Upstream error', { status: 502 });
    }
    const subscriber = (await res.json()) as RcSubscriberResponse;
    const rows = entitlementRows(subscriber, now).map((r) => ({ ...r, user_id: userId, updated_at: now.toISOString() }));
    if (rows.length > 0) {
      const { error } = await admin.from('subscription_entitlements').upsert(rows, { onConflict: 'user_id,entitlement' });
      if (error) {
        console.error('revenuecat-webhook: upsert failed', error.message);
        return new Response('Database error', { status: 500 });
      }
    }
  }

  return new Response('ok', { status: 200 });
});
