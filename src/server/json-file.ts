import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import type { z } from 'zod';

/**
 * Reads a JSON store. A missing file is the empty value; a malformed one
 * throws, so it fails closed instead of being overwritten.
 */
export async function readJsonFile<S extends z.ZodType>(
  path: string,
  schema: S,
  empty: z.output<S>,
): Promise<z.output<S>> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ENOENT'
    )
      return empty;
    throw error;
  }
  return schema.parse(JSON.parse(text));
}

/** Writes atomically: a temporary file, then a rename. */
export async function writeJsonFile(path: string, value: unknown) {
  const directory = dirname(path);
  await mkdir(directory, { recursive: true });
  const temporary = join(directory, `${basename(path)}-${randomUUID()}.tmp`);
  try {
    await writeFile(temporary, JSON.stringify(value), {
      encoding: 'utf8',
      flag: 'wx',
    });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

/** Runs store operations one at a time, so read-modify-write never interleaves. */
export class SerialQueue {
  private pending: Promise<unknown> = Promise.resolve();

  run<T>(work: () => Promise<T>): Promise<T> {
    const operation = this.pending.then(work);
    this.pending = operation.catch(() => undefined);
    return operation;
  }
}
