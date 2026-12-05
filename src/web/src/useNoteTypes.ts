import { useEffect, useState } from 'react';
import type { Mapping } from '../../shared/mappings';
import type { NoteTypeList } from '../../shared/note-types';
import { getMappings, getNoteTypes } from './api';

/**
 * Loads note types and saved mappings each time the view is shown while Anki
 * is connected, and again on reload(), so changes made in Anki show up.
 */
export function useNoteTypes(active: boolean, ankiConnected: boolean | null) {
  const [list, setList] = useState<NoteTypeList | null>(null);
  const [mappings, setMappings] = useState<readonly Mapping[]>([]);
  const [failed, setFailed] = useState(false);
  // Each reload request has a number; a request is done once its result is in.
  const [requested, setRequested] = useState(0);
  const [done, setDone] = useState(-1);
  const enabled = active && !!ankiConnected;
  // Hiding the view marks the result as old, so showing it again reloads.
  const [wasEnabled, setWasEnabled] = useState(enabled);
  if (enabled !== wasEnabled) {
    setWasEnabled(enabled);
    if (!enabled) setDone(-1);
  }

  useEffect(() => {
    if (!enabled || done === requested) return;
    let cancelled = false;
    void Promise.all([getNoteTypes(), getMappings()])
      .then(([next, saved]) => {
        if (cancelled) return;
        setList(next);
        setMappings(saved.mappings);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setDone(requested);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, done, requested]);

  return {
    list,
    mappings,
    failed,
    loading: enabled && done !== requested,
    reload: () => setRequested((value) => value + 1),
  };
}
