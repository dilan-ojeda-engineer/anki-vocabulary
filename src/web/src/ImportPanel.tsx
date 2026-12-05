import { useEffect, useRef, useState } from 'react';
import type { Workspace } from '../../shared/card-import';
import type { MappedWorkspace } from '../../shared/mapped-cards';
import { ImportCards } from './ImportCards';
import { MappedImport } from './MappedImport';
import {
  importChoices,
  readFailed,
  statusLabels,
  unavailable,
} from './noteTypeStatus';
import type { ImportChoice } from './noteTypeStatus';
import { StatusMessage } from './StatusMessage';
import type { Notice } from './StatusMessage';
import { useNoteTypes } from './useNoteTypes';

const englishCoach = 'english-coach';

/** Why only some note types, or none of the user's own, can be chosen. */
function choiceNotice(
  ankiConnected: boolean | null,
  failed: boolean,
  loading: boolean,
  choices: readonly ImportChoice[],
): Notice | null {
  if (ankiConnected === false) return unavailable;
  if (failed) return readFailed;
  if (loading && !choices.length)
    return { tone: 'info', text: 'Loading your note types…' };
  if (choices.some((choice) => !choice.mapping))
    return {
      tone: 'info',
      text: 'Greyed-out note types can’t be used yet: set up or review their structure in Note types. Cloze note types are not supported.',
    };
  return null;
}

/**
 * Import as a modal panel over the workspace. It stays mounted, so an
 * unsaved draft survives closing; Esc or Close closes it.
 */
export function ImportPanel({
  open,
  onClose,
  onSaved,
  ankiConnected,
  onMappedSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (workspace: Workspace, count: number) => void;
  /** null while the connection is still unknown. */
  ankiConnected: boolean | null;
  onMappedSaved: (workspace: MappedWorkspace, count: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState(englishCoach);
  // Read from Anki each time Import opens, so the statuses are current.
  const { list, mappings, failed, loading, reload } = useNoteTypes(
    open,
    ankiConnected,
  );
  const choices = ankiConnected && list ? importChoices(list, mappings) : [];
  const mapping =
    choices.find((choice) => choice.mapping?.id === selection)?.mapping ?? null;
  // A choice that became unusable is dropped, so it isn't picked again by itself later.
  if (selection !== englishCoach && !mapping && !loading)
    setSelection(englishCoach);
  const notice = choiceNotice(ankiConnected, failed, loading, choices);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // The heading of the import form that is showing.
      dialog
        .querySelector<HTMLElement>(':scope > div:not([hidden]) h2')
        ?.focus();
    } else if (!open && dialog.open) dialog.close();
  }, [open]);

  const choice = (
    <>
      <label>
        Note type
        <select
          value={mapping ? selection : englishCoach}
          onChange={(event) => setSelection(event.target.value)}
        >
          <option value={englishCoach}>English Coach (built in)</option>
          {choices.map((item) =>
            item.mapping ? (
              <option key={item.noteTypeId} value={item.mapping.id}>
                {item.name}
              </option>
            ) : (
              <option key={item.noteTypeId} value={item.noteTypeId} disabled>
                {`${item.name} – ${statusLabels[item.status]}`}
              </option>
            ),
          )}
        </select>
      </label>
      <StatusMessage notice={notice} />
      {failed && ankiConnected ? (
        <button type="button" className="secondary" onClick={reload}>
          Reload note types
        </button>
      ) : null}
    </>
  );

  return (
    <dialog
      ref={ref}
      className="import-dialog"
      aria-labelledby={mapping ? 'import-heading-mapped' : 'import-heading'}
      // Fired by Esc as well as close(); keeps App's state in step.
      onClose={onClose}
    >
      <div className="dialog-close">
        <button
          type="button"
          className="secondary"
          onClick={() => ref.current?.close()}
        >
          Close
        </button>
      </div>
      {/* English Coach stays mounted, so its draft survives switching types. */}
      <div hidden={!!mapping}>
        <ImportCards open={open} onSaved={onSaved} cardType={choice} />
      </div>
      {mapping ? (
        <div>
          <MappedImport
            key={mapping.id}
            mapping={mapping}
            cardType={choice}
            onSaved={onMappedSaved}
          />
        </div>
      ) : null}
    </dialog>
  );
}
