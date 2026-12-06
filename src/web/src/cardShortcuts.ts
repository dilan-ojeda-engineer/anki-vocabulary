import { useEffect } from 'react';
import type { RefObject } from 'react';

export type CardShortcut =
  'previous' | 'next' | 'edit' | 'save' | 'approve' | 'leave-field';

type Keys = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>;

/** Ctrl (or Cmd) combinations; these work while typing in a field. */
function commandShortcut(keys: Keys): CardShortcut | null {
  if (!(keys.ctrlKey || keys.metaKey) || keys.altKey) return null;
  if (keys.key.toLowerCase() === 's') return 'save';
  return keys.key === 'Enter' ? 'approve' : null;
}

const singleKeys: Record<string, CardShortcut> = {
  ArrowLeft: 'previous',
  ArrowRight: 'next',
  e: 'edit',
  E: 'edit',
};

/**
 * Maps a key press to a card action. Single keys never fire while typing in a
 * field. No shortcut sends anything to Anki.
 */
export function cardShortcut(keys: Keys, typing: boolean): CardShortcut | null {
  const command = commandShortcut(keys);
  if (command) return command;
  if (keys.key === 'Escape') return typing ? 'leave-field' : null;
  if (typing || keys.ctrlKey || keys.metaKey || keys.altKey) return null;
  return singleKeys[keys.key] ?? null;
}

/** True when focus is in a control that uses keys itself (text, options, media seeking). */
export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    !!target.closest(
      'input, textarea, select, audio, video, [role="slider"], [contenteditable="true"]',
    )
  );
}

/**
 * Card keys while the open card is shown. Keys count only from the card list
 * or detail, so typing in Import, the header, or Send does nothing here. Esc
 * leaves a field of the card; other actions go to onAction.
 */
export function useCardKeys(
  active: boolean,
  rootRef: RefObject<HTMLElement | null>,
  headingRef: RefObject<HTMLElement | null>,
  onAction: (action: Exclude<CardShortcut, 'leave-field'>) => void,
) {
  // Re-registered each render so the handler sees current state.
  useEffect(() => {
    if (!active) return;
    function onKey(event: KeyboardEvent) {
      const scope = rootRef.current?.closest('.card-workspace');
      const inScope =
        event.target === document.body ||
        (event.target instanceof Node && !!scope?.contains(event.target));
      if (!inScope) return;
      const action = cardShortcut(event, isTyping(event.target));
      if (!action) return;
      if (action === 'leave-field') {
        if (rootRef.current?.contains(event.target as Node))
          headingRef.current?.focus();
        return;
      }
      event.preventDefault();
      onAction(action);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
}
