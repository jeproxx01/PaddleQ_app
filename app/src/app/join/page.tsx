'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Radio,
  Tablet,
  Tv,
  Monitor,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Wifi,
} from 'lucide-react';
import { saveStoredPeerLinkConfig } from '@/features/linking/DeviceLinkContext';
import type { LinkableDeviceRole } from '@/features/linking/signalingStore';
import {
  startPeerLinkSession,
  type ConnectionStatus,
  type PeerLinkController,
} from '@/features/linking/webrtcLinkManager';

const ROLES: {
  id: LinkableDeviceRole;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'scorer',
    title: 'Scorer',
    subtitle: 'Score entry for active courts',
    icon: Tablet,
  },
  {
    id: 'display',
    title: 'Display',
    subtitle: 'Read-only TV broadcast (/show)',
    icon: Tv,
  },
  {
    id: 'kiosk',
    title: 'Kiosk',
    subtitle: 'Full organizer & dispatch board',
    icon: Monitor,
  },
];

function JoinDeviceForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialCode = (searchParams.get('code') ?? '').toUpperCase();
  const rawRole = searchParams.get('role');
  const initialRole: LinkableDeviceRole =
    rawRole === 'display' || rawRole === 'kiosk' || rawRole === 'scorer'
      ? rawRole
      : 'scorer';

  const [joinCode, setJoinCode] = useState(initialCode);
  const [role, setRole] = useState<LinkableDeviceRole>(initialRole);
  const [deviceName, setDeviceName] = useState('');
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  const controllerRef = useRef<PeerLinkController | null>(null);

  useEffect(() => {
    return () => {
      controllerRef.current?.stop();
    };
  }, []);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) {
      setError('Enter the 6-character join code shown on the Kiosk.');
      return;
    }

    controllerRef.current?.stop();
    setError(null);
    setStatus('connecting');

    const peerId = `peer-${crypto.randomUUID().slice(0, 8)}`;
    let resolvedSessionId: string | null = null;
    let navigated = false;

    const controller = startPeerLinkSession({
      joinCode: code,
      peerId,
      role,
      deviceName: deviceName.trim() || undefined,
      onStatusChange: (nextStatus, err) => {
        setStatus(nextStatus);
        if (err) setError(err);
      },
      onSessionResolved: (sid) => {
        resolvedSessionId = sid;
      },
      onSnapshotApplied: (snapshot) => {
        if (navigated) return;
        navigated = true;
        const sid = resolvedSessionId || snapshot.session.id;
        saveStoredPeerLinkConfig(sid, {
          joinCode: code,
          peerId,
          role,
          deviceName: deviceName.trim() || undefined,
        });
        // Hand off cleanly to the role-scoped route where DeviceLinkProvider takes over
        controller.stop();
        if (role === 'display') {
          router.push(`/sessions/${sid}/show`);
        } else if (role === 'scorer') {
          router.push(`/sessions/${sid}/scorer`);
        } else {
          router.push(`/sessions/${sid}`);
        }
      },
    });

    controllerRef.current = controller;
  };

  return (
    <div className="min-h-screen bg-obsidian-dark text-white flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl bg-card-surface border border-card-border p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-card-border mb-6">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-volt/10 text-volt border border-volt/25">
              <Radio className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-xl font-black tracking-tight">
                Link to Session
              </h1>
              <p className="text-xs text-text-secondary">
                Local Wi-Fi WebRTC · No internet needed
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="p-2 rounded-xl bg-obsidian-dark hover:bg-card-border text-text-secondary hover:text-white transition-colors"
            title="Back to Home"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>

        <form onSubmit={handleJoin} className="flex flex-col gap-5">
          <div>
            <label
              htmlFor="join-code"
              className="block text-xs font-semibold uppercase tracking-wider text-text-secondary mb-2"
            >
              Join Code
            </label>
            <input
              id="join-code"
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="e.g. PQ4829"
              maxLength={8}
              className="w-full h-14 px-4 rounded-xl bg-obsidian-dark border border-card-border focus:border-volt outline-none text-2xl font-mono font-black tracking-[0.2em] text-center text-volt uppercase"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-text-secondary mb-2">
              Device Role
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ROLES.map((r) => {
                const Icon = r.icon;
                const active = role === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRole(r.id)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      active
                        ? 'border-volt bg-volt/10 text-white'
                        : 'border-card-border bg-obsidian-dark/70 text-text-secondary hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 mb-1.5 ${
                        active ? 'text-volt' : 'text-text-secondary'
                      }`}
                    />
                    <div className="text-xs font-bold">{r.title}</div>
                    <div className="text-[10px] text-text-secondary leading-tight mt-0.5">
                      {r.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="device-name"
              className="block text-xs font-semibold uppercase tracking-wider text-text-secondary mb-2"
            >
              Device Name (optional)
            </label>
            <input
              id="device-name"
              type="text"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="e.g. Court 1 Tablet"
              className="w-full h-11 px-4 rounded-xl bg-obsidian-dark border border-card-border focus:border-volt outline-none text-sm text-white"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={status === 'connecting'}
            className="h-12 rounded-xl bg-volt hover:bg-volt-hover disabled:opacity-60 text-obsidian-dark font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            {status === 'connecting' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Connecting over LAN…
              </>
            ) : (
              <>
                <Wifi className="w-4 h-4" />
                Join Session
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-obsidian-dark flex items-center justify-center text-volt font-mono">
          Loading…
        </div>
      }
    >
      <JoinDeviceForm />
    </Suspense>
  );
}
