import { useState } from 'react';
import { CardEditor } from './CardEditor';
import type { DetailProps } from './CardEditor';
import { FocusReview } from './FocusReview';

/** The open card with focus review; the editor restarts for each saved revision. */
export function CardDetail(props: DetailProps) {
  const { card, mapping, position, count, onStep } = props;
  const [focusOnOpen, setFocusOnOpen] = useState(false);
  const [focusReview, setFocusReview] = useState(false);
  // Each request opens the card's editor once, with the cursor in its first field.
  const [editRequest, setEditRequest] = useState(0);
  const step = (offset: -1 | 1) => {
    setFocusOnOpen(true);
    onStep(offset);
  };
  return (
    <>
      <FocusReview
        open={focusReview}
        card={card}
        mapping={mapping}
        olderStructure={!!props.newest}
        position={position}
        count={count}
        onStep={step}
        onChange={props.onChange}
        onEdit={() => {
          setFocusReview(false);
          setEditRequest((value) => value + 1);
        }}
        onClose={() => setFocusReview(false)}
      />
      <CardEditor
        key={`${card.id}:${card.revision}:${card.mappingId}`}
        {...props}
        onStep={step}
        onOpenFocus={() => setFocusReview(true)}
        editRequest={editRequest}
        focusOnOpen={focusOnOpen && !focusReview}
        onFocused={() => setFocusOnOpen(false)}
        shortcutsActive={props.shortcutsActive && !focusReview}
      />
    </>
  );
}
