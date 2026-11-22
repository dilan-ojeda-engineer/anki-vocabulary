import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  AnkiConnectError,
  operationHandleSchema,
} from '../integrations/anki/client';
import type { AnkiConnectClient } from '../integrations/anki/client';

const sha = (value: Uint8Array) =>
  createHash('sha256').update(value).digest('hex');
const mediaSchema = z.strictObject({
  filename: z.string(),
  data: z.string().max(30_000_000),
});

export class MediaError extends Error {}

/**
 * Stores one clip in Anki's media folder and reads it back. An existing file
 * with the same name must have the same bytes; nothing is ever overwritten.
 */
export async function storeMedia(
  anki: AnkiConnectClient,
  clip: { filename: string; bytes: Uint8Array; checksum: string },
  session: string,
): Promise<void> {
  const { filename, bytes, checksum } = clip;
  try {
    const existing = await anki.call(
      'media.get',
      { filename, session },
      mediaSchema,
    );
    if (
      existing.filename !== filename ||
      sha(Buffer.from(existing.data, 'base64')) !== checksum
    )
      throw new MediaError('Existing media differs; no overwrite is allowed.');
    return;
  } catch (error) {
    if (!(error instanceof AnkiConnectError && error.remoteType === 'notFound'))
      throw error;
  }
  const handle = await anki.call(
    'media.store',
    {
      filename,
      source: { data: Buffer.from(bytes).toString('base64') },
      collision: 'error',
      session,
    },
    operationHandleSchema,
    true,
  );
  const stored = await anki.wait(
    handle,
    session,
    z.strictObject({
      filename: z.string(),
      status: z.literal('stored'),
      sha256: z.string(),
    }),
  );
  if (stored.filename !== filename || stored.sha256 !== checksum)
    throw new MediaError('Uploaded media could not be verified.');
  const readback = await anki.call(
    'media.get',
    { filename, session },
    mediaSchema,
  );
  if (
    readback.filename !== filename ||
    sha(Buffer.from(readback.data, 'base64')) !== checksum
  )
    throw new MediaError('Uploaded media checksum differs.');
}
