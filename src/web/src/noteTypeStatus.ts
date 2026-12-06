import { currentMapping, latestMapping } from '../../shared/mappings';
import type { Mapping } from '../../shared/mappings';
import type { NoteTypeInfo, NoteTypeList } from '../../shared/note-types';

/** Shown by Note types and Import when Anki can't give its note types. */
export const unavailable = {
  tone: 'warning',
  text: 'Anki is unavailable. Start Anki, then reconnect in Settings to see its note types.',
} as const;
export const readFailed = {
  tone: 'warning',
  text: 'Note types could not be read from Anki. Check that Anki is running, then reload.',
} as const;

/** Whether the app can prepare cards for a note type, and if not, why. */
export type NoteTypeStatus =
  'built-in' | 'unsupported' | 'mapped' | 'stale' | 'unmapped';

export const statusLabels: Record<NoteTypeStatus, string> = {
  'built-in': 'Built in',
  unsupported: 'Not supported',
  mapped: 'Structure saved',
  stale: 'Changed in Anki – review',
  unmapped: 'No structure yet',
};

/** The structure matching the note type as it is now, and the newest saved one. */
export type MappingState = { current: Mapping | null; latest: Mapping | null };

export function mappingState(
  mappings: readonly Mapping[],
  profile: string,
  noteType: NoteTypeInfo,
): MappingState {
  return {
    current: currentMapping(mappings, profile, noteType),
    latest: latestMapping(mappings, profile, noteType.id),
  };
}

export function statusOf(
  noteType: NoteTypeInfo,
  mapping: MappingState,
): NoteTypeStatus {
  if (noteType.support !== 'mappable') return noteType.support;
  if (mapping.current) return 'mapped';
  return mapping.latest ? 'stale' : 'unmapped';
}

/** A note type offered by Import: `mapping` is null when it can't be used. */
export type ImportChoice = {
  noteTypeId: string;
  name: string;
  status: NoteTypeStatus;
  mapping: Mapping | null;
};

/**
 * Every note type of the collection except the app's earlier English Coach
 * type (removed in AV-065). Only a structure that matches Anki today can be used.
 */
export function importChoices(
  list: NoteTypeList,
  mappings: readonly Mapping[],
): ImportChoice[] {
  return list.noteTypes
    .filter((noteType) => noteType.support !== 'built-in')
    .map((noteType) => {
      const state = mappingState(mappings, list.profile, noteType);
      return {
        noteTypeId: noteType.id,
        name: noteType.name,
        status: statusOf(noteType, state),
        mapping: state.current,
      };
    });
}
