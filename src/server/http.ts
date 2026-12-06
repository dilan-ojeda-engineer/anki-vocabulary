import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson } from './http-helpers';
import { handleNoteTypeRoute } from './note-type-routes';
import type { NoteTypeRouteOptions } from './note-type-routes';
import { handleMappedCardRoute } from './mapped-card-routes';
import type { MappedCardRouteOptions } from './mapped-card-routes';
import { appInfoSchema, localWebStatusSchema } from '../shared/local-web';
import type { AppInfo, LocalWebStatus } from '../shared/local-web';
import { SpeechSettingsError } from './speech-settings';
import type { SpeechSettingsService } from './speech-settings';
import { speechSettingsRequestSchema } from '../shared/speech-settings';
import { handlePreferenceRoute } from './preference-routes';
import type { PreferencesStore } from './preferences';

export type StatusReader = () => Promise<LocalWebStatus>;

export function createApiHandler(options: {
  expectedHosts: ReadonlySet<string>;
  expectedOrigins: ReadonlySet<string>;
  readStatus: StatusReader;
  sessionToken?: string;
  speechSettings?: SpeechSettingsService;
  noteTypes?: NoteTypeRouteOptions;
  mappedCards?: MappedCardRouteOptions;
  preferences?: PreferencesStore;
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
    if (request.method !== 'GET') {
      sendJson(response, 405, { error: 'method-not-allowed' });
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
