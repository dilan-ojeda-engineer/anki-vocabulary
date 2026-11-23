import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { readMutation, sendJson } from './http-helpers';
import type { MutationGuard } from './http-helpers';
import type { DeliveryService } from './delivery-service';
import type { WorkspaceStore } from './workspace';

export type ClearRouteOptions = {
  workspace: WorkspaceStore;
  delivery: DeliveryService;
  /** Audio still used outside English Coach cards, which clearing keeps. */
  keepAudio: () => Promise<ReadonlySet<string>>;
  guard: MutationGuard;
};

const clearRequestSchema = z.strictObject({ confirmed: z.literal(true) });

/** GET /api/cards/clear (how many can be cleared) and POST (clear them, confirmed). */
export async function handleClearRoute(
  request: IncomingMessage,
  response: ServerResponse,
  options: ClearRouteOptions,
): Promise<void> {
  if (request.method === 'GET') {
    sendJson(response, 200, { clearable: options.workspace.clearableCount() });
    return;
  }
  if (request.method !== 'POST') {
    sendJson(response, 405, { error: 'method-not-allowed' });
    return;
  }
  const read = await readMutation(request, response, options.guard, 1024);
  if (!read) return;
  if (!clearRequestSchema.safeParse(read.body).success) {
    sendJson(response, 400, { error: 'confirmation-required' });
    return;
  }
  // Runs with sending and updating paused, so nothing in progress is cleared.
  const cleared = await options.delivery.withDeliveryLock(async () =>
    options.workspace.clearSent(await options.keepAudio()),
  );
  sendJson(response, 200, { cleared });
}
