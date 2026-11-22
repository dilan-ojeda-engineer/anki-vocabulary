import { useState } from 'react';
import type { NoteTypeInfo, NoteTypePreview } from '../../shared/note-types';
import { previewNoteType } from './api';
import { StatusMessage } from './StatusMessage';

/** Always true of the preview, whatever the template uses. */
const neverShown = [
  'template scripts',
  'Anki media (images, fonts, audio)',
  'type-in answers, TTS, and hints',
  "Anki's night mode and platform styling",
];

/** Front and back, each in a frame that has no scripts, network, or app access. */
export function PreviewFrames({ preview }: { preview: NoteTypePreview }) {
  return (
    <div className="preview-frames">
      {(
        [
          ['Front', preview.frontUrl],
          ['Back', preview.backUrl],
        ] as const
      ).map(([side, url]) => (
        <figure key={side}>
          <figcaption>{side}</figcaption>
          {/* An empty sandbox: no scripts, forms, popups, or same-origin access. */}
          <iframe
            sandbox=""
            src={url}
            title={`${side} of ${preview.templateName}`}
            referrerPolicy="no-referrer"
          />
        </figure>
      ))}
    </div>
  );
}

/** Previews one card template with values the user enters. Read only. */
export function TemplatePreview({
  noteType,
  initialValues,
}: {
  noteType: NoteTypeInfo;
  /** Field values to start from; defaults to each field's name. */
  initialValues?: Readonly<Record<string, string>>;
}) {
  const [templateIndex, setTemplateIndex] = useState(0);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      noteType.fields.map((field) => [
        field,
        initialValues ? (initialValues[field] ?? '') : field,
      ]),
    ),
  );
  const [preview, setPreview] = useState<NoteTypePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function show() {
    setBusy(true);
    setFailed(false);
    try {
      setPreview(
        await previewNoteType({
          noteTypeId: noteType.id,
          templateIndex,
          values,
        }),
      );
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="template-preview-heading">
      <h2 id="template-preview-heading">Preview a card template</h2>
      <div className="preview-controls">
        <label>
          Card template
          <select
            value={templateIndex}
            onChange={(event) => setTemplateIndex(Number(event.target.value))}
          >
            {noteType.templates.map((template, index) => (
              <option key={template.name} value={index}>
                {template.name}
              </option>
            ))}
          </select>
        </label>
        {noteType.fields.map((field) => (
          <label key={field}>
            {field}
            <input
              value={values[field] ?? ''}
              onChange={(event) =>
                setValues({ ...values, [field]: event.target.value })
              }
            />
          </label>
        ))}
      </div>
      <button type="button" disabled={busy} onClick={() => void show()}>
        Show preview
      </button>
      <StatusMessage
        notice={
          failed
            ? {
                tone: 'warning',
                text: 'The preview could not be made. Check that Anki is running, then try again.',
              }
            : null
        }
      />
      {preview ? <PreviewFrames preview={preview} /> : null}
      <p className="card-meta">
        Preview approximates Anki; scripts and media are not shown. Never shown:{' '}
        {neverShown.join(', ')}.
        {preview?.notShown.length
          ? ` This template also uses: ${preview.notShown.join(', ')}.`
          : ''}
      </p>
    </section>
  );
}
