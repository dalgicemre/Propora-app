// Run with: deno test supabase/functions/_shared/entitlements.test.ts
import { assertEquals } from 'jsr:@std/assert@1';

import { entitlementRows, isEntitlementActive, safeEqual, supabaseUserIds } from './entitlements.ts';

const now = new Date('2026-12-04T12:00:00Z');

Deno.test('lifetime entitlements are active', () => {
  assertEquals(isEntitlementActive({ expires_date: null }, now), true);
});

Deno.test('expired entitlements are inactive unless in grace period', () => {
  assertEquals(isEntitlementActive({ expires_date: '2026-12-01T00:00:00Z' }, now), false);
  assertEquals(
    isEntitlementActive({ expires_date: '2026-12-01T00:00:00Z', grace_period_expires_date: '2026-12-10T00:00:00Z' }, now),
    true,
  );
});

Deno.test('maps subscriber entitlements to rows', () => {
  const rows = entitlementRows(
    {
      subscriber: {
        entitlements: { pro: { expires_date: '2027-01-01T00:00:00Z', product_identifier: 'pro_annual' } },
        subscriptions: { pro_annual: { store: 'app_store', period_type: 'normal', is_sandbox: true } },
      },
    },
    now,
  );
  assertEquals(rows[0]!.is_active, true);
  assertEquals(rows[0]!.store, 'app_store');
  assertEquals(rows[0]!.environment, 'SANDBOX');
});

Deno.test('collects only UUID app user ids', () => {
  const id = '0b7c5f2e-1d2a-4c3b-9e8f-7a6b5c4d3e2f';
  assertEquals(supabaseUserIds({ app_user_id: id, aliases: ['$RCAnonymousID:abc', id] }), [id]);
});

Deno.test('constant-time compare', () => {
  assertEquals(safeEqual('Bearer abc', 'Bearer abc'), true);
  assertEquals(safeEqual('Bearer abc', 'Bearer abd'), false);
  assertEquals(safeEqual('short', 'longer value'), false);
});
