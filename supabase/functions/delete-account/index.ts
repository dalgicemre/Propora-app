/**
 * Permanently deletes the calling user's account and data (required by the
 * App Store and Google Play for apps with account creation).
 *
 * 1. Verifies the caller's access token.
 * 2. Deletes their files from the private storage bucket.
 * 3. Optionally deletes the RevenueCat customer (if REVENUECAT_SECRET_API_KEY is set).
 * 4. Deletes the auth user; all their rows are removed by ON DELETE CASCADE.
 *
 * Store subscriptions are managed by Apple/Google: the app tells users to
 * cancel them in the store before deleting their account.
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKET = 'property-files';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return new Response('Unauthorized', { status: 401, headers: cors });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return new Response('Unauthorized', { status: 401, headers: cors });
  const userId = data.user.id;

  // Remove stored files: "<userId>/<propertyId>/<file>"
  const { data: folders } = await admin.storage.from(BUCKET).list(userId, { limit: 1000 });
  for (const folder of folders ?? []) {
    const prefix = `${userId}/${folder.name}`;
    const { data: files } = await admin.storage.from(BUCKET).list(prefix, { limit: 1000 });
    const paths = (files ?? []).map((f) => `${prefix}/${f.name}`);
    if (paths.length > 0) await admin.storage.from(BUCKET).remove(paths);
  }

  const rcKey = Deno.env.get('REVENUECAT_SECRET_API_KEY');
  if (rcKey) {
    await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${rcKey}` },
    }).catch(() => undefined);
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) {
    console.error('delete-account: failed', deleteError.message);
    return new Response('Deletion failed', { status: 500, headers: cors });
  }
  return new Response(JSON.stringify({ deleted: true }), {
    status: 200,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
});
