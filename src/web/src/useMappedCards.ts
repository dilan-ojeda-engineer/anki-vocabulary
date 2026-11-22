import { useCallback, useEffect, useState } from 'react';
import type { MappedWorkspace } from '../../shared/mapped-cards';
import type { Mapping } from '../../shared/mappings';
import { getMappedCards, getMappings } from './api';

/** Saved mapped cards and mappings; neither needs Anki to load. */
export function useMappedCards() {
  const [workspace, setWorkspace] = useState<MappedWorkspace | null>(null);
  const [mappings, setMappings] = useState<readonly Mapping[]>([]);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [saved, cards] = await Promise.all([
        getMappings(),
        getMappedCards(),
      ]);
      setMappings(saved.mappings);
      setWorkspace(cards);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([getMappings(), getMappedCards()])
      .then(([saved, cards]) => {
        if (cancelled) return;
        setMappings(saved.mappings);
        setWorkspace(cards);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    workspace,
    setWorkspace,
    mappings,
    failed,
    reload: load,
    /** True once there is anything mapped to show. */
    available: mappings.length > 0 || !!workspace?.cards.length,
  };
}
