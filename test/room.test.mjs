import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { hostRoom, inviteLinks, joinRoom, newSession, readInvite } from '../site/room.js';

const flush = () => new Promise(resolve => setImmediate(resolve));
const peers = new Map();

class Link extends EventEmitter {
  send(message) {
    this.other.emit('data', structuredClone(message));
  }
  close() {
    if (!this.open) return;
    this.open = this.other.open = false;
    this.emit('close');
    this.other.emit('close');
  }
}

class Peer extends EventEmitter {
  links = new Set();
  constructor(id) {
    super();
    this.id = id;
    peers.set(id, this);
    queueMicrotask(() => {
      this.open = true;
      this.emit('open');
    });
  }
  connect(id, { metadata }) {
    const local = new Link();
    const remote = new Link();
    local.other = remote;
    remote.other = local;
    remote.metadata = metadata;
    this.links.add(local);
    const host = peers.get(id);
    host.links.add(remote);
    queueMicrotask(() => {
      host.emit('connection', remote);
      local.open = remote.open = true;
      remote.emit('open');
    });
    return local;
  }
  destroy() {
    for (const link of this.links) link.close();
    peers.delete(this.id);
  }
}

test('two captain seats and multiple viewers share previews, committed moves and late snapshots', async () => {
  const session = newSession();
  const links = inviteLinks(session, 'https://example.test/draft/');
  const captain = readInvite(new URL(links.captain).hash);
  const spectator = readInvite(new URL(links.spectator).hash);
  assert.equal(spectator.captain, null);
  assert.equal(captain.captain, session.captain);
  const view = () => ({ status() {}, state(message) { this.latest = message; } });
  const hostView = view();
  const captainView = view();
  const firstView = view();
  const lateView = view();
  const host = hostRoom(Peer, session, hostView);
  const guest = joinRoom(Peer, captain, captainView);
  const first = joinRoom(Peer, spectator, firstView);
  let late;
  let rejoined;
  let replacement;
  try {
    await flush();
    assert.equal(firstView.latest.viewers, 1);
    first.submit({ kind: 'preview', hero: 'Baba', rev: 0 });
    guest.submit({ kind: 'preview', hero: 'Baba', rev: 0 });
    assert.equal(hostView.latest.draft.preview, null);
    assert.equal(host.submit({ kind: 'preview', hero: 'Abrams', rev: 0 }), true);
    assert.equal(firstView.latest.draft.preview, 'Abrams');
    assert.equal(captainView.latest.draft.preview, 'Abrams');
    assert.equal(host.submit({ kind: 'commit', hero: 'Abrams', rev: 1 }), true);
    assert.equal(host.submit({ kind: 'preview', hero: 'Baba', rev: 2 }), false);
    late = joinRoom(Peer, spectator, lateView);
    await flush();
    assert.deepEqual(lateView.latest.draft.moves, ['Abrams']);
    assert.equal(lateView.latest.viewers, 2);
    guest.submit({ kind: 'preview', hero: 'Baba', rev: 2 });
    assert.equal(lateView.latest.draft.preview, 'Baba');
    guest.close();
    assert.equal(firstView.latest.guest, false);
    rejoined = joinRoom(Peer, captain, captainView);
    await flush();
    assert.equal(captainView.latest.draft.preview, 'Baba');
    rejoined.submit({ kind: 'commit', hero: 'Baba', rev: 3 });
    assert.deepEqual(lateView.latest.draft.moves, ['Abrams', 'Baba']);
    const newCaptainView = view();
    replacement = joinRoom(Peer, captain, newCaptainView);
    await flush();
    assert.equal(rejoined.submit({ kind: 'preview', hero: 'Calico', rev: 4 }), false);
    assert.deepEqual(newCaptainView.latest.draft.moves, ['Abrams', 'Baba']);
  } finally {
    replacement?.close();
    rejoined?.close();
    late?.close();
    first.close();
    guest.close();
    host.close();
  }
});
