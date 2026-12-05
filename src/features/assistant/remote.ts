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
import { callFunction } from '@/data/functions';
import { isSupabaseConfigured } from '@/data/supabase';

import { acceptPlan, assistantRequestSchema, type AssistantPlan, type AssistantRequest } from './plan';

export type RemoteUnavailable = 'not_configured' | 'signed_out';

export function remoteAssistantStatus(): 'ready' | RemoteUnavailable {
  if (!isSupabaseConfigured || process.env.EXPO_PUBLIC_ASSISTANT_AI !== 'on') return 'not_configured';
  return useAuth.getState().session ? 'ready' : 'signed_out';
}

export type RemoteFailure = 'not_configured' | 'signed_out' | 'invalid_request' | 'unavailable' | 'busy' | 'invalid_plan' | 'timeout';

export class RemoteAssistantError extends Error {
  constructor(readonly code: RemoteFailure) {
    super(code);
  }
}

/** The search-assistant function's error codes, in the app's terms. */
function failureFor(code: string, status: number | undefined): RemoteFailure {
  if (code === 'not_configured' || code === 'invalid_request' || code === 'busy') return code;
  if (status === 401) return 'signed_out';
  // The model gave no usable plan (no action, refused, cut off or malformed).
  if (code === 'no_action' || code === 'refused' || code === 'truncated' || code === 'invalid_plan') return 'invalid_plan';
  return 'unavailable';
}

const TIMEOUT_MS = 20_000;

export async function interpretRemotely(request: AssistantRequest): Promise<AssistantPlan> {
  const body = assistantRequestSchema.safeParse(request);
  if (!body.success) throw new RemoteAssistantError('invalid_request');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new RemoteAssistantError('timeout')), TIMEOUT_MS);
  });
  const answer = await Promise.race([callFunction<{ plan?: unknown }>('search-assistant', body.data), timeout]).finally(() =>
    clearTimeout(timer),
  );
  if (!answer.ok) throw new RemoteAssistantError(failureFor(answer.code, answer.status));
  const data = answer.data;
  if (!data.plan) throw new RemoteAssistantError('invalid_plan');
  // The server has validated the plan; it is checked again here against what this screen shows.
  const accepted = acceptPlan(data.plan, {
    resultCount: request.results.length,
    hasSelection: request.selectedPosition !== null,
  });
  if (!accepted.ok) throw new RemoteAssistantError('invalid_plan');
  return accepted.plan;
}
