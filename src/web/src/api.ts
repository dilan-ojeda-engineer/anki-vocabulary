import { z } from 'zod';
import { appInfoSchema, localWebStatusSchema } from '../../shared/local-web';
import type { AppInfo, LocalWebStatus } from '../../shared/local-web';
import { importPreviewSchema, workspaceSchema } from '../../shared/card-import';
import type {
  ApproveCardRequest,
  ImportRequest,
  UpdateCardRequest,
} from '../../shared/card-import';
import { audioPlanSchema } from '../../shared/audio-plan';
import type { AudioSelectionRequest } from '../../shared/audio-plan';
import {
  audioReviewSchema,
  audioPreflightSchema,
} from '../../shared/audio-generation';
import type {
  AudioBatchRequest,
  AudioGenerateRequest,
} from '../../shared/audio-generation';
import {
  deliveryPreviewSchema,
  deliveryStatusSchema,
} from '../../shared/delivery';
import type { DeliveryRequest } from '../../shared/delivery';
import { speechSettingsSchema } from '../../shared/speech-settings';
import type { SpeechSettingsRequest } from '../../shared/speech-settings';
import {
  noteListSchema,
  noteLoadedSchema,
  noteUpdatePreviewSchema,
  noteUpdateResultSchema,
  noteUpdateStatusSchema,
} from '../../shared/note-update';
import type { NoteUpdateRequest } from '../../shared/note-update';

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
  mappedWorkspaceSchema,
} from '../../shared/mapped-cards';
import type {
  MappedCardUpdate,
  MappedImportRequest,
} from '../../shared/mapped-cards';

import { preferencesSchema } from '../../shared/preferences';
import type { PreferencesUpdate } from '../../shared/preferences';

let workspaceToken: string | null = null;

export class WorkspaceConflictError extends Error {}
export class AudioRequestError extends Error {}
export class DeliveryRequestError extends Error {}
export class NoteUpdateRequestError extends Error {}
/** A mapping or mapped-card request the server refused, with its reason. */
export class MappedRequestError extends Error {}
export async function listNotes(deckId: string) {
  return noteListSchema.parse(await post('/api/notes/list', { deckId }));
}
export async function loadNote(deckId: string, noteId: string) {
  return noteLoadedSchema.parse(
    await post('/api/notes/load', { deckId, noteId }),
  );
}
export async function restoreNoteDraft(
  loadId: string,
  expectedRevision: number,
) {
  return workspaceSchema.parse(
    await post('/api/notes/draft', { loadId, expectedRevision }),
  );
}
export async function prepareNoteUpdate(input: NoteUpdateRequest) {
  return noteUpdatePreviewSchema.parse(await post('/api/notes/prepare', input));
}
export async function sendNoteUpdate(previewId: string) {
  return noteUpdateResultSchema.parse(
    await post('/api/notes/send', { previewId, reviewed: true }),
  );
}
export async function reconcileNoteUpdate(updateId: string) {
  return noteUpdateResultSchema.parse(
    await post('/api/notes/reconcile', { updateId }),
  );
}
export async function getNoteUpdates() {
  const response = await fetch('/api/notes/status', { cache: 'no-store' });
  if (!response.ok) throw new Error('Saved note updates unavailable.');
  return noteUpdateStatusSchema.parse(await response.json());
}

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

export async function getDeliveryStatus() {
  const response = await fetch('/api/delivery/status', { cache: 'no-store' });
  if (!response.ok)
    throw new DeliveryRequestError(
      'Saved delivery receipts could not be loaded.',
    );
  return deliveryStatusSchema.parse(await response.json());
}
export async function prepareDelivery(input: DeliveryRequest) {
  return deliveryPreviewSchema.parse(
    await post('/api/delivery/prepare', input),
  );
}
export async function sendDelivery(previewId: string) {
  return deliveryStatusSchema.parse(
    await post('/api/delivery/send', { previewId, reviewed: true }),
  );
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

export async function previewCards(input: ImportRequest) {
  return importPreviewSchema.parse(await post('/api/import/preview', input));
}

export async function saveCards(input: ImportRequest, selected: number[]) {
  return workspaceSchema.parse(
    await post('/api/import/save', { ...input, selected }),
  );
}

export async function updateCard(id: string, input: UpdateCardRequest) {
  return workspaceSchema.parse(await post(`/api/cards/${id}`, input, 'PATCH'));
}

export async function approveCard(id: string, input: ApproveCardRequest) {
  return workspaceSchema.parse(await post(`/api/cards/${id}/approval`, input));
}

export async function getAudioPlan(id: string, input: ApproveCardRequest) {
  return audioPlanSchema.parse(
    await post(`/api/cards/${id}/audio-plan`, input),
  );
}
export async function getAudioReview(id: string, input: ApproveCardRequest) {
  return audioReviewSchema.parse(
    await post(`/api/cards/${id}/audio-review`, input),
  );
}
export async function prepareAudio(id: string, input: AudioBatchRequest) {
  return audioPreflightSchema.parse(
    await post(`/api/cards/${id}/audio-prepare`, input),
  );
}
export async function generateAudio(id: string, input: AudioGenerateRequest) {
  return audioReviewSchema.parse(
    await post(`/api/cards/${id}/audio-generate`, input),
  );
}

// Selection saves still on their way to the server, per card.
const selectionsInFlight = new Map<string, number>();

/** True while a selection save for the card has not finished. */
export function selectionInFlight(id: string) {
  return (selectionsInFlight.get(id) ?? 0) > 0;
}

export async function selectAudio(id: string, input: AudioSelectionRequest) {
  selectionsInFlight.set(id, (selectionsInFlight.get(id) ?? 0) + 1);
  try {
    return workspaceSchema.parse(
      await post(`/api/cards/${id}/audio-selection`, input),
    );
  } finally {
    selectionsInFlight.set(id, selectionsInFlight.get(id)! - 1);
  }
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

export async function prepareMappedAudio(id: string, ref: CardRef) {
  return mappedAudioPreflightSchema.parse(
    await post(`/api/mapped-cards/${id}/audio-prepare`, ref),
  );
}

export async function generateMappedAudio(
  id: string,
  ref: CardRef,
  preflightId: string,
) {
  return mappedAudioReviewSchema.parse(
    await post(`/api/mapped-cards/${id}/audio-generate`, {
      ...ref,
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

export async function getWorkspace() {
  const response = await fetch('/api/workspace', { cache: 'no-store' });
  if (!response.ok) throw new Error('Workspace could not be loaded.');
  workspaceToken = response.headers.get('x-workspace-token');
  if (!workspaceToken) throw new Error('Workspace session is unavailable.');
  return workspaceSchema.parse(await response.json());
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
      code === 'update-blocked' &&
      data &&
      typeof data === 'object' &&
      'message' in data &&
      typeof data.message === 'string' &&
      data.message.length <= 500
    )
      throw new NoteUpdateRequestError(data.message);
    if (
      code === 'delivery-blocked' &&
      data &&
      typeof data === 'object' &&
      'message' in data &&
      typeof data.message === 'string' &&
      data.message.length <= 300
    )
      throw new DeliveryRequestError(data.message);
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

const clearableSchema = z.strictObject({ clearable: z.number().int().min(0) });
const clearedSchema = z.strictObject({ cleared: z.number().int().min(0) });
/** How many sent cards Clear sent cards would clear now. */
export async function getClearableCount() {
  const response = await fetch('/api/cards/clear', { cache: 'no-store' });
  if (!response.ok) throw new Error('Sent cards could not be counted.');
  return clearableSchema.parse(await response.json()).clearable;
}
export async function clearSentCards() {
  return clearedSchema.parse(
    await post('/api/cards/clear', { confirmed: true }),
  ).cleared;
}
