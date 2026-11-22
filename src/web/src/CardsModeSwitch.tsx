export type CardsMode = 'english-coach' | 'mapped';

/** Chooses which cards the Cards view shows: English Coach or mapped note types. */
export function CardsModeSwitch({
  available,
  mode,
  onMode,
  blocked,
}: {
  /** Shown only once a note type is mapped or mapped cards exist. */
  available: boolean;
  mode: CardsMode;
  onMode: (mode: CardsMode) => void;
  /** Unsaved edits keep the current cards open. */
  blocked: boolean;
}) {
  if (!available) return null;
  return (
    <div
      className="filter-group cards-mode"
      role="group"
      aria-label="Card type"
    >
      {(
        [
          ['english-coach', 'English Coach cards'],
          ['mapped', 'Mapped note type cards'],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          className="secondary filter-button"
          aria-pressed={mode === value}
          aria-disabled={blocked && mode !== value ? true : undefined}
          onClick={() => {
            if (!blocked) onMode(value);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
