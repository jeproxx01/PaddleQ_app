'use client';

import React, { useEffect, useState } from 'react';
import { X, ArrowRightLeft, Check } from 'lucide-react';
import type { Player } from '../../db/db';
import { CourtWithMatch } from './courtService';
import { getWaitingStacksWithPlayers } from '../queue/queueService';
import { SKILL_LEVEL_ABBREV } from '../../shared/display';

interface PlayerPickModalProps {
  court: CourtWithMatch;
  /** `pick` stages four chosen waiting players; `swap` replaces one staged player. */
  mode: 'pick' | 'swap';
  onClose: () => void;
  onConfirm: (playerIds: string[]) => void;
  onSwap: (outPlayerId: string, inPlayerId: string) => void;
}

const TARGET_COUNT = 4;

/**
 * Manual matchup override on a court card:
 *  - `Pick / Swap Players` on an `Open` court — pick any four waiting players;
 *  - `Change` on a `Staged` court — tap a staged player, then a waiting player.
 */
export function PlayerPickModal({ court, mode, onClose, onConfirm, onSwap }: PlayerPickModalProps) {
  const [waiting, setWaiting] = useState<Player[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [swapOutId, setSwapOutId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stacks = await getWaitingStacksWithPlayers(court.sessionId);
      if (cancelled) return;

      const seen = new Set<string>();
      const unique = stacks
        .flatMap((s) => s.players)
        .filter((player) => {
          if (seen.has(player.id)) return false;
          seen.add(player.id);
          return true;
        });
      setWaiting(unique);
    })();
    return () => {
      cancelled = true;
    };
  }, [court.sessionId]);

  const stagedPlayers = court.staged?.players ?? [];

  const togglePlayer = (playerId: string) => {
    setSelectedIds((current) => {
      if (current.includes(playerId)) return current.filter((id) => id !== playerId);
      if (current.length >= TARGET_COUNT) return current;
      return [...current, playerId];
    });
  };

  const handleWaitingTap = (playerId: string) => {
    if (mode === 'swap') {
      if (!swapOutId) return;
      onSwap(swapOutId, playerId);
      return;
    }
    togglePlayer(playerId);
  };

  const playerChip = (player: Player, opts: { selected: boolean; disabled?: boolean; onClick: () => void }) => (
    <button
      type="button"
      key={player.id}
      onClick={opts.onClick}
      disabled={opts.disabled}
      className={`w-full flex items-center justify-between gap-2 px-3 py-3 rounded-xl border text-left transition-colors ${
        opts.selected
          ? 'bg-volt/15 border-volt/50 text-white'
          : 'bg-obsidian-dark/60 border-card-border/50 text-text-secondary hover:text-white hover:border-card-border'
      } disabled:opacity-40 disabled:cursor-not-allowed`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <span className="text-xs font-mono font-bold px-1.5 py-0.5 rounded bg-obsidian-dark border border-card-border">
          {SKILL_LEVEL_ABBREV[player.skillLevel]}
        </span>
        <span className="text-sm font-semibold truncate">{player.name}</span>
      </span>
      {opts.selected && <Check className="w-4 h-4 text-volt shrink-0" />}
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-card-surface border border-card-border p-6 shadow-2xl max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        data-testid="player-pick-modal"
      >
        <div className="flex items-center justify-between pb-4 border-b border-card-border">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              {mode === 'swap' ? 'Change players' : 'Pick / Swap Players'}
            </h2>
            <p className="text-xs text-text-secondary font-mono">
              Court {court.courtNumber} · {waiting.length} waiting
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-obsidian-dark hover:bg-card-border text-text-secondary hover:text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === 'swap' && (
          <div className="pt-4 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Tap a player to replace
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {stagedPlayers.map((player) =>
                playerChip(player, {
                  selected: swapOutId === player.id,
                  onClick: () => setSwapOutId((id) => (id === player.id ? null : player.id)),
                })
              )}
            </div>
            {swapOutId && (
              <p className="flex items-center gap-1.5 text-xs text-tangerine font-semibold">
                <ArrowRightLeft className="w-3.5 h-3.5" />
                Now tap a waiting player to swap in
              </p>
            )}
          </div>
        )}

        <div className="pt-4 flex-1 overflow-y-auto space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            {mode === 'swap' ? 'Waiting line' : `Waiting line (${waiting.length})`}
          </h3>
          {waiting.length === 0 ? (
            <p className="text-sm text-text-secondary py-4 text-center">
              No players waiting in the queue.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {waiting.map((player) =>
                playerChip(player, {
                  selected:
                    mode === 'swap' ? false : selectedIds.includes(player.id),
                  disabled:
                    mode === 'swap'
                      ? !swapOutId
                      : !selectedIds.includes(player.id) &&
                        selectedIds.length >= TARGET_COUNT,
                  onClick: () => handleWaitingTap(player.id),
                })
              )}
            </div>
          )}
        </div>

        <div className="pt-4 mt-2 border-t border-card-border flex items-center gap-2">
          <span className="text-xs font-mono text-text-secondary">
            {mode === 'swap'
              ? `${stagedPlayers.length} staged`
              : `${selectedIds.length}/${TARGET_COUNT} selected`}
          </span>
          <div className="flex-1" />
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-4 rounded-lg bg-obsidian-dark border border-card-border text-xs font-semibold text-text-secondary hover:text-white"
          >
            Cancel
          </button>
          {mode === 'pick' && (
            <button
              type="button"
              disabled={selectedIds.length !== TARGET_COUNT}
              onClick={() => onConfirm(selectedIds)}
              className="h-11 px-4 rounded-lg bg-volt hover:bg-volt-hover text-obsidian-dark font-bold text-xs flex items-center gap-1.5 shadow-md shadow-volt/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              data-testid="confirm-pick-players"
            >
              Stage four
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
