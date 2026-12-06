import { z } from 'zod';

export const importFormatSchema = z.enum(['paste', 'json', 'csv', 'tsv']);
export const importIssueSchema = z.strictObject({
  path: z.string(),
  message: z.string(),
});
export const importEntrySchema = z.strictObject({
  index: z.number().int().positive(),
  originalText: z.string(),
  fields: z.record(z.string(), z.unknown()).nullable(),
  issues: z.array(importIssueSchema),
});
export const importPreviewSchema = z.strictObject({
  entries: z.array(importEntrySchema),
});
export const approveCardRequestSchema = z.strictObject({
  expectedRevision: z.number().int().positive(),
  expectedContentHash: z.string().regex(/^[a-f0-9]{64}$/),
});
export type ImportFormat = z.infer<typeof importFormatSchema>;
export type ImportPreview = z.infer<typeof importPreviewSchema>;
export type ApproveCardRequest = z.infer<typeof approveCardRequestSchema>;
