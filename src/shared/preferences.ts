import { z } from 'zod';

const importFormatSchema = z.enum(['paste', 'json', 'csv', 'tsv']);

/** Saved preferences. Never secrets, and never an authorization to send. */
export const preferencesSchema = z.strictObject({
  importFormat: importFormatSchema.nullable(),
  /** The last deck name, shown only as a hint; never preselected for sending. */
  lastDeck: z.string().min(1).max(500).nullable(),
});
export type Preferences = z.infer<typeof preferencesSchema>;

export const preferencesUpdateSchema = z.strictObject({
  importFormat: importFormatSchema.optional(),
  lastDeck: z.string().min(1).max(500).optional(),
});
export type PreferencesUpdate = z.infer<typeof preferencesUpdateSchema>;
