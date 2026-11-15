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
