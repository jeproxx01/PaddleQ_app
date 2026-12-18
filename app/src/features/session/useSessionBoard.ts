'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { db, type Session } from '../../db/db';
import { runAutoFill } from '../dispatch/stagingService';
import { getCourtsWithMatches, type CourtWithMatch } from '../courts/courtService';
import { getWaitingStacksWithPlayers, type StackWithPlayers } from '../queue/queueService';
import { getStoredPeerLinkConfig } from '../linking/DeviceLinkContext';

/**
 * Loads the live session board (courts + waiting queue) and runs Auto-fill.
 * Shared by the courts view and the queue view. Auto-fill only *stages*
 * candidate foursomes — the organizer confirms each one with Start game, which
 * is when the timer and the audio court call fire.
 */
export function useSessionBoard(sessionId: string) {
  const [session, setSession] = useState<Session | null>(null);
  const [courts, setCourts] = useState<CourtWithMatch[]>([]);
  const [stacks, setStacks] = useState<StackWithPlayers[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const loadedRef = useRef(false);

  const refresh = useCallback(async () => {
    // Only show the full-board spinner on the initial load. Subsequent refreshes
    // (start game, score recorded, snapshot applied) must not unmount the board,
    // or in-flight interactions detach mid-click.
    if (!loadedRef.current) {
      setLoading(true);
    }
    try {
      const current = await db.sessions.get(sessionId);
      if (!current) {
        setSession(null);
        setCourts([]);
        setStacks([]);
        return;
      }
      setSession(current);

      const isPeerDevice = Boolean(getStoredPeerLinkConfig(sessionId));

      // Stage candidate foursomes onto any Open courts, but only on the Kiosk
      // when Auto-fill is enabled — linked Scorer/Display peers are read-only
      // replicas, and Paused courts are skipped inside runAutoFill.
      if (!isPeerDevice && current.autoFill) {
        await runAutoFill(sessionId);
      }

      setCourts(await getCourtsWithMatches(sessionId));
      setStacks(await getWaitingStacksWithPlayers(sessionId));
      if (!isPeerDevice && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('pickleq:board-updated', { detail: { sessionId } })
        );
      }
    } catch (err) {
      console.error('Failed to load session board:', err);
    } finally {
      loadedRef.current = true;
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    const id = setTimeout(() => {
      void refresh();
    }, 0);

    const handleSnapshotApplied = (ev: Event) => {
      const detail = (ev as CustomEvent<{ sessionId?: string }>).detail;
      if (!detail?.sessionId || detail.sessionId === sessionId) {
        void refresh();
      }
    };

    window.addEventListener('pickleq:snapshot-applied', handleSnapshotApplied);
    return () => {
      clearTimeout(id);
      window.removeEventListener('pickleq:snapshot-applied', handleSnapshotApplied);
    };
  }, [refresh, sessionId]);

  return { session, courts, stacks, loading, refresh };
}
