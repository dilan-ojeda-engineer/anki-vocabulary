import { appInfoSchema, localWebStatusSchema } from '../../shared/local-web';
import type { AppInfo, LocalWebStatus } from '../../shared/local-web';
import { importPreviewSchema } from '../../shared/card-import';
import type { ApproveCardRequest } from '../../shared/card-import';
import { speechSettingsSchema } from '../../shared/speech-settings';
import type { SpeechSettingsRequest } from '../../shared/speech-settings';
import {
  noteTypeListSchema,
  noteTypePreviewSchema,
} from '../../shared/note-types';
import type { NoteTypePreviewRequest } from '../../shared/note-types';
import { mappingListSchema, mappingSchema } from '../../shared/mappings';
import {
  mappedDeliveryPreviewSchema,
  mappedDeliveryResultSchema,
} from '../../shared/mapped-delivery';
import type { MappedDeliveryRequest } from '../../shared/mapped-delivery';
import {
  mappedNoteListSchema,
  mappedUpdatePreviewSchema,
  mappedUpdateResultSchema,
} from '../../shared/mapped-update';
import type { SaveMappingRequest } from '../../shared/mappings';
import {
  mappedAudioPreflightSchema,
  mappedAudioReviewSchema,
  mappedClearCountSchema,
  mappedClearResultSchema,
  mappedWorkspaceSchema,
} from '../../shared/mapped-cards';
import type {
  MappedAudioRequest,
  MappedCardUpdate,
  MappedImportRequest,
} from '../../shared/mapped-cards';

import { preferencesSchema } from '../../shared/preferences';
import type { PreferencesUpdate } from '../../shared/preferences';

let workspaceToken: string | null = null;

export class WorkspaceConflictError extends Error {}
export class AudioRequestError extends Error {}
/** A mapping or mapped-card request the server refused, with its reason. */
export class MappedRequestError extends Error {}
export async function getSpeechSettings() {
  const response = await fetch('/api/speech/settings', { cache: 'no-store' });
  if (!response.ok)
    throw new Error(
      'Speech settings are unavailable. Restart the local server to load the settings feature.',
    );
  workspaceToken = response.headers.get('x-workspace-token') ?? workspaceToken;
  return speechSettingsSchema.parse(await response.json());
}
export async function updateSpeechSettings(input: SpeechSettingsRequest) {
  return speechSettingsSchema.parse(await post('/api/speech/settings', input));
}

export async function getAppInfo(): Promise<AppInfo> {
  const response = await fetch('/api/info', {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('App information is unavailable.');
  return appInfoSchema.parse(await response.json());
}

export async function getLocalWebStatus(): Promise<LocalWebStatus> {
  const response = await fetch('/api/status', {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Local status request failed.');
  workspaceToken = response.headers.get('x-workspace-token') ?? workspaceToken;
  return localWebStatusSchema.parse(await response.json());
}

/** Note types of the connected collection; throws when Anki is unavailable. */
export async function getNoteTypes() {
  const response = await fetch('/api/note-types', { cache: 'no-store' });
  if (!response.ok) throw new Error('Note types are unavailable.');
  return noteTypeListSchema.parse(await response.json());
}

/** Renders one card template into sandboxed front and back documents. */
export async function previewNoteType(input: NoteTypePreviewRequest) {
  return noteTypePreviewSchema.parse(
    await post('/api/note-types/preview', input),
  );
}

export async function getMappings() {
  const response = await fetch('/api/mappings', { cache: 'no-store' });
  if (!response.ok) throw new Error('Saved mappings are unavailable.');
  return mappingListSchema.parse(await response.json());
}

export async function saveMapping(input: SaveMappingRequest) {
  return mappingSchema.parse(await post('/api/mappings', input));
}

export async function getMappedCards() {
  const response = await fetch('/api/mapped-cards', { cache: 'no-store' });
  if (!response.ok) throw new Error('Mapped cards could not be loaded.');
  return mappedWorkspaceSchema.parse(await response.json());
}

export async function previewMappedImport(input: MappedImportRequest) {
  return importPreviewSchema.parse(
    await post('/api/mapped-cards/import/preview', input),
  );
}

export async function saveMappedImport(
  input: MappedImportRequest,
  selected: number[],
) {
  return mappedWorkspaceSchema.parse(
    await post('/api/mapped-cards/import/save', { ...input, selected }),
  );
}

export async function updateMappedCard(id: string, input: MappedCardUpdate) {
  return mappedWorkspaceSchema.parse(
    await post(`/api/mapped-cards/${id}`, input, 'PATCH'),
  );
}

export async function approveMappedCard(id: string, input: ApproveCardRequest) {
  return mappedWorkspaceSchema.parse(
    await post(`/api/mapped-cards/${id}/approval`, input),
  );
}

/** Deletes the card from the app only; Anki is not touched. */
export async function deleteMappedCard(id: string, expectedRevision: number) {
  return mappedWorkspaceSchema.parse(
    await post(`/api/mapped-cards/${id}/delete`, { expectedRevision }),
  );
}

export async function previewMappedCard(id: string, templateIndex: number) {
  return noteTypePreviewSchema.parse(
    await post(`/api/mapped-cards/${id}/preview`, { templateIndex }),
  );
}

export async function moveMappedCards(
  fromMappingId: string,
  toMappingId: string,
) {
  return mappedWorkspaceSchema.parse(
    await post('/api/mapped-cards/move', { fromMappingId, toMappingId }),
  );
}

type CardRef = { expectedRevision: number; expectedContentHash: string };

export async function reviewMappedAudio(id: string, ref: CardRef) {
  return mappedAudioReviewSchema.parse(
    await post(`/api/mapped-cards/${id}/audio`, ref),
  );
}

/** Which clips to make; without one, every included clip still missing. */
export type MappedAudioChoice = Pick<
  MappedAudioRequest,
  'mode' | 'placementIds'
>;

export async function prepareMappedAudio(
  id: string,
  ref: CardRef,
  choice: MappedAudioChoice = {},
) {
  return mappedAudioPreflightSchema.parse(
    await post(`/api/mapped-cards/${id}/audio-prepare`, { ...ref, ...choice }),
  );
}

export async function generateMappedAudio(
  id: string,
  ref: CardRef,
  preflightId: string,
  choice: MappedAudioChoice = {},
) {
  return mappedAudioReviewSchema.parse(
    await post(`/api/mapped-cards/${id}/audio-generate`, {
      ...ref,
      ...choice,
      preflightId,
    }),
  );
}

export async function selectMappedAudio(
  id: string,
  ref: CardRef,
  placementIds: string[],
) {
  return mappedWorkspaceSchema.parse(
    await post(`/api/mapped-cards/${id}/audio-selection`, {
      ...ref,
      placementIds,
    }),
  );
}

export async function getMappedDeliveryStatus() {
  const response = await fetch('/api/mapped-cards/delivery/status', {
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Mapped delivery receipts unavailable.');
  return mappedDeliveryResultSchema.parse(await response.json());
}

export async function prepareMappedDelivery(input: MappedDeliveryRequest) {
  return mappedDeliveryPreviewSchema.parse(
    await post('/api/mapped-cards/delivery/prepare', input),
  );
}

export async function sendMappedDelivery(previewId: string) {
  return mappedDeliveryResultSchema.parse(
    await post('/api/mapped-cards/delivery/send', {
      previewId,
      reviewed: true,
    }),
  );
}

export async function listMappedNotes() {
  const response = await fetch('/api/mapped-cards/notes', {
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Mapped notes could not be loaded.');
  return mappedNoteListSchema.parse(await response.json());
}

export async function prepareMappedUpdate(cardId: string) {
  return mappedUpdatePreviewSchema.parse(
    await post('/api/mapped-cards/notes/prepare', { cardId }),
  );
}

export async function sendMappedUpdate(previewId: string) {
  return mappedUpdateResultSchema.parse(
    await post('/api/mapped-cards/notes/send', { previewId, reviewed: true }),
  );
}

async function post(
  url: string,
  body: unknown,
  method: 'POST' | 'PATCH' = 'POST',
): Promise<unknown> {
  if (!workspaceToken) throw new Error('Workspace session is unavailable.');
  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Workspace-Token': workspaceToken,
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (response.status === 409)
    throw new WorkspaceConflictError('The card revision is stale.');
  if (!response.ok) {
    const data: unknown = await response.json().catch(() => null);
    const code =
      data && typeof data === 'object' && 'error' in data ? data.error : null;
    const message =
      code === 'credential-validation-failed'
        ? 'The key could not be validated. Check the key, account permissions, and connection. Your previous saved key was kept.'
        : code === 'credential-storage-failed'
          ? 'Secure key storage failed. No plaintext fallback was used.'
          : code === 'invalid-credential' || code === 'invalid-settings-request'
            ? 'Enter a valid API key. No key was saved.'
            : code === 'speech-not-configured'
              ? 'Open Speech settings and validate/save your ElevenLabs key. No server restart is needed.'
              : code === 'speech-account-access-denied'
                ? 'ElevenLabs denied the account check (401/403). Check that the key is valid and has account/subscription read permission, then check or replace it in Speech settings. No audio was generated.'
                : code === 'speech-account-rate-limited'
                  ? 'ElevenLabs rate-limited the account check. Wait and try again. No audio was generated.'
                  : code === 'allowance-check-failed'
                    ? 'Could not verify ElevenLabs allowance. Check the connection and account access, then try again. No audio was generated.'
                    : code === 'free-allowance-unavailable'
                      ? 'Available free allowance could not cover this request. No paid fallback was used.'
                      : code === 'audio-preview-expired'
                        ? 'Audio preview expired. Prepare this batch again.'
                        : null;
    if (
      typeof code === 'string' &&
      code.startsWith('mapping-') &&
      data &&
      typeof data === 'object' &&
      'message' in data &&
      typeof data.message === 'string' &&
      data.message.length <= 1000
    )
      throw new MappedRequestError(data.message);
    if (message) throw new AudioRequestError(message);
    throw new Error('Workspace request failed.');
  }
  return response.json();
}

export async function getPreferences() {
  const response = await fetch('/api/preferences', { cache: 'no-store' });
  if (!response.ok) throw new Error('Preferences are unavailable.');
  workspaceToken = response.headers.get('x-workspace-token') ?? workspaceToken;
  return preferencesSchema.parse(await response.json());
}
export async function savePreferences(change: PreferencesUpdate) {
  return preferencesSchema.parse(await post('/api/preferences', change));
}

/** How many sent cards Clear sent cards would remove now. */
export async function getClearableCount() {
  const response = await fetch('/api/mapped-cards/clear', {
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Sent cards could not be counted.');
  return mappedClearCountSchema.parse(await response.json()).clearable;
}
export async function clearSentCards() {
  return mappedClearResultSchema.parse(
    await post('/api/mapped-cards/clear', { confirmed: true }),
  ).cleared;
}
