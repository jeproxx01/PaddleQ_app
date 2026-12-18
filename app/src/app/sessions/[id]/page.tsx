'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Volume2, VolumeX, Activity, RefreshCw, Users } from 'lucide-react';
import { db } from '@/db/db';
import { endSession } from '@/features/session/sessionService';
import { useSessionBoard } from '@/features/session/useSessionBoard';
import { useSessionId } from '@/features/layout/SessionContext';
import { CourtGrid } from '@/features/courts/CourtGrid';
import { QueueDrawer } from '@/features/command-center/QueueDrawer';
import { CourtCallModal } from '@/features/courts/CourtCallModal';
import { PlayerPickModal } from '@/features/courts/PlayerPickModal';
import { WhyTheseFourModal } from '@/features/dispatch/WhyTheseFourModal';
import { ScorekeeperModal } from '@/features/scoring/ScorekeeperModal';
import { TournamentLeaderboard } from '@/features/tournament/TournamentLeaderboard';
import {
  cycleCandidateLineup,
  disbandStagedCourt,
  lockStagedPairs,
  pauseCourt,
  resumeCourt,
  stageCourt,
  stageManualFoursome,
  startStagedCourt,
  swapStagedPlayer,
} from '@/features/dispatch/stagingService';
import { announceCourtAssignments, type CourtCall } from '@/shared/audio';
import { GAME_MODE_LABELS } from '@/shared/display';
import type { CourtWithMatch } from '@/features/courts/courtService';

interface PickTarget {
  court: CourtWithMatch;
  mode: 'pick' | 'swap';
}

export default function CourtsPage() {
  const router = useRouter();
  const sessionId = useSessionId();

  const { session, courts, stacks, loading, refresh } = useSessionBoard(sessionId);
  const [whyTheseFourCourt, setWhyTheseFourCourt] = useState<CourtWithMatch | null>(null);
  const [scoreCourt, setScoreCourt] = useState<CourtWithMatch | null>(null);
  const [pickTarget, setPickTarget] = useState<PickTarget | null>(null);
  const [courtCalls, setCourtCalls] = useState<CourtCall[]>([]);
  const [callIndex, setCallIndex] = useState(0);
  const [prevCalls, setPrevCalls] = useState(courtCalls);
  if (prevCalls !== courtCalls) {
    setPrevCalls(courtCalls);
    setCallIndex(0);
  }

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center text-volt font-mono">
        <RefreshCw className="w-6 h-6 animate-spin mr-2" /> Loading courts…
      </div>
    );
  }

  if (!session) {
    return <div className="p-8 text-text-secondary">Session not found.</div>;
  }

  const handleEndSession = async () => {
    await endSession(session.id);
    router.push('/');
  };

  const waitingPlayers = stacks.reduce((n, s) => n + s.playerIds.length, 0);

  // Recompute the drawer's previews whenever a court status, staged lineup, or
  // waiting stack membership changes. Also flips when a match completes (the
  // freed court's status changes), keeping repeat-matchup warnings fresh.
  const refreshKey = [
    courts
      .map(
        (c) =>
          `${c.id}:${c.status}:${c.stagedAssignment?.stagedAt ?? ''}:${c.activeMatchId ?? ''}`
      )
      .join('|'),
    stacks.map((s) => `${s.id}:${s.playerIds.join(',')}`).join('|'),
  ].join('::');

  /** Start game: commit the staged lineup, then fire the audio court call. */
  const handleStartGame = async (court: CourtWithMatch) => {
    const match = await startStagedCourt(court.id);
    if (!match) {
      await refresh();
      return;
    }

    const courtRow = await db.courts.get(match.courtId);
    const players = await db.players.where('id').anyOf(match.playerIds).toArray();
    const playerMap = new Map(players.map((p) => [p.id, p]));
    const call: CourtCall = {
      id: match.id,
      courtNumber: courtRow?.courtNumber ?? 0,
      playerNames: match.playerIds.map((id) => playerMap.get(id)?.name ?? 'Player'),
    };

    if (session.audioEnabled) {
      announceCourtAssignments([call]);
    }
    setCourtCalls((current) => [...current, call]);
    await refresh();
  };

  const handleFill = async (court: CourtWithMatch) => {
    await stageCourt(court.id);
    await refresh();
  };

  const handleAnotherLineup = async (court: CourtWithMatch) => {
    await cycleCandidateLineup(court.id);
    await refresh();
  };

  const handleDisband = async (court: CourtWithMatch) => {
    await disbandStagedCourt(court.id);
    await refresh();
  };

  const handlePause = async (court: CourtWithMatch) => {
    await pauseCourt(court.id);
    await refresh();
  };

  const handleResume = async (court: CourtWithMatch) => {
    await resumeCourt(court.id);
    await refresh();
  };

  const handleLockPairs = async (court: CourtWithMatch) => {
    await lockStagedPairs(court.id);
    await refresh();
  };

  const handleConfirmPick = async (playerIds: string[]) => {
    if (!pickTarget) return;
    await stageManualFoursome(pickTarget.court.id, playerIds);
    setPickTarget(null);
    await refresh();
  };

  const handleSwapPlayer = async (outPlayerId: string, inPlayerId: string) => {
    if (!pickTarget) return;
    await swapStagedPlayer(pickTarget.court.id, outPlayerId, inPlayerId);
    setPickTarget(null);
    await refresh();
  };

  return (
    <div className="min-h-full flex flex-col">
      {/* Header */}
      <header className="h-20 border-b border-card-border bg-card-surface/70 px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold tracking-tight">{session.name}</h1>
          <span className="px-2.5 py-1 rounded-full bg-cyan/15 text-cyan border border-cyan/30 text-xs font-mono">
            {session.status === 'live' ? 'Live' : 'Lobby'}
          </span>
        </div>

        <div className="flex items-center gap-3 text-sm">
          <span className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-obsidian-dark border border-card-border">
            <Activity className="w-4 h-4 text-volt" />
            <span className="text-text-secondary">Courts:</span>
            <span className="font-mono font-bold">{session.courtCount}</span>
          </span>
          <span className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-obsidian-dark border border-card-border">
            <span className="text-text-secondary">Mode:</span>
            <span className="font-semibold">{GAME_MODE_LABELS[session.gameMode]}</span>
          </span>
          <span className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-obsidian-dark border border-card-border">
            {session.audioEnabled ? (
              <Volume2 className="w-4 h-4 text-volt" />
            ) : (
              <VolumeX className="w-4 h-4 text-text-secondary" />
            )}
            <span className={session.audioEnabled ? 'text-volt' : 'text-text-secondary'}>
              {session.audioEnabled ? 'Audio Live' : 'Muted'}
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={handleEndSession}
          className="h-10 px-4 rounded-lg bg-obsidian-dark border border-card-border text-xs font-semibold text-text-secondary hover:text-white"
        >
          End Session
        </button>
      </header>

      {/* Board */}
      <main className="flex-1 p-6 flex flex-col gap-6">
        {session.gameMode === 'winner-takes-all-round-robin' && (
          <TournamentLeaderboard sessionId={session.id} />
        )}

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight flex items-center gap-2">
            Active Courts ({courts.length})
          </h2>
          <Link
            href={`/sessions/${sessionId}/queue`}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-obsidian-dark border border-card-border text-sm text-white hover:border-volt/50"
          >
            <Users className="w-4 h-4 text-volt" />
            Queue ({waitingPlayers} waiting)
          </Link>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[65fr_35fr] gap-6 items-start">
          <div className="min-w-0">
            <CourtGrid
              courts={courts}
              readyPlayerCount={waitingPlayers}
              onWhyTheseFour={setWhyTheseFourCourt}
              onRecordScore={setScoreCourt}
              onStartGame={handleStartGame}
              onFill={handleFill}
              onAnotherLineup={handleAnotherLineup}
              onChangePlayers={(court) => setPickTarget({ court, mode: 'swap' })}
              onPickPlayers={(court) => setPickTarget({ court, mode: 'pick' })}
              onPause={handlePause}
              onResume={handleResume}
              onDisband={handleDisband}
              onLockPairs={handleLockPairs}
            />
          </div>

          <div className="min-w-0 xl:sticky xl:top-6">
            <QueueDrawer
              sessionId={sessionId}
              gameMode={session.gameMode}
              stacks={stacks}
              refreshKey={refreshKey}
            />
          </div>
        </div>
      </main>

      {whyTheseFourCourt && (
        <WhyTheseFourModal court={whyTheseFourCourt} onClose={() => setWhyTheseFourCourt(null)} />
      )}

      {pickTarget && (
        <PlayerPickModal
          court={pickTarget.court}
          mode={pickTarget.mode}
          onClose={() => setPickTarget(null)}
          onConfirm={handleConfirmPick}
          onSwap={handleSwapPlayer}
        />
      )}

      {scoreCourt && (
        <ScorekeeperModal
          court={scoreCourt}
          sessionId={sessionId}
          onClose={() => setScoreCourt(null)}
          onScored={refresh}
        />
      )}

      {courtCalls.length > 0 && callIndex < courtCalls.length && (
        <CourtCallModal
          key={courtCalls[callIndex].id}
          courtNumber={courtCalls[callIndex].courtNumber}
          playerNames={courtCalls[callIndex].playerNames}
          onDismiss={() => setCallIndex((i) => i + 1)}
        />
      )}
    </div>
  );
}
