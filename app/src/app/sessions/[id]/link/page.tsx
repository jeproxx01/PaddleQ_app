'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Radio,
  Copy,
  Check,
  RefreshCw,
  Tablet,
  Tv,
  Monitor,
  Wifi,
  ExternalLink,
} from 'lucide-react';
import { useSessionId } from '@/features/layout/SessionContext';
import { useDeviceLink } from '@/features/linking/DeviceLinkContext';
import type { LinkableDeviceRole } from '@/features/linking/signalingStore';

const ROLE_OPTIONS: {
  role: LinkableDeviceRole;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    role: 'scorer',
    label: 'Scorer Tablet',
    description: 'Score entry only for active courts',
    icon: Tablet,
  },
  {
    role: 'display',
    label: 'TV Display',
    description: 'Full-screen read-only broadcast (/show)',
    icon: Tv,
  },
  {
    role: 'kiosk',
    label: 'Kiosk',
    description: 'Full organizer & dispatch controls',
    icon: Monitor,
  },
];

export default function DeviceLinkingPage() {
  const sessionId = useSessionId();
  const deviceLink = useDeviceLink();
  const joinCode = deviceLink?.joinCode ?? '';
  const peers = deviceLink?.peers ?? [];

  const [inviteRole, setInviteRole] = useState<LinkableDeviceRole>('scorer');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const joinUrl =
    typeof window !== 'undefined' && joinCode
      ? `${window.location.origin}/join?code=${joinCode}&role=${inviteRole}`
      : `/join?code=${joinCode}&role=${inviteRole}`;

  useEffect(() => {
    if (typeof window === 'undefined' || !joinCode) return;
    let cancelled = false;

    QRCode.toDataURL(joinUrl, {
      width: 280,
      margin: 2,
      color: {
        dark: '#0d1117',
        light: '#ffffff',
      },
    })
      .then((uri) => {
        if (!cancelled) setQrDataUrl(uri);
      })
      .catch((err) => console.error('Failed to generate linking QR:', err));

    return () => {
      cancelled = true;
    };
  }, [joinCode, joinUrl]);

  const copyCode = () => {
    if (!joinCode || !navigator?.clipboard?.writeText) return;
    void navigator.clipboard.writeText(joinCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const copyUrl = () => {
    if (!joinUrl || !navigator?.clipboard?.writeText) return;
    void navigator.clipboard.writeText(joinUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <div className="min-h-full p-6 max-w-5xl mx-auto flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-card-border">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-volt/10 text-volt border border-volt/25">
            <Radio className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">
              Device Linking
            </h1>
            <p className="text-sm text-text-secondary">
              Connect Scorer tablets and TV Displays over local Wi-Fi via WebRTC (no internet required).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono">
          <Wifi className="w-3.5 h-3.5" />
          LAN WebRTC Host Active
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Join Code & QR */}
        <section className="rounded-2xl bg-card-surface border border-card-border p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-mono uppercase tracking-wider text-text-secondary">
                Local Join Code
              </h2>
              <p className="text-4xl font-black font-mono tracking-[0.2em] text-volt mt-1">
                {joinCode || '------'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copyCode}
                className="px-3 py-2 rounded-xl bg-obsidian-dark border border-card-border hover:border-volt/50 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => deviceLink?.regenerateJoinCode()}
                title="Generate a new join code"
                className="p-2 rounded-xl bg-obsidian-dark border border-card-border hover:border-volt/50 text-text-secondary hover:text-white transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Role selector for QR */}
          <div>
            <p className="text-xs font-semibold text-text-secondary mb-2">
              Invite Role for QR Code
            </p>
            <div className="grid grid-cols-3 gap-2">
              {ROLE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = inviteRole === opt.role;
                return (
                  <button
                    key={opt.role}
                    type="button"
                    onClick={() => setInviteRole(opt.role)}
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
                    <div className="text-xs font-bold">{opt.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* QR Code */}
          <div className="flex flex-col items-center">
            <div className="p-4 rounded-2xl bg-white border-4 border-volt/80 shadow-lg">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt={`QR Code to join session ${sessionId} as ${inviteRole}`}
                  className="w-56 h-56 block rounded-lg"
                />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-obsidian-dark font-mono text-xs">
                  Generating QR…
                </div>
              )}
            </div>

            <div className="mt-4 w-full flex items-center gap-2 p-2 rounded-xl bg-obsidian-dark border border-card-border">
              <span className="flex-1 text-[11px] font-mono text-text-secondary truncate px-2">
                {joinUrl}
              </span>
              <button
                type="button"
                onClick={copyUrl}
                className="px-3 py-1.5 rounded-lg bg-card-surface hover:bg-card-border text-xs font-semibold text-white flex items-center gap-1.5 shrink-0"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </>
                )}
              </button>
              <a
                href={joinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 rounded-lg bg-card-surface hover:bg-card-border text-text-secondary hover:text-white shrink-0"
                title="Open join page in new tab"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </section>

        {/* Right: Connected Devices */}
        <section className="rounded-2xl bg-card-surface border border-card-border p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">
              Linked Devices ({peers.length})
            </h2>
            <span className="text-xs font-mono text-text-secondary">
              WebRTC DataChannel
            </span>
          </div>

          {peers.length === 0 ? (
            <div className="flex-1 min-h-[220px] rounded-xl border border-dashed border-card-border bg-obsidian-dark/50 flex flex-col items-center justify-center p-6 text-center">
              <Radio className="w-8 h-8 text-text-secondary mb-3" />
              <p className="text-sm font-semibold text-white">
                No devices linked yet
              </p>
              <p className="text-xs text-text-secondary mt-1 max-w-xs">
                Open PaddleQ on a Scorer tablet or TV Display, tap &quot;Join Device&quot;, and scan the QR code or enter <span className="font-mono text-volt">{joinCode}</span>.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {peers.map((peer) => (
                <div
                  key={peer.peerId}
                  className="p-4 rounded-xl bg-obsidian-dark border border-card-border flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <span className="p-2 rounded-lg bg-card-surface text-volt">
                      {peer.role === 'display' ? (
                        <Tv className="w-4 h-4" />
                      ) : peer.role === 'scorer' ? (
                        <Tablet className="w-4 h-4" />
                      ) : (
                        <Monitor className="w-4 h-4" />
                      )}
                    </span>
                    <div>
                      <div className="text-sm font-bold text-white">
                        {peer.deviceName || `${peer.role.toUpperCase()} Device`}
                      </div>
                      <div className="text-xs font-mono text-text-secondary">
                        Role: {peer.role} · {peer.peerId.slice(0, 8)}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-mono font-semibold ${
                      peer.status === 'connected'
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : peer.status === 'connecting'
                        ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                        : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                    }`}
                  >
                    {peer.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-auto p-4 rounded-xl bg-obsidian-dark/70 border border-card-border text-xs text-text-secondary space-y-1.5">
            <p className="font-semibold text-white">Role Capabilities</p>
            <p>
              <span className="text-volt font-semibold">Kiosk:</span> Full organizer controls, audio calls, queue &amp; dispatch.
            </p>
            <p>
              <span className="text-cyan font-semibold">Scorer:</span> Tap active courts to enter scores; syncs immediately to Kiosk &amp; TV.
            </p>
            <p>
              <span className="text-emerald-400 font-semibold">Display:</span> Full-screen read-only Broadcast view (`/show`).
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
