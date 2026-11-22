import { useEffect, useRef, useState } from 'react';
import type { Workspace } from '../../shared/card-import';
import type { MappedWorkspace } from '../../shared/mapped-cards';
import type { Mapping } from '../../shared/mappings';
import { ImportCards } from './ImportCards';
import { MappedImport } from './MappedImport';

/** The newest mapping of each note type; older versions are read only. */
function latestPerNoteType(mappings: readonly Mapping[]): Mapping[] {
  const latest = new Map<string, Mapping>();
  for (const mapping of mappings)
    latest.set(`${mapping.ankiProfile}\n${mapping.noteTypeId}`, mapping);
  return [...latest.values()];
}

/**
 * Import as a modal panel over the workspace. It stays mounted, so an
 * unsaved draft survives closing; Esc or Close closes it.
 */
export function ImportPanel({
  open,
  onClose,
  onSaved,
  mappings,
  onMappedSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (workspace: Workspace, count: number) => void;
  /** Saved mappings; each note type's newest one can receive cards. */
  mappings: readonly Mapping[];
  onMappedSaved: (workspace: MappedWorkspace, count: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [cardType, setCardType] = useState('english-coach');
  const choices = latestPerNoteType(mappings);
  const mapping = choices.find((item) => item.id === cardType);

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

  const choice = choices.length ? (
    <label>
      Card type
      <select
        value={mapping ? cardType : 'english-coach'}
        onChange={(event) => setCardType(event.target.value)}
      >
        <option value="english-coach">English Coach (built in)</option>
        {choices.map((item) => (
          <option key={item.id} value={item.id}>
            {item.noteTypeName} (mapped)
          </option>
        ))}
      </select>
    </label>
  ) : null;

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
