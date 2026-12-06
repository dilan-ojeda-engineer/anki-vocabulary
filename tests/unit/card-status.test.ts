import { describe, expect, it } from 'vitest';
import {
  approveBlocker,
  audioLabel,
  batchTotals,
  cardStage,
  clipSegments,
  editorStatus,
  isApproved,
  matchesSearch,
  sentRevision,
  summarizeAudio,
} from '../../src/web/src/cardStatus';
import type { AudioSummary, Card } from '../../src/web/src/cardStatus';
import { cardShortcut } from '../../src/web/src/cardShortcuts';
import type {
  MappedAudioItem,
  MappedAudioReview,
} from '../../src/shared/mapped-cards';
import type { MappedDeliveryItem } from '../../src/shared/mapped-delivery';

const hash = 'a'.repeat(64);
const otherHash = 'b'.repeat(64);
const cardId = '00000000-0000-4000-8000-000000000001';

function card(overrides: Partial<Card> = {}): Card {
  return {
    id: cardId,
    profileVersion: 'mapped-1',
    mappingId: '00000000-0000-4000-8000-0000000000aa',
    originalText: '',
    fields: { Word: 'awkward', Sentence: 'An awkward pause.' },
    included: true,
    revision: 2,
    contentHash: hash,
    approval: null,
    audioSelection: null,
    importedAt: '2026-12-05T00:00:00.000Z',
    ...overrides,
  };
}

const approval = {
  revision: 2,
  contentHash: hash,
  approvedAt: '2026-12-05T00:00:00.000Z',
};

/** Clips by placement id; "-" marks a clip left out of delivery. */
function review(
  states: Record<string, MappedAudioItem['state'] | '-'>,
): MappedAudioReview {
  return {
    cardId,
    revision: 2,
    contentHash: hash,
    voiceName: 'Fake',
    speechConfigured: false,
    items: Object.entries(states).map(([placementId, state]) => ({
      placementId,
      audioField: 'Word audio',
      sourceField: 'Word',
      text: 'x',
      characterCount: 1,
      state: state === '-' ? 'missing' : state,
      artifactKey: null,
      error: null,
      selected: state !== '-',
      previousKey: null,
      previousText: null,
    })),
  };
}

function receipt(
  overrides: Partial<MappedDeliveryItem> = {},
): MappedDeliveryItem {
  return {
    cardId,
    label: 'awkward',
    revision: 2,
    noteTypeName: 'Basic',
    state: 'complete',
    intent: 'create',
    reason: '',
    noteId: '100',
    cardIds: ['200'],
    audioCount: 1,
    ...overrides,
  };
}

function summary(selected: number, complete: number): AudioSummary {
  const pending = Array.from({ length: selected - complete }, (_, i) =>
    String(i),
  );
  return { selected, complete, pending, failed: 0 };
}

describe('card stages', () => {
  it('needs review until the exact saved revision is approved', () => {
    expect(cardStage(card(), undefined, [])).toBe('review');
    const stale = card({ approval: { ...approval, contentHash: otherHash } });
    expect(isApproved(stale)).toBe(false);
    expect(cardStage(stale, summary(1, 1), [])).toBe('review');
    expect(cardStage(card({ approval, included: false }), undefined, [])).toBe(
      'review',
    );
  });

  it('is ready once every selected clip is generated; clips are optional', () => {
    const approved = card({ approval });
    expect(cardStage(approved, undefined, [])).toBe('audio');
    expect(cardStage(approved, summary(2, 1), [])).toBe('audio');
    expect(cardStage(approved, summary(2, 2), [])).toBe('ready');
    // No clip chosen, or a structure without audio fields: nothing to wait for.
    expect(cardStage(approved, summary(0, 0), [])).toBe('ready');
    expect(audioLabel(approved, summary(0, 0))).toBe('No clips');
  });

  it('is sent for the delivered revision and changed after later edits', () => {
    const approved = card({ approval });
    const audio = summary(1, 1);
    expect(cardStage(approved, audio, [receipt()])).toBe('sent');
    // Delivered at revision 1, edited since: Anki has the old version until an In Anki update.
    const edited = card({ approval: null, revision: 2 });
    expect(cardStage(edited, undefined, [receipt({ revision: 1 })])).toBe(
      'changed',
    );
    expect(sentRevision(edited, [receipt({ revision: 1 })])).toBe(1);
    expect(cardStage(approved, audio, [receipt({ state: 'ambiguous' })])).toBe(
      'ready',
    );
    // Saved receipts report state only; their intent says nothing about Anki.
    expect(cardStage(approved, audio, [receipt({ intent: 'omit' })])).toBe(
      'sent',
    );
    expect(
      cardStage(approved, audio, [
        receipt({ cardId: '00000000-0000-4000-8000-000000000009' }),
      ]),
    ).toBe('ready');
  });

  it('labels audio that could not be checked', () => {
    const approved = card({ approval });
    const unavailable = { ...summary(0, 0), unavailable: true };
    expect(audioLabel(approved, unavailable)).toBe('Audio status unavailable');
    expect(cardStage(approved, unavailable, [])).toBe('audio');
  });

  it('counts only the clips chosen for delivery', () => {
    const approved = card({ approval });
    const result = summarizeAudio(
      review({ '0': 'complete', '2': 'failed', '3': '-' }),
    );
    expect(result).toEqual({
      selected: 2,
      complete: 1,
      pending: ['2'],
      failed: 1,
    });
    expect(audioLabel(approved, result)).toBe('1/2 clips · 1 failed');
  });

  it('draws one clip segment per chosen clip, generated first', () => {
    const approved = card({ approval });
    const audio = summarizeAudio(
      review({ '0': 'missing', '1': 'failed', '2': 'complete' }),
    );
    expect(clipSegments(approved, audio)).toEqual([
      'complete',
      'failed',
      'missing',
    ]);
    // Nothing to draw before approval, for excluded cards, or when unknown.
    expect(clipSegments(card(), audio)).toEqual([]);
    expect(clipSegments(card({ approval, included: false }), audio)).toEqual(
      [],
    );
    expect(clipSegments(approved, undefined)).toEqual([]);
  });

  it('searches every field and the note type name', () => {
    const fields = card().fields;
    expect(matchesSearch(fields, 'Basic', 'AWK')).toBe(true);
    expect(matchesSearch(fields, 'Basic', 'pause')).toBe(true);
    expect(matchesSearch(fields, 'Word + sentence', 'sentence')).toBe(true);
    expect(matchesSearch(fields, 'Basic', 'draining')).toBe(false);
    expect(matchesSearch(fields, 'Basic', '  ')).toBe(true);
  });
});

describe('open card', () => {
  it('names the badge and the reason Approve is disabled', () => {
    expect(editorStatus(false, false, true, 0).label).toBe('Needs approval');
    expect(editorStatus(true, false, true, 0).label).toBe('Approved');
    expect(editorStatus(true, true, true, 0).label).toBe('Edited');
    expect(editorStatus(false, false, true, 1).label).toBe('Needs attention');
    expect(editorStatus(true, false, false, 0).label).toBe('Excluded');
    expect(approveBlocker(false, true, [], false)).toBeNull();
    expect(approveBlocker(true, true, [], false)).toBe(
      'Save your changes first.',
    );
    expect(approveBlocker(false, true, [], true)).toBe(
      'Move the card to the newest structure first.',
    );
    expect(
      approveBlocker(false, true, ['Word is required but empty.'], false),
    ).toBe('Word is required but empty.');
  });
});

describe('card shortcuts', () => {
  const key = (k: string, extra: Partial<KeyboardEvent> = {}) => ({
    key: k,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...extra,
  });

  it('maps single keys only outside text fields', () => {
    expect(cardShortcut(key('ArrowRight'), false)).toBe('next');
    expect(cardShortcut(key('ArrowLeft'), false)).toBe('previous');
    expect(cardShortcut(key('e'), false)).toBe('edit');
    expect(cardShortcut(key('ArrowRight'), true)).toBeNull();
    expect(cardShortcut(key('e'), true)).toBeNull();
    expect(cardShortcut(key('ArrowRight', { altKey: true }), false)).toBeNull();
  });

  it('keeps save and approve available while typing', () => {
    expect(cardShortcut(key('s', { ctrlKey: true }), true)).toBe('save');
    expect(cardShortcut(key('S', { metaKey: true }), false)).toBe('save');
    expect(cardShortcut(key('Enter', { ctrlKey: true }), true)).toBe('approve');
    expect(cardShortcut(key('Enter'), false)).toBeNull();
  });

  it('leaves a field with Escape and never maps a send action', () => {
    expect(cardShortcut(key('Escape'), true)).toBe('leave-field');
    expect(cardShortcut(key('Escape'), false)).toBeNull();
    const all = [
      'ArrowLeft',
      'ArrowRight',
      'e',
      's',
      'Enter',
      'Escape',
    ].flatMap((k) =>
      [false, true].flatMap((ctrlKey) =>
        [false, true].map((typing) =>
          cardShortcut(key(k, { ctrlKey }), typing),
        ),
      ),
    );
    expect(all).not.toContain('send');
  });
});

describe('batch totals', () => {
  it('counts cards to review and send, and clips to generate or retry', () => {
    const toReview = card({ id: '00000000-0000-4000-8000-00000000000a' });
    const needsAudio = card({ id: '00000000-0000-4000-8000-00000000000b' });
    const ready = card({ id: '00000000-0000-4000-8000-00000000000c' });
    const stages = new Map([
      [toReview.id, 'review' as const],
      [needsAudio.id, 'audio' as const],
      [ready.id, 'ready' as const],
    ]);
    const audio = new Map<string, AudioSummary>([
      [
        needsAudio.id,
        {
          selected: 0,
          complete: 0,
          pending: ['0', '1', '2'],
          failed: 1,
        },
      ],
      [ready.id, summary(2, 2)],
    ]);
    expect(batchTotals([toReview, needsAudio, ready], stages, audio)).toEqual({
      review: 1,
      missing: 2,
      failed: 1,
      ready: 1,
    });
  });
});
