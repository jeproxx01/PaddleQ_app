'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Tablet,
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  Trophy,
} from 'lucide-react';
import { useSessionId } from '@/features/layout/SessionContext';
import { useSessionBoard } from '@/features/session/useSessionBoard';
import {
  useDeviceLink,
  clearStoredPeerLinkConfig,
} from '@/features/linking/DeviceLinkContext';
import { ScorekeeperModal } from '@/features/scoring/ScorekeeperModal';
import type { CourtWithMatch } from '@/features/courts/courtService';

export default function ScorerPage() {
  const sessionId = useSessionId();
  const router = useRouter();
  const deviceLink = useDeviceLink();
  const { session, courts, loading, refresh } = useSessionBoard(sessionId);
  const [scoreCourt, setScoreCourt] = useState<CourtWithMatch | null>(null);

  const status = deviceLink?.connectionStatus ?? 'disconnected';

  const handleDisconnect = () => {
    clearStoredPeerLinkConfig(sessionId);
    router.push('/');
  };

  if (loading && !session) {
    return (
      <div className="h-screen bg-obsidian-dark flex items-center justify-center text-volt font-mono">
        <RefreshCw className="w-6 h-6 animate-spin mr-2" />
        Syncing session…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-obsidian-dark text-white flex flex-col">
      {/* Scorer Header */}
      <header className="h-20 border-b border-card-border bg-card-surface/70 px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="p-2.5 rounded-xl bg-cyan/10 text-cyan border border-cyan/30">
            <Tablet className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-lg font-black tracking-tight">
              {session?.name ?? 'Scorer Tablet'}
            </h1>
            <p className="text-xs font-mono text-text-secondary">
              Scorer Mode · Tap an active court to enter score
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`px-3 py-1.5 rounded-full text-xs font-mono font-semibold flex items-center gap-1.5 border ${
              status === 'connected'
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : status === 'connecting' || status === 'reconnecting'
                ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
            }`}
          >
            {status === 'connected' ? (
              <Wifi className="w-3.5 h-3.5" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            {status}
          </span>

          {status !== 'connected' && (
            <button
              type="button"
              onClick={() => deviceLink?.reconnect()}
              className="px-3 py-1.5 rounded-xl bg-volt text-obsidian-dark text-xs font-bold flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reconnect
            </button>
          )}

          <button
            type="button"
            onClick={handleDisconnect}
            className="px-3 py-1.5 rounded-xl bg-obsidian-dark border border-card-border text-xs font-semibold text-text-secondary hover:text-white flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave
          </button>
        </div>
      </header>

      {/* Active Courts for Score Entry */}
      <main className="flex-1 p-6 max-w-5xl w-full mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {courts.map((court) => {
            const match = court.activeMatch;
            const isStaged = court.status === 'staged';
            const isPaused = court.status === 'paused';
            const statusLabel = match
              ? 'In Play'
              : isStaged
                ? 'Ready to start'
                : isPaused
                  ? 'Paused'
                  : 'Open';
            return (
              <div
                key={court.id}
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                  match
                    ? 'bg-card-surface border-card-border'
                    : 'bg-card-surface/40 border-card-border/50 opacity-70'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-black text-white">
                    Court {court.courtNumber}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-mono font-bold ${
                      match
                        ? 'bg-volt/15 text-volt border border-volt/30'
                        : isStaged || isPaused
                          ? 'bg-tangerine/15 text-tangerine border border-tangerine/30'
                          : 'bg-obsidian-dark text-text-secondary border border-card-border'
                    }`}
                  >
                    {statusLabel}
                  </span>
                </div>

                {match ? (
                  <>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div className="p-3 rounded-xl bg-obsidian-dark border border-card-border">
                        <div className="text-[11px] font-mono uppercase text-text-secondary mb-1">
                          Team 1
                        </div>
                        <div className="font-semibold text-white truncate">
                          {match.team1.map((p) => p.name).join(' & ')}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-obsidian-dark border border-card-border">
                        <div className="text-[11px] font-mono uppercase text-text-secondary mb-1">
                          Team 2
                        </div>
                        <div className="font-semibold text-white truncate">
                          {match.team2.map((p) => p.name).join(' & ')}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={status !== 'connected'}
                      onClick={() => setScoreCourt(court)}
                      className="h-12 rounded-xl bg-volt hover:bg-volt-hover disabled:opacity-50 text-obsidian-dark font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      <Trophy className="w-4 h-4" />
                      Record Score
                    </button>
                  </>
                ) : (
                  <div className="py-6 text-center text-xs font-mono text-text-secondary">
                    Waiting for Kiosk dispatch…
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>

      {scoreCourt && session && (
        <ScorekeeperModal
          court={scoreCourt}
          sessionId={session.id}
          onClose={() => setScoreCourt(null)}
          onScored={refresh}
        />
      )}
    </div>
  );
}
