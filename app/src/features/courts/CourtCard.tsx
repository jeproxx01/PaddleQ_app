'use client';

import React, { useEffect, useState } from 'react';
import { Clock, AlertTriangle, Users, MoreHorizontal, Shuffle, Play, Pause } from 'lucide-react';
import { CourtWithMatch } from './courtService';
import { formatMatchTimer, isMatchDurationStalled, getMatchTimerColorClass } from './courtUtils';
import { SKILL_LEVEL_ABBREV } from '../../shared/display';
import type { Player } from '../../db/db';

interface CourtCardProps {
  court: CourtWithMatch;
  /** Waiting players free to be staged — gates the `Fill` button. */
  readyPlayerCount?: number;
  onRecordScore?: (court: CourtWithMatch) => void;
  onWhyTheseFour?: (court: CourtWithMatch) => void;
  onStartGame?: (court: CourtWithMatch) => void;
  onFill?: (court: CourtWithMatch) => void;
  onAnotherLineup?: (court: CourtWithMatch) => void;
  onChangePlayers?: (court: CourtWithMatch) => void;
  onPickPlayers?: (court: CourtWithMatch) => void;
  onPause?: (court: CourtWithMatch) => void;
  onResume?: (court: CourtWithMatch) => void;
  onDisband?: (court: CourtWithMatch) => void;
  onLockPairs?: (court: CourtWithMatch) => void;
}

function SkillBadge({ player }: { player: Player }) {
  return (
    <span
      className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-obsidian-dark border border-card-border text-text-secondary"
      title={player.skillLevel}
    >
      {SKILL_LEVEL_ABBREV[player.skillLevel]}
    </span>
  );
}

function TeamRow({
  players,
  label,
  accentClass,
}: {
  players: Player[];
  label: string;
  accentClass: string;
}) {
  return (
    <div className="p-2 rounded-lg bg-obsidian-dark/70 border border-card-border/40">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-white truncate">
          {players.map((p) => p.name).join(' & ') || 'Team'}
        </span>
        <span className={`text-xs font-mono shrink-0 ${accentClass}`}>{label}</span>
      </div>
      <div className="flex items-center gap-1 mt-1.5">
        {players.map((p) => (
          <React.Fragment key={p.id}>
            <SkillBadge player={p} />
            <span className="text-[10px] text-text-secondary truncate">{p.name}</span>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

export function CourtCard({
  court,
  readyPlayerCount = 0,
  onRecordScore,
  onWhyTheseFour,
  onStartGame,
  onFill,
  onAnotherLineup,
  onChangePlayers,
  onPickPlayers,
  onPause,
  onResume,
  onDisband,
  onLockPairs,
}: CourtCardProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const isInPlay = court.status === 'in_play' && Boolean(court.activeMatch);
  const isStaged = court.status === 'staged' && Boolean(court.staged);
  const isPaused = court.status === 'paused';
  const match = court.activeMatch;
  const staged = court.staged;

  useEffect(() => {
    if (!isInPlay || !match?.startedAt) {
      return;
    }

    const updateTimer = () => {
      const now = Date.now();
      const seconds = Math.max(0, Math.floor((now - match.startedAt) / 1000));
      setElapsedSeconds(seconds);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [isInPlay, match?.startedAt]);

  const isStalled = isInPlay && isMatchDurationStalled(elapsedSeconds);
  const timerColorClass = getMatchTimerColorClass(elapsedSeconds);
  const canFill = readyPlayerCount >= 4;

  const statusPill = () => {
    if (isInPlay) {
      return (
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan/15 text-cyan border border-cyan/40 text-xs font-mono font-bold uppercase tracking-wider">
          <span className="w-2 h-2 rounded-full bg-cyan animate-pulse" />
          In Play
        </div>
      );
    }
    if (isStaged) {
      return (
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-tangerine/15 text-tangerine border border-tangerine/40 text-xs font-mono font-bold uppercase tracking-wider"
          data-testid={`court-staged-${court.courtNumber}`}
        >
          <span className="w-2 h-2 rounded-full bg-tangerine" />
          Ready to start
        </div>
      );
    }
    if (isPaused) {
      return (
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-tangerine/15 text-tangerine border border-tangerine/40 text-xs font-mono font-bold uppercase tracking-wider"
          data-testid={`court-paused-${court.courtNumber}`}
        >
          <span className="w-2 h-2 rounded-full bg-tangerine" />
          Court paused
        </div>
      );
    }
    return (
      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-obsidian-dark text-text-secondary border border-card-border text-xs font-mono uppercase tracking-wider">
        Open
      </div>
    );
  };

  return (
    <div
      className={`relative rounded-2xl bg-card-surface border p-5 flex flex-col justify-between transition-all duration-200 shadow-lg ${
        isInPlay
          ? isStalled
            ? 'border-tangerine/60 shadow-tangerine/10'
            : 'border-cyan/40 shadow-cyan/5'
          : isStaged
            ? 'border-tangerine/40 shadow-tangerine/5'
            : isPaused
              ? 'border-tangerine/30 opacity-90'
              : 'border-dashed border-card-border hover:border-card-border/80'
      }`}
      data-testid={`court-card-${court.courtNumber}`}
    >
      {/* Card Header */}
      <div className="flex items-center justify-between pb-3 border-b border-card-border/60">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-black font-mono tracking-tight text-white">
            Court {court.courtNumber}
          </span>
          {match && match.consecutiveWins > 0 && (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-volt/15 text-volt border border-volt/30 font-bold">
              {match.consecutiveWins} {match.consecutiveWins === 1 ? 'Win' : 'Wins'}
            </span>
          )}
        </div>

        {statusPill()}
      </div>

      {/* Card Body */}
      <div className="my-4 flex-1">
        {isInPlay && match ? (
          <div className="space-y-3">
            {/* Teams display */}
            <div className="space-y-1.5">
              <TeamRow players={match.team1} label="Team 1" accentClass="text-cyan/80" />
              <div className="text-center text-[11px] font-bold tracking-widest text-text-secondary">
                VS
              </div>
              <TeamRow players={match.team2} label="Team 2" accentClass="text-volt/80" />
            </div>

            {/* Why these 4? badge */}
            {match.selectionReasons && match.selectionReasons.length > 0 && (
              <button
                type="button"
                onClick={() => onWhyTheseFour?.(court)}
                className="w-full text-left text-[11px] text-text-secondary hover:text-white flex items-center justify-between px-2 py-1 rounded bg-obsidian-dark/40 border border-card-border/30 transition-colors"
                title="View match selection criteria"
              >
                <span className="flex items-center gap-1">
                  <Users className="w-3 h-3 text-volt" />
                  Why these 4?
                </span>
                <span className="font-mono text-volt truncate max-w-[120px]">
                  {match.selectionReasons[0]}
                </span>
              </button>
            )}
          </div>
        ) : isStaged && staged ? (
          <div className="space-y-3">
            <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-tangerine">
              Ready to start
            </div>

            <div className="space-y-1.5">
              <TeamRow players={staged.team1} label="Team A" accentClass="text-cyan/80" />
              <div className="text-center text-[11px] font-bold tracking-widest text-text-secondary">
                VS
              </div>
              <TeamRow players={staged.team2} label="Team B" accentClass="text-volt/80" />
            </div>

            <button
              type="button"
              onClick={() => onWhyTheseFour?.(court)}
              className="w-full text-left text-[11px] text-text-secondary hover:text-white flex items-center justify-between px-2 py-1 rounded bg-obsidian-dark/40 border border-card-border/30 transition-colors"
              title="View selection criteria"
            >
              <span className="flex items-center gap-1">
                <Users className="w-3 h-3 text-volt" />
                Why these 4?
              </span>
              <span className="font-mono text-volt truncate max-w-[120px]">
                {staged.assignment.selectionReasons[0]}
              </span>
            </button>
          </div>
        ) : isPaused ? (
          <div className="h-full min-h-[90px] flex flex-col items-center justify-center text-center p-3 rounded-xl border border-dashed border-tangerine/40 bg-tangerine/5">
            <span className="text-sm font-semibold text-tangerine">Court paused</span>
            <span className="text-xs text-text-secondary/70 mt-1">
              Held out of Auto-fill until resumed
            </span>
          </div>
        ) : (
          <div className="h-full min-h-[90px] flex flex-col items-center justify-center text-center p-3 rounded-xl border border-dashed border-card-border/60 bg-obsidian-dark/30">
            <span className="text-sm font-semibold text-text-secondary">Court Ready</span>
            <span className="text-xs text-text-secondary/70 mt-1">
              {canFill
                ? 'Stage a candidate foursome to review before starting'
                : `Need ${4 - readyPlayerCount} more ready player${4 - readyPlayerCount === 1 ? '' : 's'} to fill`}
            </span>
          </div>
        )}
      </div>

      {/* Card Footer: Timer & Actions */}
      <div className="pt-3 border-t border-card-border/60">
        {isInPlay ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Clock className={`w-4 h-4 ${timerColorClass}`} />
              <span className={`text-xl font-mono font-bold tabular-nums ${timerColorClass}`}>
                {formatMatchTimer(elapsedSeconds)}
              </span>
              {isStalled && (
                <span className="flex items-center gap-1 text-[11px] font-bold text-tangerine bg-tangerine/15 px-1.5 py-0.5 rounded border border-tangerine/30">
                  <AlertTriangle className="w-3 h-3" />
                  &gt;20m
                </span>
              )}
            </div>

            {onRecordScore && (
              <button
                type="button"
                onClick={() => onRecordScore(court)}
                className="h-10 px-3.5 rounded-lg bg-volt hover:bg-volt-hover text-obsidian-dark font-bold text-xs flex items-center gap-1.5 shadow-md shadow-volt/10 transition-colors"
              >
                Record Score
              </button>
            )}
          </div>
        ) : isStaged ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onStartGame?.(court)}
              className="h-11 flex-1 min-w-[110px] px-3.5 rounded-lg bg-volt hover:bg-volt-hover text-obsidian-dark font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-volt/10 transition-colors"
              data-testid={`start-game-${court.courtNumber}`}
            >
              <Play className="w-3.5 h-3.5" />
              Start game
            </button>
            <button
              type="button"
              onClick={() => onChangePlayers?.(court)}
              className="h-11 px-3 rounded-lg bg-obsidian-dark border border-card-border text-xs font-semibold text-text-secondary hover:text-white"
            >
              Change
            </button>
            <button
              type="button"
              onClick={() => onAnotherLineup?.(court)}
              className="h-11 px-3 rounded-lg bg-obsidian-dark border border-card-border text-xs font-semibold text-text-secondary hover:text-white flex items-center gap-1.5"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Another lineup
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-label={`More actions for Court ${court.courtNumber}`}
                aria-expanded={menuOpen}
                className="h-11 w-11 rounded-lg bg-obsidian-dark border border-card-border text-text-secondary hover:text-white flex items-center justify-center"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {menuOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Close menu"
                    className="fixed inset-0 z-10 cursor-default"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div className="absolute bottom-full right-0 mb-1 z-20 w-44 rounded-xl bg-card-surface border border-card-border shadow-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onDisband?.(court);
                      }}
                      className="w-full text-left px-3 py-3 text-xs font-semibold text-text-secondary hover:text-white hover:bg-obsidian-dark"
                    >
                      Disband
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onLockPairs?.(court);
                      }}
                      className="w-full text-left px-3 py-3 text-xs font-semibold text-text-secondary hover:text-white hover:bg-obsidian-dark border-t border-card-border/60"
                    >
                      Lock pairs
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onPause?.(court);
                      }}
                      className="w-full text-left px-3 py-3 text-xs font-semibold text-text-secondary hover:text-white hover:bg-obsidian-dark border-t border-card-border/60 flex items-center gap-2"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      Pause
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : isPaused ? (
          <button
            type="button"
            onClick={() => onResume?.(court)}
            className="h-11 w-full rounded-lg bg-volt hover:bg-volt-hover text-obsidian-dark font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-volt/10 transition-colors"
            data-testid={`resume-court-${court.courtNumber}`}
          >
            <Play className="w-4 h-4" />
            Resume court
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canFill}
              onClick={() => onFill?.(court)}
              className="h-11 flex-1 px-3.5 rounded-lg bg-volt hover:bg-volt-hover text-obsidian-dark font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-volt/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-volt"
              data-testid={`fill-court-${court.courtNumber}`}
            >
              Fill
            </button>
            <button
              type="button"
              onClick={() => onPickPlayers?.(court)}
              className="h-11 px-3 rounded-lg bg-obsidian-dark border border-card-border text-xs font-semibold text-text-secondary hover:text-white"
            >
              Pick / Swap Players
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
