/**
 * The property-search assistant: reads a spoken or typed request with an AI
 * model and returns a typed plan of application actions.
 *
 * 1. Verifies the caller's access token (signed-in users only).
 * 2. Validates the request body against the shared schema.
 * 3. Asks the model, which can only call the action tools.
 * 4. Converts the tool calls into a plan and checks every reference against
 *    the results the user saw; a reference that does not match becomes a
 *    "which one?" question.
 *
 * The model never sees listing ids or links and cannot return a price,
 * rent or return: the app resolves positions and computes every figure.
 *
 * Secrets: ANTHROPIC_API_KEY (server only). Without it the function answers
 * 503 not_configured and the app reads requests on the device.
 */
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';

import { handleAssistantRequest } from './handler.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
const client = apiKey ? new Anthropic({ apiKey, maxRetries: 1, timeout: 18_000 }) : null;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json(401, { error: 'unauthorized' });
  const auth = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false },
  });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user) return json(401, { error: 'unauthorized' });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'invalid_request' });
  }

  const result = await handleAssistantRequest(body, client);
  return json(result.status, result.body);
});
