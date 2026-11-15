import { DisabledReason } from './StatusMessage';

export type View = 'cards' | 'anki' | 'settings';

/** Blocked controls (here and in AppHeader) point here with aria-describedby. */
const blockedReasonId = 'navigation-blocked-reason';

const items: { view: View; label: string }[] = [
  { view: 'cards', label: 'Cards' },
  { view: 'anki', label: 'In Anki' },
  { view: 'settings', label: 'Settings' },
];

/** Main navigation; other views stay unavailable while edits are unsaved. */
export function NavigationRail({
  view,
  onNavigate,
  blockedReason,
}: {
  view: View;
  onNavigate: (view: View) => void;
  blockedReason: string | null;
}) {
  return (
    <nav className="rail" aria-label="Main">
      <ul>
        {items.map((item) => (
          <li key={item.view}>
            <button
              type="button"
              className="rail-item"
              aria-current={item.view === view ? 'page' : undefined}
              // aria-disabled keeps blocked items focusable, so the reason is announced.
              aria-disabled={
                blockedReason && item.view !== view ? true : undefined
              }
              aria-describedby={
                blockedReason && item.view !== view
                  ? blockedReasonId
                  : undefined
              }
              onClick={() => onNavigate(item.view)}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ul>
      <DisabledReason reason={blockedReason} id={blockedReasonId} />
    </nav>
  );
}
