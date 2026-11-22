import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  ImportPreview,
  ImportRequest,
  Workspace,
} from '../../shared/card-import';
import { previewCards, saveCards } from './api';
import { DisabledReason, StatusMessage } from './StatusMessage';
import { readImportFormat } from './preferences';

const cardTextPlaceholder = `awkward
“I felt awkward asking for help.”
What does this expression mean?
Meaning:
Feeling uncomfortable in a social situation.
Category:
Adjective
Pronunciation tip:
Native English:
/ˈɔkwɚd/ — Stress the first syllable.
For Spanish speakers:
Keep the first syllable stressed; avoid adding a final vowel.
More examples:
- There was an awkward pause.
- I felt awkward at first.
- That was an awkward question.
- The timing felt awkward.
Common collocations/chunks:
- feel awkward
- an awkward silence
- an awkward moment
Common mistake and usage note:
Use awkward for an uncomfortable situation; embarrassed describes how a person may feel.
Natural alternatives:
- uncomfortable
- uneasy
Spanish Translation:
Incómodo en esta situación social.

---

Next card begins here…`;

const importPlaceholders: Record<ImportRequest['format'], string> = {
  paste: cardTextPlaceholder,
  json: `[
  {
    "target": "awkward",
    "frontExample": "I felt awkward asking for help.",
    "meaning": "Feeling uncomfortable in a social situation.",
    "category": "Adjective",
    "irregularForms": null,
    "nativePronunciation": "/ˈɔkwɚd/ — Stress the first syllable.",
    "spanishPronunciation": "Keep the first syllable stressed.",
    "examples": ["There was an awkward pause after the joke.", "I felt awkward joining the conversation late.", "That was an awkward question to answer.", "The timing felt awkward to everyone."],
    "chunks": ["feel awkward", "an awkward silence", "an awkward moment"],
    "usageNote": "Awkward describes an uncomfortable situation; embarrassed describes how someone may feel.",
    "alternatives": ["uncomfortable", "uneasy"],
    "spanishTranslation": "Incómodo en esta situación social."
  }
]`,
  csv: 'target,frontExample,meaning,category,irregularForms,nativePronunciation,spanishPronunciation,examples,chunks,usageNote,alternatives,spanishTranslation\n"awkward","I felt awkward asking for help.",...\nList cells contain JSON arrays with CSV quotes escaped.',
  tsv: 'target<TAB>frontExample<TAB>meaning<TAB>category<TAB>irregularForms<TAB>nativePronunciation<TAB>spanishPronunciation<TAB>examples<TAB>chunks<TAB>usageNote<TAB>alternatives<TAB>spanishTranslation\nList cells contain JSON arrays.',
};

function formatForFile(name: string): ImportRequest['format'] {
  const extension = name.toLowerCase().split('.').pop();
  return extension === 'json' || extension === 'csv' || extension === 'tsv'
    ? extension
    : 'paste';
}

/** Paste or choose cards, preview each entry, and save the valid ones locally. */
export function ImportCards({
  open,
  onSaved,
  cardType,
}: {
  /** The card type choice, shown under the heading. */
  cardType?: ReactNode;
  /** Whether the panel is showing; an empty form picks up the current default format. */
  open: boolean;
  /** Receives the saved workspace and how many cards were added. */
  onSaved: (workspace: Workspace, count: number) => void;
}) {
  const [format, setFormat] =
    useState<ImportRequest['format']>(readImportFormat);
  const [source, setSource] = useState('');
  // On opening (React's adjust-state-during-render pattern), an empty form
  // starts with the default from Settings; a draft keeps its own format.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && !source.trim()) setFormat(readImportFormat());
  }
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [previewInput, setPreviewInput] = useState<ImportRequest | null>(null);
  const fileReadVersion = useRef(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [importError, setImportError] = useState('');
  const [working, setWorking] = useState(false);

  async function inspect() {
    setWorking(true);
    setImportError('');
    const input = { format, text: source };
    try {
      const result = await previewCards(input);
      setPreview(result);
      setPreviewInput(input);
      setSelected(
        result.entries
          .filter((entry) => entry.fields && !entry.issues.length)
          .map((entry) => entry.index),
      );
    } catch {
      setImportError(
        'Could not preview this input. Check its format and size.',
      );
    } finally {
      setWorking(false);
    }
  }

  async function save() {
    if (
      !previewInput ||
      previewInput.format !== format ||
      previewInput.text !== source
    )
      return;
    setWorking(true);
    setImportError('');
    try {
      const result = await saveCards(previewInput, selected);
      onSaved(result, selected.length);
      setFormat(readImportFormat());
      setPreview(null);
      setPreviewInput(null);
      setSource('');
      setSelected([]);
    } catch {
      setImportError(
        'Could not save the selected cards. Review the input and try again.',
      );
    } finally {
      setWorking(false);
    }
  }

  function readFile(file: File) {
    const readVersion = ++fileReadVersion.current;
    if (file.size > 2_000_000) {
      setImportError('File is larger than 2 MB.');
      return;
    }
    setFormat(formatForFile(file.name));
    void file
      .text()
      .then((text) => {
        if (fileReadVersion.current !== readVersion) return;
        setSource(text);
        setPreview(null);
        setImportError('');
      })
      .catch(() => {
        if (fileReadVersion.current === readVersion)
          setImportError('Could not read this file.');
      });
  }

  const visiblePreview =
    previewInput?.format === format && previewInput.text === source
      ? preview
      : null;
  return (
    <div className="import-panel">
      <h2 id="import-heading" tabIndex={-1}>
        Import cards
      </h2>
      <p>
        Prepare cards while Anki is closed. Preview each card before saving it
        locally.
      </p>
      {cardType}
      <label>
        Input format
        <select
          value={format}
          onChange={(event) => {
            fileReadVersion.current++;
            setFormat(event.target.value as ImportRequest['format']);
            setPreview(null);
          }}
        >
          <option value="paste">
            Official card text (separate cards with ---)
          </option>
          <option value="json">JSON array</option>
          <option value="csv">CSV</option>
          <option value="tsv">TSV</option>
        </select>
      </label>
      <label>
        Card text or file contents
        <textarea
          rows={12}
          value={source}
          onChange={(event) => {
            fileReadVersion.current++;
            setSource(event.target.value);
            setPreview(null);
          }}
          placeholder={importPlaceholders[format]}
        />
      </label>
      <label>
        Or choose a UTF-8 file
        <input
          type="file"
          accept=".txt,.json,.csv,.tsv,text/plain,application/json,text/csv"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) readFile(file);
          }}
        />
      </label>
      <button
        type="button"
        disabled={working || !source.trim()}
        onClick={() => void inspect()}
      >
        Preview import
      </button>
      <DisabledReason
        reason={
          working || source.trim()
            ? null
            : 'Paste card text or choose a file first.'
        }
      />
      <StatusMessage
        role="alert"
        notice={importError ? { tone: 'error', text: importError } : null}
      />
      {visiblePreview ? (
        <ImportPreviewList
          preview={visiblePreview}
          selected={selected}
          onSelect={setSelected}
          working={working}
          onSave={() => void save()}
        />
      ) : null}
    </div>
  );
}

/** Each detected entry with its problems; valid ones can be selected and saved. */
export function ImportPreviewList({
  preview,
  selected,
  onSelect,
  working,
  onSave,
  labelOf = (fields) =>
    typeof fields.target === 'string' ? fields.target : 'Needs attention',
}: {
  /** The name shown for a valid entry. */
  labelOf?: (fields: Record<string, unknown>) => string;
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
