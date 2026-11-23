import type { IncomingMessage, ServerResponse } from 'node:http';
import { preferencesUpdateSchema } from '../shared/preferences';
import { readMutation, sendJson } from './http-helpers';
import type { MutationGuard } from './http-helpers';
import type { PreferencesStore } from './preferences';

/** GET and POST /api/preferences. */
export async function handlePreferenceRoute(
  request: IncomingMessage,
  response: ServerResponse,
  options: { preferences: PreferencesStore; guard: MutationGuard },
): Promise<void> {
  if (request.method === 'GET') {
    // Like speech settings, the page learns the session token here, so it can save.
    sendJson(
      response,
      200,
      options.preferences.read(),
      options.guard.sessionToken
        ? { 'X-Workspace-Token': options.guard.sessionToken }
        : undefined,
    );
    return;
  }
  if (request.method !== 'POST') {
    sendJson(response, 405, { error: 'method-not-allowed' });
    return;
  }
  const read = await readMutation(request, response, options.guard, 4096);
  if (!read) return;
  const change = preferencesUpdateSchema.safeParse(read.body);
  if (!change.success) {
    sendJson(response, 400, { error: 'invalid-preferences' });
    return;
  }
  sendJson(response, 200, options.preferences.update(change.data));
}
