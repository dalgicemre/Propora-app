/**
 * Calls a Supabase Edge Function and reads its answer, including the error
 * code our functions put in the body of a non-2xx answer
 * (`{ "error": "not_configured" }`). supabase-js gives no data for such an
 * answer, only an error whose `context` is the HTTP response.
 */
import { FunctionsHttpError } from '@supabase/supabase-js';

import { supabase } from './supabase';

export type FunctionAnswer<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly status?: number; readonly code: string };

export async function callFunction<T>(name: string, body: unknown): Promise<FunctionAnswer<T>> {
  if (!supabase) return { ok: false, code: 'not_configured' };
  const { data, error } = await supabase.functions.invoke<T>(name, { body: body as Record<string, unknown> });
  if (!error && data !== null && data !== undefined) return { ok: true, data };
  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response | undefined;
    let code = 'unavailable';
    try {
      const parsed = (await response?.clone().json()) as { error?: unknown } | undefined;
      if (typeof parsed?.error === 'string') code = parsed.error;
    } catch {
      // Not our JSON error body (for example a gateway error page).
    }
    return { ok: false, status: response?.status, code };
  }
  return { ok: false, code: 'unavailable' };
}
