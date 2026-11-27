import { describe, it, expect, vi, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import { startPeerLinkSession } from './webrtcLinkManager';

/**
 * The WebRTC manager orchestrates browser-native APIs (RTCPeerConnection,
 * RTCDataChannel, fetch) that do not exist in the Node test runtime. These
 * tests stub those globals and drive the handshake manually so we can cover
 * the manager's own logic: the "not connected" guard and the request/ack
 * round-trip that lets a Scorer tablet record a score with confirmation.
 */

interface FakeMessageEvent {
  data: string;
}

class FakeDataChannel {
  readyState: 'connecting' | 'open' | 'closing' | 'closed' = 'connecting';
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((ev: FakeMessageEvent) => void) | null = null;

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = 'closed';
    this.onclose?.();
  }
}

const instances: FakePeerConnection[] = [];

class FakePeerConnection {
  remoteDescription: unknown = null;
  onicecandidate: ((ev: { candidate: unknown }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  ondatachannel: ((ev: { channel: FakeDataChannel }) => void) | null = null;
  connectionState = 'connecting';

  constructor() {
    instances.push(this);
  }

  async createAnswer() {
    return { type: 'answer', sdp: 'fake-sdp' };
  }

  async setLocalDescription() {
    return undefined;
  }

  async setRemoteDescription() {
    this.remoteDescription = {};
  }

  async addIceCandidate() {
    return undefined;
  }

  close() {
    this.connectionState = 'closed';
  }
}

function stubFetch({
  join = { sessionId: 's1', hostPeerId: 'host-1' },
}: { join?: { sessionId: string; hostPeerId: string } } = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
      if (init?.method === 'POST') {
        const body = JSON.parse(init.body ?? '{}') as { action?: string };
        if (body.action === 'join') {
          return {
            ok: true,
            json: async () => join,
          };
        }
        return { ok: true, json: async () => ({ ok: true }) };
      }
      // GET poll — no inbound signaling messages
      return { ok: true, json: async () => ({ messages: [] }) };
    })
  );
}

describe('webrtcLinkManager (peer)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    instances.length = 0;
  });

  it('rejects sendRecordScore when there is no open data channel', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        json: async () => ({ error: 'Invalid or expired join code.' }),
      }))
    );

    const onStatusChange = vi.fn();
    const controller = startPeerLinkSession({
      joinCode: 'ZZZZZZ',
      peerId: 'peer-1',
      role: 'scorer',
      onStatusChange,
    });

    await expect(
      controller.sendRecordScore({
        sessionId: 's1',
        matchId: 'm1',
        score1: 11,
        score2: 5,
        winningTeam: 1,
      })
    ).rejects.toThrow('Not connected to Kiosk host.');

    controller.stop();
  });

  it('sends RECORD_SCORE over the data channel and resolves on ACTION_ACK', async () => {
    stubFetch();
    vi.stubGlobal('RTCPeerConnection', FakePeerConnection);

    const onStatusChange = vi.fn();
    const onSessionResolved = vi.fn();
    const controller = startPeerLinkSession({
      joinCode: 'PQ4829',
      peerId: 'peer-1',
      role: 'scorer',
      deviceName: 'Court 1 Tablet',
      onStatusChange,
      onSessionResolved,
    });

    await vi.waitFor(() => expect(instances.length).toBeGreaterThan(0));
    expect(onSessionResolved).toHaveBeenCalledWith('s1');

    // Simulate the host's answer establishing the data channel.
    const channel = new FakeDataChannel();
    channel.readyState = 'open';
    instances[0].ondatachannel?.({ channel });
    channel.onopen?.();
    expect(onStatusChange).toHaveBeenCalledWith('connected');

    const sendPromise = controller.sendRecordScore({
      sessionId: 's1',
      matchId: 'm1',
      score1: 11,
      score2: 7,
      winningTeam: 1,
    });

    expect(channel.sent).toHaveLength(1);
    const sent = JSON.parse(channel.sent[0]) as {
      type: string;
      requestId: string;
      sessionId: string;
      matchId: string;
      score1: number;
      score2: number;
      winningTeam: number;
    };
    expect(sent).toMatchObject({
      type: 'RECORD_SCORE',
      sessionId: 's1',
      matchId: 'm1',
      score1: 11,
      score2: 7,
      winningTeam: 1,
    });
    expect(sent.requestId).toBeTruthy();

    // Host confirms the score was recorded.
    channel.onmessage?.({
      data: JSON.stringify({
        type: 'ACTION_ACK',
        requestId: sent.requestId,
        ok: true,
      }),
    });

    await expect(sendPromise).resolves.toBeUndefined();

    controller.stop();
  });

  it('rejects sendRecordScore when the host rejects the action', async () => {
    stubFetch();
    vi.stubGlobal('RTCPeerConnection', FakePeerConnection);

    const controller = startPeerLinkSession({
      joinCode: 'PQ4829',
      peerId: 'peer-1',
      role: 'display',
      onStatusChange: vi.fn(),
    });

    await vi.waitFor(() => expect(instances.length).toBeGreaterThan(0));

    const channel = new FakeDataChannel();
    channel.readyState = 'open';
    instances[0].ondatachannel?.({ channel });
    channel.onopen?.();

    const sendPromise = controller.sendRecordScore({
      sessionId: 's1',
      matchId: 'm1',
      score1: 11,
      score2: 7,
      winningTeam: 1,
    });
    const sent = JSON.parse(channel.sent[0]) as { requestId: string };

    channel.onmessage?.({
      data: JSON.stringify({
        type: 'ACTION_ACK',
        requestId: sent.requestId,
        ok: false,
        error: 'Display devices are read-only and cannot record scores.',
      }),
    });

    await expect(sendPromise).rejects.toThrow(
      'Display devices are read-only'
    );

    controller.stop();
  });
});
