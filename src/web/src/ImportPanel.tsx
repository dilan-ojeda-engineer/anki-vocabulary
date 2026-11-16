import { useEffect, useRef } from 'react';
import type { Workspace } from '../../shared/card-import';
import { ImportCards } from './ImportCards';

/**
 * Import as a modal panel over the workspace. It stays mounted, so an
 * unsaved draft survives closing; Esc or Close closes it.
 */
export function ImportPanel({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (workspace: Workspace, count: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('h2')?.focus();
    } else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="import-dialog"
      aria-labelledby="import-heading"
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
      <ImportCards open={open} onSaved={onSaved} />
    </dialog>
  );
}
