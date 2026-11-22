import type { ReactNode } from 'react';
import { DisabledReason } from './StatusMessage';

import { viewLabels } from './views';
import type { View } from './views';

/** Blocked controls (here and in AppHeader) point here with aria-describedby. */
const blockedReasonId = 'navigation-blocked-reason';

// Decorative stroke icons; each button's text is its accessible name.
const icons: Record<View, ReactNode> = {
  cards: (
    <>
      <rect x="3" y="5" width="14" height="14" rx="2" />
      <path d="M7 3h12a2 2 0 0 1 2 2v12" />
    </>
  ),
  noteTypes: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18M9 9v11" />
    </>
  ),
  anki: (
    <>
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6" />
      <path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
    </>
  ),
};

const views: View[] = ['cards', 'noteTypes', 'anki', 'settings'];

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
      <span className="rail-mark" aria-hidden="true">
        AV
      </span>
      <ul>
        {views.map((item) => (
          <li key={item}>
            <button
              type="button"
              className="rail-item"
              aria-current={item === view ? 'page' : undefined}
              // aria-disabled keeps blocked items focusable, so the reason is announced.
              aria-disabled={blockedReason && item !== view ? true : undefined}
              aria-describedby={
                blockedReason && item !== view ? blockedReasonId : undefined
              }
              onClick={() => onNavigate(item)}
            >
              <svg
                className="rail-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
              >
                {icons[item]}
              </svg>
              {viewLabels[item]}
            </button>
          </li>
        ))}
      </ul>
      <DisabledReason reason={blockedReason} id={blockedReasonId} />
    </nav>
  );
}
