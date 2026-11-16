import type { Workspace } from '../shared/card-import';
import { coachFieldSchema } from '../shared/card-display';

export const sourceFields = [
  'Target',
  'FrontExample',
  'Meaning',
  'Category',
  'IrregularForms',
  'NativePronunciation',
  'SpanishPronunciation',
  'Example1',
  'Example2',
  'Example3',
  'Example4',
  'Example5',
  'Chunks',
  'UsageNote',
  'Alternatives',
  'SpanishTranslation',
];
const audioFields = [
  'AudioTarget',
  'AudioFrontExample',
  'AudioExample1',
  'AudioExample2',
  'AudioExample3',
  'AudioExample4',
  'AudioExample5',
];

/**
 * An app-owned note type layout. Each version has its own note type in Anki,
 * so existing notes keep their layout until they are explicitly migrated.
 */
export type NoteLayout = {
  /** Note type name before the workspace namespace. */
  modelPrefix: string;
  fieldNames: readonly string[];
  tag: string;
};

/** Layout v1 (AV-034): also copies revision, content hash, and content into Anki. */
export const layoutV1: NoteLayout = {
  modelPrefix: 'AV_EnglishCoach_v1_',
  fieldNames: [
    'AvSourceId',
    'AvRevision',
    'AvContentHash',
    'AvProfileVersion',
    'AvContent',
    ...sourceFields,
    ...audioFields,
  ],
  tag: 'english-coach-v1',
};

/**
 * Layout v2 (AV-037), used for new notes: only the source identity and the
 * profile version stay in Anki; revision and hashes live in the app's receipts.
 * AvSourceId stays first because Anki's duplicate check uses the first field.
 */
export const layoutV2: NoteLayout = {
  modelPrefix: 'AV_EnglishCoach_v2_',
  fieldNames: [
    'AvSourceId',
    ...sourceFields,
    ...audioFields,
    'AvProfileVersion',
  ],
  tag: 'english-coach-v2',
};

export const noteLayouts: readonly NoteLayout[] = [layoutV1, layoutV2];
/** The layout new notes use. */
export const currentLayout = layoutV2;
export const audioFieldName = (placement: string) =>
  placement === 'target'
    ? 'AudioTarget'
    : placement === 'frontExample'
      ? 'AudioFrontExample'
      : `AudioExample${Number(placement.split(':')[1]) + 1}`;
// One table drives both directions. '&' comes first so escaping never re-escapes.
const entityPairs = [
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;'],
  ['[', '&#91;'],
  [']', '&#93;'],
] as const;
export const escapeAnki = (text: string) =>
  entityPairs
    .reduce((html, [char, entity]) => html.replaceAll(char, entity), text)
    .replaceAll('\n', '<br>');
const decoded = new Map<string, string>(
  entityPairs.map(([char, entity]) => [entity, char]),
);
const entityPattern = new RegExp(
  entityPairs.map(([, entity]) => entity).join('|'),
  'g',
);
/**
 * Reverses escapeAnki. Line breaks first, then entities in one pass, so
 * escaped text such as "&lt;br&gt;" or "&amp;lt;" comes back literally.
 */
const unescapeAnki = (html: string) =>
  html
    .replaceAll('<br>', '\n')
    .replace(entityPattern, (entity) => decoded.get(entity)!);
export const ankiTemplate = {
  name: 'English Coach',
  questionHtml:
    '<div class="target">{{Target}} {{AudioTarget}}</div><p>“{{FrontExample}}” {{AudioFrontExample}}</p><p>What does this expression mean?</p>',
  answerHtml:
    '<b>Meaning:</b><div>{{Meaning}}</div><b>Category:</b><div>{{Category}}</div>{{#IrregularForms}}<b>Irregular Forms:</b><div>{{IrregularForms}}</div>{{/IrregularForms}}<b>Pronunciation tip:</b><div>Native English:</div><div>{{NativePronunciation}}</div><div>For Spanish speakers:</div><div>{{SpanishPronunciation}}</div><b>More examples:</b>' +
    [1, 2, 3, 4, 5]
      .map(
        (i) =>
          `{{#Example${i}}}<div>• {{Example${i}}} {{AudioExample${i}}}</div>{{/Example${i}}}`,
      )
      .join('') +
    '<b>Common collocations/chunks:</b><div>{{Chunks}}</div><b>Common mistake and usage note:</b><div>{{UsageNote}}</div><b>Natural alternatives:</b><div>{{Alternatives}}</div><b>Spanish Translation:</b><div>{{SpanishTranslation}}</div>',
};
export const ankiCss =
  '.card { font-family: Arial, sans-serif; font-size: 20px; text-align: left; line-height: 1.6; } .target { font-size: 30px; font-weight: bold; } b { display: block; margin-top: 14px; }';

const textFields = {
  target: 'Target',
  frontExample: 'FrontExample',
  meaning: 'Meaning',
  category: 'Category',
  irregularForms: 'IrregularForms',
  nativePronunciation: 'NativePronunciation',
  spanishPronunciation: 'SpanishPronunciation',
  usageNote: 'UsageNote',
  spanishTranslation: 'SpanishTranslation',
};
const bulletFields = { chunks: 'Chunks', alternatives: 'Alternatives' };
const bullet = '• ';

/** The teaching fields as Anki stores them; the same in every layout. */
export function teachingFields(input: unknown): Record<string, string> {
  const fields = coachFieldSchema.parse(input);
  const result: Record<string, string> = Object.fromEntries(
    sourceFields.map((name) => [name, '']),
  );
  for (const [key, name] of Object.entries(textFields))
    result[name] = escapeAnki(String(fields[key] ?? ''));
  for (const [index, text] of (fields.examples as string[]).entries())
    result[`Example${index + 1}`] = escapeAnki(text);
  for (const [key, name] of Object.entries(bulletFields))
    result[name] = (fields[key] as string[])
      .map((text) => `${bullet}${escapeAnki(text)}`)
      .join('<br>');
  return result;
}

export function ankiFields(
  card: Workspace['cards'][number],
  audio: Record<string, string>,
  layout: NoteLayout,
) {
  const fields = coachFieldSchema.parse(card.fields);
  const values: Record<string, string> = {
    AvSourceId: card.id,
    AvRevision: String(card.revision),
    AvContentHash: card.contentHash,
    AvProfileVersion: card.profileVersion,
    AvContent: Buffer.from(JSON.stringify(fields)).toString('base64'),
    ...teachingFields(fields),
  };
  const result: Record<string, string> = Object.fromEntries(
    layout.fieldNames.map((name) => [name, values[name] ?? '']),
  );
  for (const [placement, filename] of Object.entries(audio))
    result[audioFieldName(placement)] = `[sound:${filename}]`;
  return result;
}

/**
 * Reads the teaching content back from a note's fields. Only a candidate:
 * callers must check it against the delivery receipt and re-encode it.
 */
export function coachFieldsFromNote(
  note: Record<string, string>,
): Record<string, unknown> {
  const text = (name: string) => unescapeAnki(note[name] ?? '');
  const fields: Record<string, unknown> = {};
  for (const [key, name] of Object.entries(textFields))
    fields[key] = text(name);
  if (fields.irregularForms === '') fields.irregularForms = null;
  fields.examples = [1, 2, 3, 4, 5]
    .map((index) => text(`Example${index}`))
    .filter(Boolean);
  // Items are joined as "• a<br>• b"; an item may itself contain "<br>".
  for (const [key, name] of Object.entries(bulletFields)) {
    const html = note[name] ?? '';
    fields[key] = html.startsWith(bullet)
      ? html.slice(bullet.length).split(`<br>${bullet}`).map(unescapeAnki)
      : [];
  }
  return fields;
}
