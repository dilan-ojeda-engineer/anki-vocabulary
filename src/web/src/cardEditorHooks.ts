import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

/** The note under the header that says why Focus review is disabled. */
export const focusReasonId = 'focus-review-reason';

/** Tells App about unsaved edits, and asks before the page reloads or closes. */
export function useUnsavedGuard(
  dirty: boolean,
  onDirtyChange: (dirty: boolean) => void,
) {
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const protectDraft = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', protectDraft);
    return () => window.removeEventListener('beforeunload', protectDraft);
  }, [dirty]);
}

/**
 * Where the cursor goes on the open card: the heading after Previous/Next,
 * the first field when the editor opens. Returns openEditor, which shows the
 * fields if needed and puts the cursor in the first one.
 */
export function useEditorFocus({
  rootRef,
  headingRef,
  showFields,
  onShowFields,
  editRequest,
  focusOnOpen,
  onFocused,
}: {
  rootRef: RefObject<HTMLElement | null>;
  headingRef: RefObject<HTMLElement | null>;
  showFields: boolean;
  onShowFields: () => void;
  /** Each new value opens the editor once (Edit in focus review). */
  editRequest: number;
  focusOnOpen: boolean;
  onFocused: () => void;
}) {
  const focusFieldRef = useRef(false);
  const seenEditRequest = useRef(editRequest);
  const focusFirstField = () =>
    rootRef.current
      ?.querySelector<HTMLElement>('.field-list textarea')
      ?.focus();

  function openEditor() {
    if (showFields) {
      focusFirstField();
      return;
    }
    focusFieldRef.current = true;
    onShowFields();
  }

  useEffect(() => {
    if (editRequest === seenEditRequest.current) return;
    seenEditRequest.current = editRequest;
    openEditor();
  });
  // Runs after each render: once the editor is shown, put the cursor in it.
  useEffect(() => {
    if (!focusFieldRef.current || !showFields) return;
    focusFieldRef.current = false;
    focusFirstField();
  });
  useEffect(() => {
    if (!focusOnOpen) return;
    headingRef.current?.focus();
    onFocused();
  }, [focusOnOpen, onFocused, headingRef]);

  return openEditor;
}
