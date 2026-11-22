import { createHash } from 'node:crypto';
import { managedFields } from '../shared/mapped-cards';
import type { MappedFields } from '../shared/mapped-cards';
import type { Mapping } from '../shared/mappings';
import { escapeAnki } from './anki-template';
import type { NoteTypeDetail } from './note-type-service';
import { renderTemplate, rendersContent } from './template-render';

/**
 * The reviewed content (MAPPED_NOTE_TYPES.md): profile version, mapping ID,
 * fingerprint, and every managed field in order, including empty values.
 * Audio and ignored fields are not part of it.
 */
export function mappedContentHash(
  mapping: Mapping,
  fields: MappedFields,
): string {
  const values = managedFields(mapping).map((field) => [
    field.name,
    fields[field.name] ?? '',
  ]);
  return createHash('sha256')
    .update(
      JSON.stringify({
        profileVersion: 'mapped-1',
        mappingId: mapping.id,
        fingerprint: mapping.fingerprint,
        fields: values,
      }),
    )
    .digest('hex');
}

/**
 * Every field of the note type as Anki field HTML: text escaped with line
 * breaks as <br>, list entries joined by <br>, audio fields from `audio`
 * (sound tags), and ignored fields empty.
 */
export function ankiFieldValues(
  mapping: Mapping,
  fields: MappedFields,
  audio: Readonly<Record<string, string>> = {},
): Record<string, string> {
  return Object.fromEntries(
    mapping.fields.map((field) => {
      if (field.role === 'audio') return [field.name, audio[field.name] ?? ''];
      if (field.role === 'ignored') return [field.name, ''];
      const value = fields[field.name] ?? '';
      return [
        field.name,
        Array.isArray(value)
          ? value.map(escapeAnki).join('<br>')
          : escapeAnki(value),
      ];
    }),
  );
}

/** True when at least one card template's front has content, so Anki makes a card. */
export function makesACard(
  noteType: NoteTypeDetail,
  values: Readonly<Record<string, string>>,
): boolean {
  return noteType.templates.some((template) =>
    rendersContent(renderTemplate(template.questionHtml, values).html),
  );
}
