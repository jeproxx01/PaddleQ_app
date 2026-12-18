'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ListOrdered, AlertTriangle, CalendarRange, Lock } from 'lucide-react';
import { type GameMode, type Player } from '../../db/db';
import { SKILL_LEVEL_ABBREV } from '../../shared/display';
import { type StackWithPlayers } from '../queue/queueService';
import { previewNextGames, type NextGamePreview } from '../dispatch/nextGamesService';
import {
  getScheduledFixtures,
  type ScheduledFixturePreview,
} from '../tournament/tournamentService';

/**
 * Queue Drawer — the right-hand (~35%) pane of the Command Center (ticket #03).
 *
 * Offers a `Next games (N)` / `Waiting line (N)` segmented switcher for Open Play
 * and Winner vs Loser Pools. `Next games` previews the ranked candidate foursomes
 * Auto-fill would stage next; `Waiting line` lists the raw waiting stacks. In
 * Winner Takes All the drawer instead lists the scheduled Round Robin fixtures.
 * There is deliberately no `Manual premade` switch — manual composition happens
 * via the court card's `Pick / Swap Players` action.
 */

type DrawerTab = 'next' | 'waiting';

interface QueueDrawerProps {
  sessionId: string;
  gameMode: GameMode;
  stacks: StackWithPlayers[];
  /** Bump (courts/stacks identity) to recompute previews after a board change. */
  refreshKey: string;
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

function TeamPair({ players, accent }: { players: Player[]; accent: string }) {
  return (
    <div className="flex-1 min-w-0 p-2 rounded-lg bg-obsidian-dark/70 border border-card-border/40">
      <div className="text-[10px] font-mono uppercase tracking-wider text-text-secondary mb-1">
        {accent === 'cyan' ? 'Team A' : 'Team B'}
      </div>
      <div className="flex items-center gap-1 flex-wrap">
        {players.map((p) => (
          <React.Fragment key={p.id}>
            <span className={`text-xs font-semibold text-white truncate ${accent === 'cyan' ? 'text-cyan' : 'text-volt'}`}>
              {p.name}
            </span>
            <SkillBadge player={p} />
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function NextGameCard({
  preview,
  index,
}: {
  preview: NextGamePreview;
  index: number;
}) {
  const isFirst = index === 0;
  const reasonLabel = preview.reasons[0] ?? 'Waited longest';

  return (
    <div
      data-testid={`next-game-${index + 1}`}
      className={`rounded-xl border p-3 transition-colors ${
        isFirst
          ? 'border-volt/50 bg-card-surface shadow-volt/5'
          : 'border-card-border/60 bg-card-surface/60'
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
            isFirst
              ? 'bg-volt text-obsidian-dark'
              : 'bg-obsidian-dark border border-card-border text-text-secondary'
          }`}
        >
          #{index + 1}
        </span>
        <span className="text-[11px] font-mono text-text-secondary truncate max-w-[55%]">
          {reasonLabel}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <TeamPair players={preview.team1} accent="cyan" />
        <span className="text-[10px] font-bold tracking-widest text-text-secondary shrink-0">VS</span>
        <TeamPair players={preview.team2} accent="volt" />
      </div>

      {preview.hasRepeatMatchup && (
        <div className="mt-2 flex items-start gap-1.5 text-[11px] text-tangerine">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            faced before
            {preview.tooFewWaitingToAvoid && ' · too few waiting to avoid it'}
          </span>
        </div>
      )}
    </div>
  );
}

function FixtureCard({ fixture }: { fixture: ScheduledFixturePreview }) {
  return (
    <div
      data-testid={`fixture-round-${fixture.round}`}
      className="rounded-xl border border-card-border/60 bg-card-surface/60 p-3"
    >
      <div className="flex items-center justify-between mb-2">
        <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-obsidian-dark border border-card-border text-text-secondary">
          Round {fixture.round}
        </span>
        <CalendarRange className="w-3.5 h-3.5 text-text-secondary" />
      </div>
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 p-2 rounded-lg bg-obsidian-dark/70 border border-card-border/40">
          <div className="text-[10px] font-mono uppercase tracking-wider text-text-secondary mb-1">
            Team 1
          </div>
          <div className="text-xs font-semibold text-cyan truncate">{fixture.team1Name}</div>
          <div className="text-[10px] text-text-secondary/70 truncate">
            {fixture.team1PlayerNames.join(' & ')}
          </div>
        </div>
        <span className="text-[10px] font-bold tracking-widest text-text-secondary shrink-0">VS</span>
        <div className="flex-1 min-w-0 p-2 rounded-lg bg-obsidian-dark/70 border border-card-border/40">
          <div className="text-[10px] font-mono uppercase tracking-wider text-text-secondary mb-1">
            Team 2
          </div>
          <div className="text-xs font-semibold text-volt truncate">{fixture.team2Name}</div>
          <div className="text-[10px] text-text-secondary/70 truncate">
            {fixture.team2PlayerNames.join(' & ')}
          </div>
        </div>
      </div>
    </div>
  );
}

export function QueueDrawer({ sessionId, gameMode, stacks, refreshKey }: QueueDrawerProps) {
  const isTournament = gameMode === 'winner-takes-all-round-robin';
  const [tab, setTab] = useState<DrawerTab>(isTournament ? 'waiting' : 'next');
  const [previews, setPreviews] = useState<NextGamePreview[]>([]);
  const [fixtures, setFixtures] = useState<ScheduledFixturePreview[]>([]);

  useEffect(() => {
    if (isTournament) {
      void getScheduledFixtures(sessionId).then(setFixtures);
    } else {
      void previewNextGames(sessionId).then(setPreviews);
    }
  }, [sessionId, isTournament, refreshKey]);

  const waitingPlayerCount = stacks.reduce((n, s) => n + s.playerIds.length, 0);

  return (
    <section
      data-testid="queue-drawer"
      className="rounded-2xl bg-card-surface border border-card-border flex flex-col h-full min-h-0"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="flex items-center gap-2">
          <ListOrdered className="w-4 h-4 text-volt" />
          <h2 className="text-sm font-bold tracking-tight text-white">Queue</h2>
        </div>
        <Link
          href={`/sessions/${sessionId}/queue`}
          className="text-[11px] font-mono text-cyan hover:text-white flex items-center gap-1"
        >
          Full rack
          <span aria-hidden>→</span>
        </Link>
      </div>

      {/* Segmented switcher (not shown for WTA — fixtures replace Next games) */}
      {!isTournament && (
        <div className="px-4 pb-3">
          <div
            role="tablist"
            aria-label="Queue drawer tabs"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-obsidian-dark border border-card-border"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'next'}
              onClick={() => setTab('next')}
              className={`px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'next'
                  ? 'bg-card-surface text-white border border-card-border'
                  : 'text-text-secondary hover:text-white'
              }`}
            >
              Next games ({previews.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'waiting'}
              onClick={() => setTab('waiting')}
              className={`px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'waiting'
                  ? 'bg-card-surface text-white border border-card-border'
                  : 'text-text-secondary hover:text-white'
              }`}
            >
              Waiting line ({waitingPlayerCount})
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="px-4 pb-4 flex-1 overflow-y-auto min-h-0">
        {isTournament ? (
          fixtures.length === 0 ? (
            <p className="text-xs text-text-secondary text-center py-8">
              No scheduled fixtures.
            </p>
          ) : (
            <div className="space-y-2">
              {fixtures.map((f) => (
                <FixtureCard key={f.id} fixture={f} />
              ))}
            </div>
          )
        ) : tab === 'next' ? (
          previews.length === 0 ? (
            <p className="text-xs text-text-secondary text-center py-8">
              Not enough ready players to preview a game.
            </p>
          ) : (
            <div className="space-y-2">
              {previews.map((p, i) => (
                <NextGameCard key={p.playerIds.join('|')} preview={p} index={i} />
              ))}
            </div>
          )
        ) : stacks.length === 0 ? (
          <p className="text-xs text-text-secondary text-center py-8">No players waiting.</p>
        ) : (
          <div className="space-y-2">
            {stacks.map((stack) => (
              <div
                key={stack.id}
                data-testid="waiting-stack"
                className="rounded-xl border border-card-border/60 bg-card-surface/60 p-3"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-mono text-text-secondary">
                    {stack.playerIds.length}/4
                    {stack.entryType === 'pair' && ' pair'}
                    {stack.entryType === 'foursome' && ' foursome'}
                  </span>
                  {stack.teamLockId && (
                    <span className="flex items-center gap-1 text-[10px] font-mono text-cyan">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 flex-wrap">
                  {stack.players.map((p) => (
                    <React.Fragment key={p.id}>
                      <span className="text-xs font-semibold text-white">{p.name}</span>
                      <SkillBadge player={p} />
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
