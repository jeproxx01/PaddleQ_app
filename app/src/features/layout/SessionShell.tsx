'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { db, type Session } from '@/db/db';
import {
  DeviceLinkProvider,
  useDeviceLink,
} from '@/features/linking/DeviceLinkContext';
import { SessionIdContext } from './SessionContext';
import { SessionSidebar } from './SessionSidebar';

function SessionShellInner({
  sessionId,
  children,
}: {
  sessionId: string;
  children: React.ReactNode;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const pathname = usePathname();
  const router = useRouter();
  const deviceLink = useDeviceLink();
  const role = deviceLink?.role ?? 'kiosk';

  // The Broadcast Screen (/show) and Display/Scorer roles render without organizer sidebar chrome
  const isBroadcast = pathname?.endsWith('/show') || role === 'display';
  const isScorer = pathname?.endsWith('/scorer') || role === 'scorer';

  // Enforce role-scoped routes for Display (/show) and Scorer (/scorer)
  useEffect(() => {
    if (!sessionId) return;
    if (role === 'display' && !pathname?.endsWith('/show')) {
      router.replace(`/sessions/${sessionId}/show`);
    } else if (role === 'scorer' && !pathname?.endsWith('/scorer')) {
      router.replace(`/sessions/${sessionId}/scorer`);
    }
  }, [role, pathname, router, sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    db.sessions.get(sessionId).then((s) => {
      if (!cancelled) setSession(s ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (isBroadcast || isScorer) {
    return (
      <main className="h-screen w-screen bg-obsidian-dark text-white overflow-y-auto">
        {children}
      </main>
    );
  }

  return (
    <div className="flex flex-col md:flex-row h-screen w-screen bg-obsidian-dark text-white">
      <Suspense fallback={<div className="hidden md:block w-20 shrink-0 border-r border-card-border" />}>
        <SessionSidebar
          sessionId={sessionId}
          sessionName={session?.name}
          status={session?.status}
        />
      </Suspense>
      <main className="flex-1 overflow-y-auto pb-14 md:pb-0">{children}</main>
    </div>
  );
}

export function SessionShell({
  sessionId,
  children,
}: {
  sessionId: string;
  children: React.ReactNode;
}) {
  return (
    <SessionIdContext.Provider value={sessionId}>
      <DeviceLinkProvider sessionId={sessionId}>
        <SessionShellInner sessionId={sessionId}>{children}</SessionShellInner>
      </DeviceLinkProvider>
    </SessionIdContext.Provider>
  );
}
