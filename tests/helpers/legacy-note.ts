import { createHash } from 'node:crypto';
import { dataRootOf } from '../../src/server/database';
import { digest } from '../../src/server/digest';
import { tamper } from './database';
import { ankiFields, layoutV1, layoutV2 } from '../../src/server/anki-template';
import type { Workspace } from '../../src/shared/card-import';
import type { fakeAnki } from './fake-anki';

type FakeState = ReturnType<typeof fakeAnki>['state'];

/**
 * Turns a delivered note into a layout-v1 note on a v1 note type, as AV-034
 * created them, and points its saved receipt there. The collection is left
 * with only the v1 note type, like a collection from before AV-037.
 */
export function makeLegacyV1(
  state: FakeState,
  deliveryDirectory: string,
  card: Workspace['cards'][number],
) {
  const current = state.models.find((model) =>
    String(model.name).startsWith(layoutV2.modelPrefix),
  )!;
  const legacy = {
    ...current,
    id: '9',
    name: String(current.name).replace(
      layoutV2.modelPrefix,
      layoutV1.modelPrefix,
    ),
    fields: layoutV1.fieldNames.map((name) => ({ name })),
  };
  state.models = [legacy];
  const note = state.notes.find((item) => item.fields.AvSourceId === card.id)!;
  const audio = Object.fromEntries(
    Object.entries(note.fields).filter(([name]) => name.startsWith('Audio')),
  );
  note.fields = { ...ankiFields(card, {}, layoutV1), ...audio };
  note.noteType = { id: legacy.id, name: legacy.name };
  note.tags = ['anki-vocabulary', layoutV1.tag];

  // Point the saved receipt at the legacy note, as AV-034 recorded it.
  tamper(
    dataRootOf(deliveryDirectory),
    `UPDATE deliveries SET note_type_id = ?, fields_hash = ?, payload_hash = ?
     WHERE card_id = ?`,
    legacy.id,
    digest(note.fields),
    createHash('sha256').update(JSON.stringify(note.fields)).digest('hex'),
    card.id,
  );
  return note;
}
