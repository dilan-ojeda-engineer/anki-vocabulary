import type { IncomingMessage, ServerResponse } from 'node:http';
import type { z } from 'zod';
import { approveCardRequestSchema } from '../shared/card-import';
import {
  mappedCardDeleteSchema,
  mappedCardMoveSchema,
  mappedCardPreviewRequestSchema,
  mappedCardUpdateSchema,
  mappedClearSchema,
  mappedImportRequestSchema,
  mappedImportSaveSchema,
} from '../shared/mapped-cards';
import { readMutation, sendJson } from './http-helpers';
import type { MutationGuard } from './http-helpers';
import { ankiFieldValues } from './mapped-anki';
import { MappedCardError } from './mapped-card-store';
import type { MappedCardStore } from './mapped-card-store';
import { MappingError } from './mapping-service';
import type { MappingService } from './mapping-service';
import type { NoteTypePreviewService } from './note-type-preview';
import { NoteTypeError } from './note-type-service';
import type { MappedDeliveryService } from './mapped-delivery-service';
import type { MappedUpdateService } from './mapped-update-service';
import {
  mappedUpdatePrepareSchema,
  mappedUpdateSendSchema,
} from '../shared/mapped-update';
import {
  mappedDeliveryConfirmSchema,
  mappedDeliveryRequestSchema,
} from '../shared/mapped-delivery';

export type MappedCardRouteOptions = {
  cards: MappedCardStore;
  mappings: MappingService;
  preview: NoteTypePreviewService;
  /** Extra per-card actions (audio, delivery), tried before not-found. */
  extra?: MappedCardRoute[];
  delivery?: MappedDeliveryService;
  updates?: MappedUpdateService;
  /** Bytes of a mapped clip by its cache key, for playback. */
  media?: (
    key: string,
  ) => Promise<{ record: { format: 'mp3' | 'wav' }; bytes: Uint8Array } | null>;
};

/** One POST action on a card: /api/mapped-cards/<id>/<action>. */
export type MappedCardRoute = {
  action: string;
  schema: z.ZodType;
  run: (cardId: string, input: never) => Promise<unknown>;
};

/** Refusals carry a message the browser shows; other failures stay generic. */
export function sendMappedError(response: ServerResponse, error: unknown) {
  if (error instanceof MappedCardError)
    sendJson(
      response,
      error.code === 'stale' ? 409 : error.code === 'not-found' ? 404 : 400,
      { error: 'mapping-blocked', message: error.message },
    );
  else if (error instanceof MappingError)
    sendJson(response, 400, {
      error: `mapping-${error.code}`,
      message: error.message,
    });
  else if (error instanceof NoteTypeError)
    sendJson(response, 503, {
      error: 'mapping-anki-unavailable',
      message: 'Anki is unavailable. Start Anki, then try again.',
    });
  else sendJson(response, 500, { error: 'mapped-cards-unavailable' });
}

type Handler = (input: never) => Promise<unknown>;

function actionsFor(
  cardId: string,
  options: MappedCardRouteOptions,
): Record<string, { schema: z.ZodType; run: Handler }> {
  const { cards, mappings, preview } = options;
  const routes: Record<string, { schema: z.ZodType; run: Handler }> = {
    approval: {
      schema: approveCardRequestSchema,
      run: (input: z.infer<typeof approveCardRequestSchema>) =>
        cards.approve(cardId, input),
    },
    delete: {
      schema: mappedCardDeleteSchema,
      run: (input: z.infer<typeof mappedCardDeleteSchema>) =>
        cards.remove(cardId, input.expectedRevision),
    },
    preview: {
      schema: mappedCardPreviewRequestSchema,
      run: async (input: z.infer<typeof mappedCardPreviewRequestSchema>) => {
        const { card, mapping } = await cards.card(cardId);
        const { noteType } = await mappings.requireCurrent(mapping.id);
        const template = noteType.templates[input.templateIndex];
        if (!template) throw new MappedCardError('Unknown card template.');
        return preview.render(
          noteType.css,
          template,
          ankiFieldValues(mapping, card.fields),
        );
      },
    },
  };
  for (const route of options.extra ?? [])
    routes[route.action] = {
      schema: route.schema,
      run: (input: never) => route.run(cardId, input),
    };
  return routes;
}

type Route = { schema: z.ZodType; run: Handler };

/** POST routes that are not about one card. */
function collectionRoutes(
  options: MappedCardRouteOptions,
): Record<string, Route> {
  const { cards, delivery, updates } = options;
  const routes: Record<string, Route> = {
    '/api/mapped-cards/import/preview': {
      schema: mappedImportRequestSchema,
      run: (input: z.infer<typeof mappedImportRequestSchema>) =>
        cards.previewImport(input),
    },
    '/api/mapped-cards/import/save': {
      schema: mappedImportSaveSchema,
      run: (input: z.infer<typeof mappedImportSaveSchema>) =>
        cards.add(
          {
            mappingId: input.mappingId,
            format: input.format,
            text: input.text,
          },
          input.selected,
        ),
    },
    '/api/mapped-cards/move': {
      schema: mappedCardMoveSchema,
      run: (input: z.infer<typeof mappedCardMoveSchema>) =>
        cards.move(input.fromMappingId, input.toMappingId),
    },
  };
  if (delivery) {
    // Runs with sending paused, so a card being sent is not cleared.
    routes['/api/mapped-cards/clear'] = {
      schema: mappedClearSchema,
      run: async () => ({
        cleared: await delivery.exclusive(() => cards.clearSent()),
      }),
    };
    routes['/api/mapped-cards/delivery/prepare'] = {
      schema: mappedDeliveryRequestSchema,
      run: (input: z.infer<typeof mappedDeliveryRequestSchema>) =>
        delivery.prepare(input),
    };
    routes['/api/mapped-cards/delivery/send'] = {
      schema: mappedDeliveryConfirmSchema,
      run: (input: z.infer<typeof mappedDeliveryConfirmSchema>) =>
        delivery.send(input.previewId),
    };
  }
  if (updates) {
    routes['/api/mapped-cards/notes/prepare'] = {
      schema: mappedUpdatePrepareSchema,
      run: (input: z.infer<typeof mappedUpdatePrepareSchema>) =>
        updates.prepare(input.cardId),
    };
    routes['/api/mapped-cards/notes/send'] = {
      schema: mappedUpdateSendSchema,
      run: (input: z.infer<typeof mappedUpdateSendSchema>) =>
        updates.send(input.previewId),
    };
  }
  return routes;
}

function route(
  pathname: string,
  method: string,
  options: MappedCardRouteOptions,
): Route | null {
  if (method === 'POST' && collectionRoutes(options)[pathname])
    return collectionRoutes(options)[pathname]!;
  const match = /^\/api\/mapped-cards\/([0-9a-f-]{36})(?:\/([a-z-]+))?$/.exec(
    pathname,
  );
  if (!match) return null;
  const cardId = match[1]!;
  if (!match[2] && method === 'PATCH')
    return {
      schema: mappedCardUpdateSchema,
      run: (input: z.infer<typeof mappedCardUpdateSchema>) =>
        options.cards.update(cardId, input),
    };
  if (!match[2] || method !== 'POST') return null;
  return actionsFor(cardId, options)[match[2]] ?? null;
}

/** GET routes: the cards, delivery receipts, and clip playback. */
async function handleRead(
  pathname: string,
  response: ServerResponse,
  options: MappedCardRouteOptions,
): Promise<boolean> {
  const reads: Record<string, (() => Promise<unknown>) | undefined> = {
    '/api/mapped-cards': () => options.cards.read(),
    '/api/mapped-cards/clear': async () => ({
      clearable: options.cards.clearableCount(),
    }),
    '/api/mapped-cards/delivery/status': options.delivery
      ? () => options.delivery!.status()
      : undefined,
    '/api/mapped-cards/notes': options.updates
      ? () => options.updates!.list()
      : undefined,
  };
  const read = reads[pathname];
  if (read) {
    try {
      sendJson(response, 200, await read());
    } catch (error) {
      sendMappedError(response, error);
    }
    return true;
  }
  const mediaKey = /^\/api\/mapped-cards\/audio\/([a-f0-9]{64})$/.exec(
    pathname,
  )?.[1];
  if (!mediaKey) return false;
  await sendMedia(response, () => options.media?.(mediaKey) ?? null);
  return true;
}

async function sendMedia(
  response: ServerResponse,
  read: () => Promise<{
    record: { format: 'mp3' | 'wav' };
    bytes: Uint8Array;
  } | null> | null,
) {
  try {
    const media = await read();
    if (!media) {
      sendJson(response, 404, { error: 'media-unavailable' });
      return;
    }
    response.writeHead(200, {
      'Content-Type':
        media.record.format === 'mp3' ? 'audio/mpeg' : 'audio/wav',
      'Content-Length': media.bytes.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    response.end(media.bytes);
  } catch {
    sendJson(response, 404, { error: 'media-unavailable' });
  }
}

/** Routes under /api/mapped-cards. Host and origin are already checked. */
export async function handleMappedCardRoute(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
  options: MappedCardRouteOptions & { guard: MutationGuard },
): Promise<void> {
  if (
    request.method === 'GET' &&
    (await handleRead(url.pathname, response, options))
  )
    return;
  const found = route(url.pathname, request.method ?? '', options);
  if (!found) {
    sendJson(response, 404, { error: 'not-found' });
    return;
  }
  const read = await readMutation(request, response, options.guard, 2_500_000);
  if (!read) return;
  const input = found.schema.safeParse(read.body);
  if (!input.success) {
    sendJson(response, 400, { error: 'invalid-request' });
    return;
  }
  try {
    sendJson(response, 200, await found.run(input.data as never));
  } catch (error) {
    sendMappedError(response, error);
  }
}
