import { NextRequest, NextResponse } from 'next/server';
import {
  getGlobalSignalingStore,
  type LinkableDeviceRole,
} from '@/features/linking/signalingStore';

type SignalPostBody =
  | {
      action: 'register';
      joinCode: string;
      sessionId: string;
      hostPeerId: string;
    }
  | {
      action: 'join';
      joinCode: string;
      peerId: string;
      role: LinkableDeviceRole;
      deviceName?: string;
    }
  | {
      action: 'signal';
      joinCode: string;
      fromPeerId: string;
      toPeerId: string;
      type: 'offer' | 'answer' | 'ice';
      payload: unknown;
    }
  | {
      action: 'leave';
      joinCode: string;
      peerId: string;
    };

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const joinCode = searchParams.get('joinCode') ?? '';
  const peerId = searchParams.get('peerId') ?? '';

  if (!joinCode || !peerId) {
    return NextResponse.json(
      { error: 'Missing joinCode or peerId' },
      { status: 400 }
    );
  }

  const store = getGlobalSignalingStore();
  const messages = store.drainMessages(joinCode, peerId);
  return NextResponse.json({ messages });
}

export async function POST(req: NextRequest) {
  let body: SignalPostBody;
  try {
    body = (await req.json()) as SignalPostBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const store = getGlobalSignalingStore();

  switch (body.action) {
    case 'register': {
      if (!body.joinCode || !body.sessionId || !body.hostPeerId) {
        return NextResponse.json(
          { error: 'Missing register parameters' },
          { status: 400 }
        );
      }
      store.registerRoom(body.joinCode, body.sessionId, body.hostPeerId);
      return NextResponse.json({ ok: true });
    }

    case 'join': {
      if (!body.joinCode || !body.peerId || !body.role) {
        return NextResponse.json(
          { error: 'Missing join parameters' },
          { status: 400 }
        );
      }
      const result = store.joinRoom(
        body.joinCode,
        body.peerId,
        body.role,
        body.deviceName
      );
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 404 });
      }
      return NextResponse.json(result);
    }

    case 'signal': {
      if (!body.joinCode || !body.fromPeerId || !body.toPeerId || !body.type) {
        return NextResponse.json(
          { error: 'Missing signal parameters' },
          { status: 400 }
        );
      }
      const ok = store.enqueueSignal(body.joinCode, {
        type: body.type,
        fromPeerId: body.fromPeerId,
        toPeerId: body.toPeerId,
        payload: body.payload,
      });
      if (!ok) {
        return NextResponse.json({ error: 'Room not found' }, { status: 404 });
      }
      return NextResponse.json({ ok: true });
    }

    case 'leave': {
      if (!body.joinCode || !body.peerId) {
        return NextResponse.json(
          { error: 'Missing leave parameters' },
          { status: 400 }
        );
      }
      store.leaveRoom(body.joinCode, body.peerId);
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
}
