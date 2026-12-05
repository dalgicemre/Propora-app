/**
 * The search-assistant's work after authentication, separated from the HTTP
 * server so it can be tested with a stub model client.
 */
import Anthropic from '@anthropic-ai/sdk';

import { assistantRequestSchema } from '../_shared/searchPlan.ts';
import { interpretWithModel, type MessagesClient } from './model.ts';

export interface HandlerResult {
  readonly status: number;
  readonly body: Readonly<Record<string, unknown>>;
}

export async function handleAssistantRequest(body: unknown, client: MessagesClient | null): Promise<HandlerResult> {
  const request = assistantRequestSchema.safeParse(body);
  if (!request.success) return { status: 400, body: { error: 'invalid_request' } };
  if (!client) return { status: 503, body: { error: 'not_configured' } };

  try {
    const result = await interpretWithModel(client, request.data);
    if (!result.ok) {
      // Logged without the user's words: only what went wrong.
      console.warn('search-assistant: no usable plan', result.error, 'detail' in result ? result.detail : '');
      return { status: 502, body: { error: result.error } };
    }
    return { status: 200, body: { plan: result.plan, issues: result.issues } };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { status: 503, body: { error: 'busy' } };
    if (e instanceof Anthropic.APIError) {
      console.error('search-assistant: model API error', e.status ?? 'no status', e.name);
      return { status: 502, body: { error: 'model_unavailable' } };
    }
    throw e;
  }
}
