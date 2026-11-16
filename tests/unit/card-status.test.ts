import { describe, expect, it } from 'vitest';
import {
  audioLabel,
  batchTotals,
  cardStage,
  clipSegments,
  isApproved,
  matchesSearch,
  sentRevision,
  summarizeAudio,
} from '../../src/web/src/cardStatus';
import type { AudioSummary, Card } from '../../src/web/src/cardStatus';
import { cardShortcut } from '../../src/web/src/cardShortcuts';
import type { AudioReview } from '../../src/shared/audio-generation';
import type { DeliveryItem } from '../../src/shared/delivery';

const hash = 'a'.repeat(64);
const otherHash = 'b'.repeat(64);

function card(overrides: Partial<Card> = {}): Card {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    profileVersion: 'av005-5',
    originalText: '',
    originalFields: {},
    fields: { target: 'awkward', examples: ['An awkward pause.'] },
    included: true,
    revision: 2,
    contentHash: hash,
    approval: null,
    audioSelection: null,
    importedAt: '2026-11-15T00:00:00.000Z',
    ...overrides,
  };
}

const approval = {
  revision: 2,
  contentHash: hash,
  approvedAt: '2026-11-15T00:00:00.000Z',
};
type Placement = NonNullable<Card['audioSelection']>['placementIds'][number];
const selection = (ids: Placement[]) => ({
  revision: 2,
  contentHash: hash,
  placementIds: ids,
});

function review(
  states: Record<string, AudioReview['items'][number]['audioState']>,
): AudioReview {
  return {
    cardId: card().id,
    revision: 2,
    contentHash: hash,
    configuration: null,
    voiceName: 'Fake',
    items: Object.entries(states).map(([placementId, audioState]) => ({
      placementId: placementId as AudioReview['items'][number]['placementId'],
      fieldKey: 'target',
      itemIndex: null,
      side: 'front',
      sourceText: 'x',
      text: 'x',
      characterCount: 1,
      status: 'current',
      audioState,
      artifactKey: null,
      previousKey: null,
      previousText: null,
      error: null,
      retryMode: 'explicit',
    })),
  };
}

function receipt(overrides: Partial<DeliveryItem> = {}): DeliveryItem {
  return {
    id: card().id,
    target: 'awkward',
    revision: 2,
    state: 'complete',
    intent: 'create',
    reason: '',
    noteId: '100',
    audioCount: 1,
    ...overrides,
  };
}

function summary(selected: number, complete: number): AudioSummary {
  return { selected, complete, scope: [], pending: [], failed: 0 };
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

  it('needs audio until every selected clip is generated', () => {
    const approved = card({ approval });
    expect(cardStage(approved, undefined, [])).toBe('audio');
    expect(cardStage(approved, summary(0, 0), [])).toBe('audio');
    expect(cardStage(approved, summary(2, 1), [])).toBe('audio');
    expect(cardStage(approved, summary(2, 2), [])).toBe('ready');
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
    expect(cardStage(approved, audio, [receipt({ intent: 'omit' })])).toBe(
      'ready',
    );
    expect(
      cardStage(approved, audio, [
        receipt({ id: '00000000-0000-4000-8000-000000000009' }),
      ]),
    ).toBe('ready');
  });

  it('labels audio that could not be checked', () => {
    const approved = card({ approval });
    const unavailable = { ...summary(0, 0), unavailable: true };
    expect(audioLabel(approved, unavailable)).toBe('Audio status unavailable');
    expect(cardStage(approved, unavailable, [])).toBe('audio');
  });

  it('counts only generated clips that are selected for this revision', () => {
    const selected = card({
      approval,
      audioSelection: selection(['target', 'frontExample']),
    });
    const result = summarizeAudio(
      selected,
      review({
        target: 'complete',
        frontExample: 'failed',
        'examples:0': 'complete',
      }),
    );
    expect(result).toEqual({
      selected: 2,
      complete: 1,
      scope: ['target', 'frontExample'],
      pending: ['frontExample'],
      failed: 1,
    });
    expect(audioLabel(selected, result)).toBe('1/2 clips · 1 failed');
    const staleSelection = card({
      approval,
      audioSelection: { ...selection(['target']), revision: 1 },
    });
    expect(
      summarizeAudio(staleSelection, review({ target: 'complete' })),
    ).toMatchObject({
      selected: 0,
      complete: 0,
      scope: ['target'],
      pending: [],
    });
  });

  it('draws one clip segment per clip in scope, generated first', () => {
    const approved = card({
      approval,
      audioSelection: selection(['target', 'frontExample', 'examples:0']),
    });
    const audio = summarizeAudio(
      approved,
      review({
        target: 'missing',
        frontExample: 'failed',
        'examples:0': 'complete',
      }),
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
    expect(
      clipSegments(approved, { ...summary(0, 0), unavailable: true }),
    ).toEqual([]);
  });

  it('searches every field, including list items', () => {
    expect(matchesSearch(card(), 'AWK')).toBe(true);
    expect(matchesSearch(card(), 'pause')).toBe(true);
    expect(matchesSearch(card(), 'draining')).toBe(false);
    expect(matchesSearch(card(), '  ')).toBe(true);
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
          scope: ['target', 'frontExample', 'examples:0'],
          pending: ['target', 'frontExample', 'examples:0'],
          failed: 1,
        },
      ],
      [ready.id, { ...summary(2, 2), scope: ['target'], pending: [] }],
    ]);
    expect(batchTotals([toReview, needsAudio, ready], stages, audio)).toEqual({
      review: 1,
      missing: 2,
      failed: 1,
      ready: 1,
    });
  });
});
