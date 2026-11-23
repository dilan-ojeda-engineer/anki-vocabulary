import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson } from './http-helpers';
import { handleNoteTypeRoute } from './note-type-routes';
import type { NoteTypeRouteOptions } from './note-type-routes';
import { handleMappedCardRoute } from './mapped-card-routes';
import type { MappedCardRouteOptions } from './mapped-card-routes';
import { appInfoSchema, localWebStatusSchema } from '../shared/local-web';
import type { AppInfo, LocalWebStatus } from '../shared/local-web';
import {
  approveCardRequestSchema,
  importRequestSchema,
  updateCardRequestSchema,
  workspaceSchema,
} from '../shared/card-import';
import { audioSelectionRequestSchema } from '../shared/audio-plan';
import { previewImport } from './card-import';
import type { WorkspaceStore } from './workspace';
import { z } from 'zod';
import type { AudioService } from './audio-service';
import { SpeechAllowanceError } from './elevenlabs';
import { SpeechSettingsError } from './speech-settings';
import type { SpeechSettingsService } from './speech-settings';
import { speechSettingsRequestSchema } from '../shared/speech-settings';
import { DeliveryError } from './delivery-service';
import type { DeliveryService } from './delivery-service';
import { NoteUpdateError } from './note-update-service';
import { AudioDeliveryError } from './audio-service';
import type { NoteUpdateService } from './note-update-service';
import {
  noteListRequestSchema,
  noteLoadRequestSchema,
  noteDraftRequestSchema,
  noteUpdateRequestSchema,
  noteUpdateSendSchema,
  noteReconcileSchema,
} from '../shared/note-update';
import {
  deliveryRequestSchema,
  deliveryConfirmSchema,
} from '../shared/delivery';
import { handlePreferenceRoute } from './preference-routes';
import { handleClearRoute } from './clear-routes';
import type { PreferencesStore } from './preferences';
import {
  audioBatchRequestSchema,
  audioGenerateRequestSchema,
} from '../shared/audio-generation';

export type StatusReader = () => Promise<LocalWebStatus>;

export function createApiHandler(options: {
  expectedHosts: ReadonlySet<string>;
  expectedOrigins: ReadonlySet<string>;
  readStatus: StatusReader;
  workspace?: WorkspaceStore;
  sessionToken?: string;
  audio?: AudioService;
  delivery?: DeliveryService;
  speechSettings?: SpeechSettingsService;
  notes?: NoteUpdateService;
  noteTypes?: NoteTypeRouteOptions;
  mappedCards?: MappedCardRouteOptions;
  preferences?: PreferencesStore;
  /** Audio used outside English Coach cards; Clear sent cards keeps it. */
  keepAudio?: () => Promise<ReadonlySet<string>>;
  info?: AppInfo;
}) {
  return async (
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<boolean> => {
    const url = new URL(request.url ?? '/', 'http://local.invalid');
    if (!url.pathname.startsWith('/api/')) return false;

    const host = request.headers.host;
    if (!host || !options.expectedHosts.has(host)) {
      sendJson(response, 403, { error: 'host-not-allowed' });
      return true;
    }
    const origin = request.headers.origin;
    if (origin && !options.expectedOrigins.has(origin)) {
      sendJson(response, 403, { error: 'origin-not-allowed' });
      return true;
    }
    if (url.pathname === '/api/cards/clear') {
      if (!options.workspace || !options.delivery)
        sendJson(response, 503, { error: 'cards-unavailable' });
      else
        await handleClearRoute(request, response, {
          workspace: options.workspace,
          delivery: options.delivery,
          keepAudio: options.keepAudio ?? (async () => new Set<string>()),
          guard: options,
        });
      return true;
    }
    if (url.pathname === '/api/preferences') {
      if (!options.preferences)
        sendJson(response, 503, { error: 'preferences-unavailable' });
      else
        await handlePreferenceRoute(request, response, {
          preferences: options.preferences,
          guard: options,
        });
      return true;
    }
    if (url.pathname.startsWith('/api/mapped-cards')) {
      if (!options.mappedCards)
        sendJson(response, 503, { error: 'mapped-cards-unavailable' });
      else
        await handleMappedCardRoute(request, response, url, {
          ...options.mappedCards,
          guard: options,
        });
      return true;
    }
    if (
      url.pathname.startsWith('/api/note-types') ||
      url.pathname === '/api/mappings'
    ) {
      if (!options.noteTypes)
        sendJson(response, 503, { error: 'note-types-unavailable' });
      else
        await handleNoteTypeRoute(request, response, url, {
          ...options.noteTypes,
          guard: options,
        });
      return true;
    }
    if (url.pathname.startsWith('/api/notes/')) {
      if (!options.notes) {
        sendJson(response, 503, { error: 'notes-unavailable' });
        return true;
      }
      if (url.pathname === '/api/notes/status' && request.method === 'GET') {
        try {
          sendJson(response, 200, await options.notes.status());
        } catch {
          sendJson(response, 500, { error: 'updates-unavailable' });
        }
        return true;
      }
      const mediaMatch = /^\/api\/notes\/media\/([0-9a-f-]{36})$/.exec(
        url.pathname,
      );
      if (mediaMatch && request.method === 'GET') {
        try {
          const media = await options.notes.media(mediaMatch[1]!);
          if (!media) {
            sendJson(response, 404, { error: 'media-unavailable' });
            return true;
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
        return true;
      }
      const schemas = {
        '/api/notes/list': noteListRequestSchema,
        '/api/notes/load': noteLoadRequestSchema,
        '/api/notes/draft': noteDraftRequestSchema,
        '/api/notes/prepare': noteUpdateRequestSchema,
        '/api/notes/send': noteUpdateSendSchema,
        '/api/notes/reconcile': noteReconcileSchema,
      };
      const schema = schemas[url.pathname as keyof typeof schemas];
      if (!schema) {
        sendJson(response, 404, { error: 'not-found' });
        return true;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { error: 'method-not-allowed' });
        return true;
      }
      if (
        !origin ||
        !options.expectedOrigins.has(origin) ||
        !options.sessionToken ||
        request.headers['x-workspace-token'] !== options.sessionToken ||
        request.headers['content-type']?.split(';')[0] !== 'application/json'
      ) {
        sendJson(response, 403, { error: 'request-not-allowed' });
        return true;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of request) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += bytes.length;
        if (size > 100000) {
          sendJson(response, 413, { error: 'too-large' });
          return true;
        }
        chunks.push(bytes);
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        sendJson(response, 400, { error: 'invalid-json' });
        return true;
      }
      if (!schema.safeParse(parsed).success) {
        sendJson(response, 400, { error: 'invalid-request' });
        return true;
      }
      try {
        let result: unknown;
        if (url.pathname === '/api/notes/list')
          result = await options.notes.list(
            noteListRequestSchema.parse(parsed).deckId,
          );
        else if (url.pathname === '/api/notes/load') {
          const input = noteLoadRequestSchema.parse(parsed);
          result = await options.notes.load(input.deckId, input.noteId);
        } else if (url.pathname === '/api/notes/draft') {
          const input = noteDraftRequestSchema.parse(parsed);
          result = await options.notes.draft(
            input.loadId,
            input.expectedRevision,
          );
        } else if (url.pathname === '/api/notes/prepare')
          result = await options.notes.prepare(
            noteUpdateRequestSchema.parse(parsed),
          );
        else if (url.pathname === '/api/notes/send')
          result = await options.notes.send(
            noteUpdateSendSchema.parse(parsed).previewId,
          );
        else
          result = await options.notes.reconcile(
            noteReconcileSchema.parse(parsed).updateId,
          );
        sendJson(response, 200, result);
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        sendJson(response, message === 'Stale card revision.' ? 409 : 400, {
          error: 'update-blocked',
          message:
            error instanceof NoteUpdateError ||
            error instanceof DeliveryError ||
            error instanceof AudioDeliveryError
              ? error.message
              : message.includes('approval')
                ? 'Save, include, and approve this exact card revision before preparing an update.'
                : message === 'Stale card revision.'
                  ? 'The saved card revision changed. Refresh and review it again.'
                  : 'The note update could not proceed. Check Anki, approval, and selected audio; load the note again.',
        });
      }
      return true;
    }
    if (url.pathname === '/api/speech/settings') {
      if (!options.speechSettings) {
        sendJson(response, 503, { error: 'settings-unavailable' });
        return true;
      }
      if (request.method === 'GET') {
        sendJson(
          response,
          200,
          options.speechSettings.status(),
          options.sessionToken
            ? { 'X-Workspace-Token': options.sessionToken }
            : {},
        );
        return true;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { error: 'method-not-allowed' });
        return true;
      }
      if (
        !origin ||
        !options.expectedOrigins.has(origin) ||
        !options.sessionToken ||
        request.headers['x-workspace-token'] !== options.sessionToken ||
        request.headers['content-type']?.split(';')[0] !== 'application/json'
      ) {
        sendJson(response, 403, { error: 'request-not-allowed' });
        return true;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of request) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += bytes.length;
        if (size > 2048) {
          sendJson(response, 413, { error: 'too-large' });
          return true;
        }
        chunks.push(bytes);
      }
      try {
        const input = speechSettingsRequestSchema.safeParse(
          JSON.parse(Buffer.concat(chunks).toString('utf8')),
        );
        if (!input.success) {
          sendJson(response, 400, { error: 'invalid-settings-request' });
          return true;
        }
        sendJson(
          response,
          200,
          await options.speechSettings.action(input.data),
        );
      } catch (error) {
        sendJson(response, 400, {
          error:
            error instanceof SpeechSettingsError
              ? error.code
              : 'settings-request-failed',
        });
      }
      return true;
    }
    if (url.pathname.startsWith('/api/delivery/')) {
      if (!options.delivery) {
        sendJson(response, 503, { error: 'delivery-unavailable' });
        return true;
      }
      if (url.pathname === '/api/delivery/status' && request.method === 'GET') {
        try {
          sendJson(response, 200, await options.delivery.status());
        } catch {
          sendJson(response, 500, { error: 'delivery-storage-unavailable' });
        }
        return true;
      }
      if (
        !['/api/delivery/prepare', '/api/delivery/send'].includes(url.pathname)
      ) {
        sendJson(response, 404, { error: 'not-found' });
        return true;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { error: 'method-not-allowed' });
        return true;
      }
      if (
        !origin ||
        !options.expectedOrigins.has(origin) ||
        !options.sessionToken ||
        request.headers['x-workspace-token'] !== options.sessionToken ||
        request.headers['content-type']?.split(';')[0] !== 'application/json'
      ) {
        sendJson(response, 403, { error: 'request-not-allowed' });
        return true;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of request) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += bytes.length;
        if (size > 100_000) {
          sendJson(response, 413, { error: 'too-large' });
          return true;
        }
        chunks.push(bytes);
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        sendJson(response, 400, { error: 'invalid-json' });
        return true;
      }
      try {
        if (url.pathname === '/api/delivery/prepare') {
          const input = deliveryRequestSchema.safeParse(parsed);
          if (!input.success) {
            sendJson(response, 400, { error: 'invalid-request' });
            return true;
          }
          sendJson(response, 200, await options.delivery.prepare(input.data));
        } else {
          const input = deliveryConfirmSchema.safeParse(parsed);
          if (!input.success) {
            sendJson(response, 400, { error: 'invalid-request' });
            return true;
          }
          sendJson(
            response,
            200,
            await options.delivery.send(input.data.previewId),
          );
        }
      } catch (error) {
        sendJson(response, 400, {
          error: 'delivery-blocked',
          message:
            error instanceof DeliveryError
              ? error.message
              : 'Delivery unavailable. Check Anki, the selected collection/deck, approvals, and saved receipts.',
        });
      }
      return true;
    }
    const mediaKey = /^\/api\/audio\/([a-f0-9]{64})$/.exec(url.pathname)?.[1];
    if (mediaKey && options.audio) {
      if (request.method !== 'GET') {
        sendJson(response, 405, { error: 'method-not-allowed' });
        return true;
      }
      try {
        const media = await options.audio.media(mediaKey);
        if (!media) {
          sendJson(response, 404, { error: 'not-found' });
          return true;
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
      return true;
    }
    const cardRoute =
      /^\/api\/cards\/([0-9a-f-]{36})(?:\/(approval|audio-plan|audio-selection|audio-review|audio-prepare|audio-generate))?$/.exec(
        url.pathname,
      );
    const cardId = cardRoute?.[1];
    if (cardId) {
      const action = cardRoute?.[2] ?? 'update';
      if (
        request.method !== (action === 'update' ? 'PATCH' : 'POST') ||
        !options.workspace
      ) {
        sendJson(response, 405, { error: 'method-not-allowed' });
        return true;
      }
      if (
        !origin ||
        !options.expectedOrigins.has(origin) ||
        !options.sessionToken ||
        request.headers['x-workspace-token'] !== options.sessionToken ||
        request.headers['content-type']?.split(';')[0] !== 'application/json'
      ) {
        sendJson(response, 403, { error: 'request-not-allowed' });
        return true;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of request) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += bytes.length;
        if (size > 100_000) {
          sendJson(response, 413, { error: 'too-large' });
          return true;
        }
        chunks.push(bytes);
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        sendJson(response, 400, { error: 'invalid-json' });
        return true;
      }
      const input = (
        action === 'audio-generate'
          ? audioGenerateRequestSchema
          : action === 'audio-prepare'
            ? audioBatchRequestSchema
            : action === 'audio-selection'
              ? audioSelectionRequestSchema
              : action === 'update'
                ? updateCardRequestSchema
                : approveCardRequestSchema
      ).safeParse(parsed);
      if (!input.success) {
        sendJson(response, 400, { error: 'invalid-request' });
        return true;
      }
      try {
        if (
          ['audio-review', 'audio-prepare', 'audio-generate'].includes(action)
        ) {
          if (!options.audio) {
            sendJson(response, 503, { error: 'audio-unavailable' });
            return true;
          }
          const audio = options.audio;
          const ref = approveCardRequestSchema.parse({
            expectedRevision: input.data.expectedRevision,
            expectedContentHash:
              'expectedContentHash' in input.data
                ? input.data.expectedContentHash
                : undefined,
          });
          const execute = async () =>
            action === 'audio-review'
              ? await audio.review(
                  cardId,
                  ref.expectedRevision,
                  ref.expectedContentHash,
                )
              : action === 'audio-prepare'
                ? await audio.prepare(
                    cardId,
                    audioBatchRequestSchema.parse(input.data),
                  )
                : await audio.generate(
                    cardId,
                    audioGenerateRequestSchema.parse(input.data),
                  );
          const result = options.speechSettings
            ? await options.speechSettings.withCredentials(execute)
            : await execute();
          sendJson(response, 200, result);
          return true;
        }
        sendJson(
          response,
          200,
          action === 'approval'
            ? await options.workspace.approve(
                cardId,
                approveCardRequestSchema.parse(input.data),
              )
            : action === 'audio-plan'
              ? await options.workspace.audioPlan(
                  cardId,
                  approveCardRequestSchema.parse(input.data).expectedRevision,
                  approveCardRequestSchema.parse(input.data)
                    .expectedContentHash,
                )
              : action === 'audio-selection'
                ? await options.workspace.selectAudio(
                    cardId,
                    audioSelectionRequestSchema.parse(input.data),
                  )
                : await options.workspace.update(
                    cardId,
                    updateCardRequestSchema.parse(input.data),
                  ),
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        const audioError =
          error instanceof SpeechAllowanceError
            ? error.code
            : message === 'Speech provider is not configured.'
              ? 'speech-not-configured'
              : message === 'Speech allowance could not be verified.'
                ? 'allowance-check-failed'
                : message === 'Confirmed free speech allowance is unavailable.'
                  ? 'free-allowance-unavailable'
                  : message ===
                      'Audio preview expired. Prepare the batch again.'
                    ? 'audio-preview-expired'
                    : null;
        sendJson(
          response,
          message === 'Stale card revision.'
            ? 409
            : message === 'Card not found.'
              ? 404
              : 400,
          {
            error:
              message === 'Stale card revision.'
                ? 'stale-revision'
                : (audioError ?? 'invalid-card-or-storage'),
          },
        );
      }
      return true;
    }
    if (
      url.pathname === '/api/import/preview' ||
      url.pathname === '/api/import/save'
    ) {
      if (request.method !== 'POST' || !options.workspace) {
        sendJson(response, 405, { error: 'method-not-allowed' });
        return true;
      }
      if (
        !origin ||
        !options.expectedOrigins.has(origin) ||
        !options.sessionToken ||
        request.headers['x-workspace-token'] !== options.sessionToken ||
        request.headers['content-type']?.split(';')[0] !== 'application/json'
      ) {
        sendJson(response, 403, { error: 'request-not-allowed' });
        return true;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of request) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += bytes.length;
        if (size > 2_500_000) {
          sendJson(response, 413, { error: 'too-large' });
          return true;
        }
        chunks.push(bytes);
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        sendJson(response, 400, { error: 'invalid-json' });
        return true;
      }
      const input = (
        url.pathname === '/api/import/save'
          ? importRequestSchema.extend({
              selected: z.array(z.number().int().positive()),
            })
          : importRequestSchema
      ).safeParse(parsed);
      if (!input.success) {
        sendJson(response, 400, { error: 'invalid-request' });
        return true;
      }
      const preview = previewImport(input.data);
      if (url.pathname === '/api/import/preview') {
        sendJson(response, 200, preview);
        return true;
      }
      const selection = (parsed as Record<string, unknown>).selected;
      if (
        !Array.isArray(selection) ||
        !selection.every((value) => typeof value === 'number')
      ) {
        sendJson(response, 400, { error: 'invalid-selection' });
        return true;
      }
      try {
        sendJson(
          response,
          200,
          await options.workspace.add(preview, selection),
        );
      } catch {
        sendJson(response, 400, { error: 'invalid-selection-or-storage' });
      }
      return true;
    }
    if (request.method !== 'GET') {
      sendJson(response, 405, { error: 'method-not-allowed' });
      return true;
    }
    if (url.pathname === '/api/workspace' && options.workspace) {
      sendJson(
        response,
        200,
        workspaceSchema.parse(await options.workspace.read()),
        options.sessionToken
          ? { 'X-Workspace-Token': options.sessionToken }
          : {},
      );
      return true;
    }
    if (url.pathname === '/api/info' && options.info) {
      sendJson(response, 200, appInfoSchema.parse(options.info));
      return true;
    }
    if (url.pathname !== '/api/status') {
      sendJson(response, 404, { error: 'not-found' });
      return true;
    }
    const status = localWebStatusSchema.parse(await options.readStatus());
    sendJson(
      response,
      200,
      status,
      options.sessionToken ? { 'X-Workspace-Token': options.sessionToken } : {},
    );
    return true;
  };
}
