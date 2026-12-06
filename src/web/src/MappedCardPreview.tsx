import { useState } from 'react';
import type { NoteTypePreview } from '../../shared/note-types';
import { MappedRequestError, previewMappedCard } from './api';
import { StatusMessage } from './StatusMessage';
import { PreviewFrames } from './TemplatePreview';

/** The saved card rendered with one of its note type's templates. */
export function MappedCardPreview({
  cardId,
  revision,
  templates,
}: {
  cardId: string;
  /** The saved revision; a new one clears an old preview. */
  revision: number;
  templates: readonly string[];
}) {
  const [templateIndex, setTemplateIndex] = useState(0);
  const [preview, setPreview] = useState<{
    revision: number;
    result: NoteTypePreview;
  } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function show() {
    setBusy(true);
    setError('');
    try {
      setPreview({
        revision,
        result: await previewMappedCard(cardId, templateIndex),
      });
    } catch (failure) {
      setError(
        failure instanceof MappedRequestError
          ? failure.message
          : 'The preview could not be made. Check that Anki is running.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mapped-preview">
      <h4>Template preview</h4>
      <div className="review-actions">
        <label>
          Card template
          <select
            value={templateIndex}
            onChange={(event) => setTemplateIndex(Number(event.target.value))}
          >
            {templates.map((name, index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => void show()}
        >
          Preview saved card
        </button>
      </div>
      <StatusMessage notice={error ? { tone: 'warning', text: error } : null} />
      {preview?.revision === revision ? (
        <PreviewFrames preview={preview.result} />
      ) : null}
      <p className="card-meta">
        Preview approximates Anki; scripts and media are not shown.
      </p>
    </div>
  );
}
