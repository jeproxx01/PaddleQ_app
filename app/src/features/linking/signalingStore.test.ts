import { describe, it, expect, beforeEach } from 'vitest';
import { createSignalingStore, type SignalingStore } from './signalingStore';

describe('signalingStore', () => {
  let store: SignalingStore;

  beforeEach(() => {
    store = createSignalingStore();
  });

  it('registers a room and allows a peer to join with a role', () => {
    store.registerRoom('PQ4829', 'session-1', 'host-1');

    const res = store.joinRoom('pq4829', 'scorer-1', 'scorer', 'Court 1 Tablet');
    expect(res).toEqual({
      ok: true,
      sessionId: 'session-1',
      hostPeerId: 'host-1',
    });

    const hostInbox = store.drainMessages('PQ4829', 'host-1');
    expect(hostInbox).toHaveLength(1);
    expect(hostInbox[0]).toMatchObject({
      type: 'peer-joined',
      fromPeerId: 'scorer-1',
      role: 'scorer',
      deviceName: 'Court 1 Tablet',
    });

    // Draining again returns empty
    expect(store.drainMessages('PQ4829', 'host-1')).toEqual([]);
  });

  it('rejects joining an unknown join code', () => {
    const res = store.joinRoom('XXXXXX', 'scorer-1', 'scorer');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toMatch(/invalid/i);
    }
  });

  it('routes offer, answer, and ice signals between host and peer', () => {
    store.registerRoom('ABCD23', 'session-2', 'host-1');
    store.joinRoom('ABCD23', 'display-1', 'display');
    store.drainMessages('ABCD23', 'host-1');

    store.enqueueSignal('ABCD23', {
      type: 'offer',
      fromPeerId: 'host-1',
      toPeerId: 'display-1',
      payload: { sdp: 'v=0 offer' },
    });

    const peerInbox = store.drainMessages('ABCD23', 'display-1');
    expect(peerInbox).toHaveLength(1);
    expect(peerInbox[0]).toMatchObject({
      type: 'offer',
      fromPeerId: 'host-1',
      toPeerId: 'display-1',
      payload: { sdp: 'v=0 offer' },
    });

    store.enqueueSignal('ABCD23', {
      type: 'answer',
      fromPeerId: 'display-1',
      toPeerId: 'host-1',
      payload: { sdp: 'v=0 answer' },
    });

    store.enqueueSignal('ABCD23', {
      type: 'ice',
      fromPeerId: 'display-1',
      toPeerId: 'host-1',
      payload: { candidate: 'candidate:1 1 udp 2122260223 192.168.1.10 50000 typ host' },
    });

    const hostInbox = store.drainMessages('ABCD23', 'host-1');
    expect(hostInbox).toHaveLength(2);
    expect(hostInbox.map((m) => m.type)).toEqual(['answer', 'ice']);
  });

  it('supports reconnecting with the same peerId and notifies the host', () => {
    store.registerRoom('RECON1', 'session-3', 'host-1');
    store.joinRoom('RECON1', 'scorer-1', 'scorer');
    store.drainMessages('RECON1', 'host-1');

    const rejoin = store.joinRoom('RECON1', 'scorer-1', 'scorer');
    expect(rejoin.ok).toBe(true);

    const hostInbox = store.drainMessages('RECON1', 'host-1');
    expect(hostInbox).toHaveLength(1);
    expect(hostInbox[0]).toMatchObject({
      type: 'peer-joined',
      fromPeerId: 'scorer-1',
      role: 'scorer',
    });
  });

  it('notifies host when a peer leaves', () => {
    store.registerRoom('LEAVE1', 'session-4', 'host-1');
    store.joinRoom('LEAVE1', 'scorer-1', 'scorer');
    store.drainMessages('LEAVE1', 'host-1');

    store.leaveRoom('LEAVE1', 'scorer-1');
    const hostInbox = store.drainMessages('LEAVE1', 'host-1');
    expect(hostInbox).toHaveLength(1);
    expect(hostInbox[0]).toMatchObject({
      type: 'peer-left',
      fromPeerId: 'scorer-1',
    });
  });
});
