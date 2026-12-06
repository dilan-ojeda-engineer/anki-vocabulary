import type { ImportPreview } from '../../shared/card-import';
import { DisabledReason } from './StatusMessage';

/** Each detected entry with its problems; valid ones can be selected and saved. */
export function ImportPreviewList({
  preview,
  selected,
  onSelect,
  working,
  onSave,
  labelOf,
}: {
  /** The name shown for a valid entry. */
  labelOf: (fields: Record<string, unknown>) => string;
  preview: ImportPreview;
  selected: number[];
  onSelect: (update: (prior: number[]) => number[]) => void;
  working: boolean;
  onSave: () => void;
}) {
  return (
    <div aria-label="Import preview">
      <h3>{preview.entries.length} detected card(s)</h3>
      {preview.entries.map((entry) => (
        <div className="import-entry" key={entry.index}>
          <label>
            <input
              type="checkbox"
              disabled={!!entry.issues.length}
              checked={selected.includes(entry.index)}
              onChange={(event) =>
                onSelect((prior) =>
                  event.target.checked
                    ? [...prior, entry.index]
                    : prior.filter((value) => value !== entry.index),
                )
              }
            />{' '}
            Card {entry.index}:{' '}
            {entry.fields ? labelOf(entry.fields) : 'Needs attention'}
          </label>
          {entry.issues.map((issue, index) => (
            <p key={index} className="issue">
              {issue.path ? `${issue.path}: ` : ''}
              {issue.message}
            </p>
          ))}
          <details>
            <summary>Original source</summary>
            <pre>{entry.originalText}</pre>
          </details>
        </div>
      ))}
      <button
        type="button"
        disabled={working || !selected.length}
        onClick={onSave}
      >
        Save selected cards
      </button>
      <DisabledReason
        reason={
          working || selected.length
            ? null
            : 'Select at least one valid card to save.'
        }
      />
    </div>
  );
}
