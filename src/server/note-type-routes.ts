import type { IncomingMessage, ServerResponse } from 'node:http';
import { readMutation, sendJson } from './http-helpers';
import type { MutationGuard } from './http-helpers';
import { NoteTypeError } from './note-type-service';
import type { NoteTypeService } from './note-type-service';
import { PreviewError, previewPolicy } from './note-type-preview';
import type { NoteTypePreviewService } from './note-type-preview';
import { noteTypePreviewRequestSchema } from '../shared/note-types';
import { saveMappingRequestSchema } from '../shared/mappings';
import { MappingError } from './mapping-service';
import type { MappingService } from './mapping-service';

export type NoteTypeRouteOptions = {
  noteTypes: NoteTypeService;
  preview: NoteTypePreviewService;
  mappings: MappingService;
};

function sendNoteTypeError(response: ServerResponse, error: unknown): void {
  if (error instanceof NoteTypeError && error.code === 'not-found')
    sendJson(response, 404, { error: 'note-type-not-found' });
  else if (error instanceof MappingError)
    sendJson(response, error.code === 'not-found' ? 404 : 400, {
      error: `mapping-${error.code}`,
      message: error.message,
    });
  else if (error instanceof PreviewError)
    sendJson(response, 400, { error: `preview-${error.code}` });
  else sendJson(response, 503, { error: 'anki-unavailable' });
}

/** Serves one rendered template as its own sandboxed document. */
function sendPreviewDocument(
  response: ServerResponse,
  html: string | undefined,
): void {
  if (html === undefined) {
    sendJson(response, 404, { error: 'preview-expired' });
    return;
  }
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
    'Content-Security-Policy': previewPolicy,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
  response.end(html);
}

async function handleRead(
  request: IncomingMessage,
  response: ServerResponse,
  work: () => Promise<unknown>,
): Promise<void> {
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'method-not-allowed' });
    return;
  }
  try {
    sendJson(response, 200, await work());
  } catch (error) {
    sendNoteTypeError(response, error);
  }
}

async function handleSaveMapping(
  request: IncomingMessage,
  response: ServerResponse,
  options: NoteTypeRouteOptions & { guard: MutationGuard },
): Promise<void> {
  const read = await readMutation(request, response, options.guard, 100_000);
  if (!read) return;
  const input = saveMappingRequestSchema.safeParse(read.body);
  if (!input.success) {
    sendJson(response, 400, { error: 'invalid-request' });
    return;
  }
  try {
    sendJson(response, 200, await options.mappings.save(input.data));
  } catch (error) {
    sendNoteTypeError(response, error);
  }
}

/** Routes under /api/note-types and /api/mappings. Host and origin are already checked. */
export async function handleNoteTypeRoute(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
  options: NoteTypeRouteOptions & { guard: MutationGuard },
): Promise<void> {
  if (url.pathname === '/api/mappings') {
    if (request.method === 'POST')
      await handleSaveMapping(request, response, options);
    else await handleRead(request, response, () => options.mappings.list());
    return;
  }
  if (url.pathname === '/api/note-types') {
    await handleRead(request, response, () => options.noteTypes.list());
    return;
  }
  const documentId = /^\/api\/note-types\/preview\/([0-9a-f-]{36})$/.exec(
    url.pathname,
  )?.[1];
  if (documentId && request.method === 'GET') {
    sendPreviewDocument(response, options.preview.document(documentId));
    return;
  }
  if (url.pathname === '/api/note-types/preview') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method-not-allowed' });
      return;
    }
    const read = await readMutation(request, response, options.guard, 200_000);
    if (!read) return;
    const input = noteTypePreviewRequestSchema.safeParse(read.body);
    if (!input.success) {
      sendJson(response, 400, { error: 'invalid-request' });
      return;
    }
    try {
      sendJson(response, 200, await options.preview.create(input.data));
    } catch (error) {
      sendNoteTypeError(response, error);
    }
    return;
  }
  sendJson(response, 404, { error: 'not-found' });
}
