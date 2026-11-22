import { randomUUID } from 'node:crypto';
import { escapeAnki } from './anki-template';
import type { NoteTypeService } from './note-type-service';
import { renderTemplate } from './template-render';
import type {
  NoteTypePreview,
  NoteTypePreviewRequest,
} from '../shared/note-types';

/**
 * The header that isolates a preview document: an opaque origin with no
 * scripts, forms, popups, or navigation of the app, and no network requests.
 * Only inline styles and data: images load.
 */
export const previewPolicy =
  "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:";

/** Previews never seen again are dropped; a preview is cheap to make again. */
const keptPreviews = 40;

export class PreviewError extends Error {
  constructor(readonly code: 'unsupported' | 'template-not-found') {
    super(code);
    this.name = 'PreviewError';
  }
}

function previewDocument(css: string, body: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body class="card">${body}</body></html>`;
}

/** Renders card templates into separately served, sandboxed documents. Never calls Anki writes. */
export class NoteTypePreviewService {
  private readonly documents = new Map<string, string>();

  constructor(private readonly noteTypes: NoteTypeService) {}

  async create(input: NoteTypePreviewRequest): Promise<NoteTypePreview> {
    const { noteType } = await this.noteTypes.detail(input.noteTypeId);
    if (noteType.kind === 'cloze') throw new PreviewError('unsupported');
    const template = noteType.templates[input.templateIndex];
    if (!template) throw new PreviewError('template-not-found');
    const fields = Object.fromEntries(
      noteType.fields.map(({ name }) => [
        name,
        escapeAnki(input.values[name] ?? ''),
      ]),
    );
    return this.render(noteType.css, template, fields);
  }

  /** Renders already encoded Anki field HTML, for cards and delivered notes. */
  render(
    css: string,
    template: { name: string; questionHtml: string; answerHtml: string },
    fields: Readonly<Record<string, string>>,
  ): NoteTypePreview {
    const front = renderTemplate(template.questionHtml, fields);
    const back = renderTemplate(template.answerHtml, fields, front.html);
    return {
      templateName: template.name,
      frontUrl: this.keep(previewDocument(css, front.html)),
      backUrl: this.keep(previewDocument(css, back.html)),
      notShown: [...new Set([...front.notShown, ...back.notShown])],
    };
  }

  document(id: string): string | undefined {
    return this.documents.get(id);
  }

  private keep(html: string): string {
    const id = randomUUID();
    this.documents.set(id, html);
    for (const oldest of this.documents.keys()) {
      if (this.documents.size <= keptPreviews) break;
      this.documents.delete(oldest);
    }
    return `/api/note-types/preview/${id}`;
  }
}
