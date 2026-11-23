import { rm } from 'node:fs/promises';
import { closeDatabase } from '../../src/server/database';

/** Removes a test folder, closing its database first (Windows keeps open files locked). */
export async function removeFolder(path: string) {
  closeDatabase(path);
  await rm(path, { recursive: true, force: true });
}
