/**
 * The AI assistant, run by the `search-assistant` Supabase Edge Function. The
 * model's key stays on the server; the app sends the request, the current
 * criteria and the facts of the results the user saw (never their account
 * data), and receives a typed plan, which it checks again before running.
 *
 * Used only when the project has Supabase configured, the function is
 * switched on (EXPO_PUBLIC_ASSISTANT_AI=on) and the user is signed in.
 * Otherwise, or when the call fails, the app reads the request on the device.
 */
import { useAuth } from '@/data/auth';
import { isSupabaseConfigured, supabase } from '@/data/supabase';

import { acceptPlan, assistantRequestSchema, type AssistantPlan, type AssistantRequest } from './plan';

export type RemoteUnavailable = 'not_configured' | 'signed_out';

export function remoteAssistantStatus(): 'ready' | RemoteUnavailable {
  if (!isSupabaseConfigured || process.env.EXPO_PUBLIC_ASSISTANT_AI !== 'on') return 'not_configured';
  return useAuth.getState().session ? 'ready' : 'signed_out';
}

export class RemoteAssistantError extends Error {
  constructor(readonly code: 'invalid_request' | 'unavailable' | 'invalid_plan' | 'timeout') {
    super(code);
  }
}

const TIMEOUT_MS = 20_000;

export async function interpretRemotely(request: AssistantRequest): Promise<AssistantPlan> {
  const body = assistantRequestSchema.safeParse(request);
  if (!body.success) throw new RemoteAssistantError('invalid_request');
  if (!supabase) throw new RemoteAssistantError('unavailable');
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new RemoteAssistantError('timeout')), TIMEOUT_MS));
  const call = supabase.functions.invoke<{ plan?: unknown }>('search-assistant', { body: body.data });
  const { data, error } = await Promise.race([call, timeout]);
  if (error || !data?.plan) throw new RemoteAssistantError('unavailable');
  // The server has validated the plan; it is checked again here against what this screen shows.
  const accepted = acceptPlan(data.plan, {
    resultCount: request.results.length,
    hasSelection: request.selectedPosition !== null,
  });
  if (!accepted.ok) throw new RemoteAssistantError('invalid_plan');
  return accepted.plan;
}
