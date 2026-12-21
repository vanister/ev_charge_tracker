import { useEffect, useState } from 'react';
import type { ChargingSessionRecord } from '../data/data-types';
import { observeSessions } from '../data/liveQueries';
import { useDatabase } from './useDatabase';
import { useToast } from './useToast';

type UseLiveSessionsResult = {
  sessions: ChargingSessionRecord[];
  isLoading: boolean;
  // When the sessions last arrived, so time ranges anchor to the data instead of each render
  loadedAt: number;
};

type LiveSnapshot = { sessions: ChargingSessionRecord[]; loadedAt: number };

// Stable reference so memoized pages don't recompute while loading
const EMPTY_SESSIONS: ChargingSessionRecord[] = [];

// Keeps every session live, so a save from any page, the assistant or a restore shows up at once
export function useLiveSessions(): UseLiveSessionsResult {
  const { db } = useDatabase();
  const { showToast } = useToast();
  // Undefined until the first read, so "still loading" is never mistaken for "none yet"
  const [snapshot, setSnapshot] = useState<LiveSnapshot>();

  useEffect(() => {
    const subscription = observeSessions(db).subscribe({
      next: (sessions) => setSnapshot({ sessions, loadedAt: Date.now() }),
      error: (err) => {
        console.error('Failed to load sessions:', err);
        // Dexie ends the subscription on error, so without the toast the page would quietly look
        // empty
        showToast({ message: 'Failed to load sessions', variant: 'error', persistent: true });
        setSnapshot({ sessions: [], loadedAt: Date.now() });
      }
    });

    return () => subscription.unsubscribe();
  }, [db, showToast]);

  const liveSessions: UseLiveSessionsResult = {
    sessions: snapshot?.sessions ?? EMPTY_SESSIONS,
    isLoading: !snapshot,
    loadedAt: snapshot?.loadedAt ?? 0
  };

  return liveSessions;
}
