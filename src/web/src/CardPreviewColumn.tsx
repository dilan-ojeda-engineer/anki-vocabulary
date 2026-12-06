import type { MappedFields } from '../../shared/mapped-cards';
import type { Mapping } from '../../shared/mappings';
import { FieldValues } from './CardDetailParts';
import type { Card } from './cardStatus';
import { MappedCardPreview } from './MappedCardPreview';

/**
 * The card's field values (live while editing), the saved card rendered with
 * its note type's templates when Anki is running, and the imported source.
 */
export function CardPreviewColumn({
  card,
  mapping,
  fields,
  live,
  copyDisabled,
  onCopy,
}: {
  card: Card;
  mapping: Mapping;
  fields: MappedFields;
  live: boolean;
  copyDisabled: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="card-preview">
      <div className="column-heading">
        <h3>{live ? 'Live preview' : 'Card preview'}</h3>
        <button
          type="button"
          className="secondary small"
          disabled={copyDisabled}
          onClick={onCopy}
        >
          Copy card text
        </button>
      </div>
      <FieldValues mapping={mapping} fields={fields} />
      <MappedCardPreview
        cardId={card.id}
        revision={card.revision}
        templates={mapping.templates}
      />
      <details>
        <summary>Original imported source</summary>
        <pre>{card.originalText}</pre>
      </details>
    </div>
  );
}
