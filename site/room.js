import { apply, newDraft, validDraft } from './draft.js';

const tokenPattern = /^[0-9a-f]{32}$/;
const protocol = 1;
const storageKey = 'bobrs-draft-host-v1';
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
  byte.toString(16).padStart(2, '0')).join('');
const hostId = id => 'bobrs-board-v1-' + id;

export function readInvite(hash) {
  const params = new URLSearchParams(hash.slice(1));
  if (!hash) return null;
  const room = params.get('room');
  const captain = params.get('captain');
  if (!tokenPattern.test(room ?? '') || (captain !== null && !tokenPattern.test(captain))) {
    throw new Error('Ссылка на комнату повреждена.');
  }
  return { room, captain };
}

export function inviteLinks(session, address) {
  const url = new URL(address);
  url.hash = new URLSearchParams({ room: session.room }).toString();
  const spectator = url.href;
  url.hash = new URLSearchParams({ room: session.room, captain: session.captain }).toString();
  return { spectator, captain: url.href };
}

export function loadSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(storageKey));
    if (tokenPattern.test(session?.room ?? '') && tokenPattern.test(session?.captain ?? '') &&
      validDraft(session.draft)) return session;
  } catch {}
  return null;
}

export const newSession = () => ({ room: token(), captain: token(), draft: newDraft() });

function saveSession(session) {
  try { sessionStorage.setItem(storageKey, JSON.stringify(session)); } catch {}
}

export function hostRoom(Peer, session, callbacks) {
  const peer = new Peer(hostId(session.room), { secure: true });
  const spectators = new Set();
  let guest = null;
  let ready = false;
  let closed = false;

  const snapshot = () => ({
    v: protocol, kind: 'state', draft: session.draft,
    guest: Boolean(guest?.open), viewers: spectators.size,
  });

  function send(connection, message) {
    if (connection?.open) {
      try { connection.send(message); } catch { connection.close(); }
    }
  }

  function publish() {
    const message = snapshot();
    callbacks.state(message);
    send(guest, message);
    for (const connection of spectators) send(connection, message);
  }

  function submit(seat, action) {
    if (!ready || !guest?.open) return false;
    const next = apply(session.draft, seat, action);
    if (!next) return false;
    session.draft = next;
    saveSession(session);
    publish();
    return true;
  }

  peer.on('open', () => {
    ready = true;
    saveSession(session);
    callbacks.status('Комната открыта');
    publish();
  });
  peer.on('connection', connection => {
    const metadata = connection.metadata;
    const captain = metadata?.captain === session.captain;
    const accepted = metadata?.v === protocol && (captain || metadata.captain === null);
    connection.on('open', () => {
      if (!accepted) {
        send(connection, { v: protocol, kind: 'denied' });
        setTimeout(() => connection.close(), 250);
        return;
      }
      if (captain) {
        const previous = guest;
        guest = connection;
        if (previous) {
          send(previous, { v: protocol, kind: 'replaced' });
          setTimeout(() => previous.close(), 250);
        }
      } else {
        spectators.add(connection);
      }
      publish();
    });
    connection.on('data', message => {
      if (guest !== connection || message?.v !== protocol || message.kind !== 'action') return;
      if (!submit(1, message.action)) send(connection, snapshot());
    });
    connection.on('close', () => {
      const wasGuest = guest === connection;
      if (wasGuest) guest = null;
      const wasSpectator = spectators.delete(connection);
      if (!closed && (wasGuest || wasSpectator)) publish();
    });
    connection.on('error', () => connection.close());
  });
  peer.on('disconnected', () => {
    callbacks.status('Восстанавливаем сигнализацию…');
    if (!closed && !peer.destroyed) peer.reconnect();
  });
  peer.on('error', error => {
    callbacks.status(error.type === 'unavailable-id'
      ? 'Эта комната уже открыта в другой вкладке.'
      : 'Ошибка подключения к PeerJS. Попробуйте открыть комнату снова.');
  });
  return {
    submit: action => submit(0, action),
    close() {
      closed = true;
      peer.destroy();
    },
  };
}

export function joinRoom(Peer, invite, callbacks) {
  const peer = new Peer('bobrs-client-' + token(), { secure: true });
  let connection;
  let ready = false;
  let stopped = false;
  let retryTimer;
  let deadline;
  let attempt = 0;

  function retry(current) {
    if (stopped || current !== connection) return;
    clearTimeout(deadline);
    connection = null;
    ready = false;
    current?.close();
    callbacks.status('Связь прервана. Подключаемся снова…', false);
    clearTimeout(retryTimer);
    retryTimer = setTimeout(dial, Math.min(1000 * 2 ** attempt++, 8000));
  }

  function dial() {
    if (stopped || connection || peer.disconnected || !peer.open) return;
    const current = peer.connect(hostId(invite.room), {
      reliable: true, metadata: { v: protocol, captain: invite.captain },
    });
    connection = current;
    deadline = setTimeout(() => retry(current), 10000);
    current.on('close', () => retry(current));
    current.on('error', () => retry(current));
    current.on('data', message => {
      if (connection !== current || message?.v !== protocol) return;
      if (message.kind === 'denied' || message.kind === 'replaced') {
        stopped = true;
        clearTimeout(deadline);
        peer.destroy();
        callbacks.status(message.kind === 'replaced'
          ? 'Место капитана открыто в другой вкладке.'
          : 'Приглашение капитана отклонено.', false);
      }
      if (message.kind !== 'state' || !validDraft(message.draft) ||
        typeof message.guest !== 'boolean' || !Number.isSafeInteger(message.viewers) || message.viewers < 0) return;
      clearTimeout(deadline);
      attempt = 0;
      ready = true;
      callbacks.status('В комнате', true);
      callbacks.state(message);
    });
  }

  peer.on('open', dial);
  peer.on('disconnected', () => {
    if (!stopped && !peer.destroyed) peer.reconnect();
  });
  peer.on('error', error => {
    if (error.type === 'peer-unavailable') retry(connection);
    else callbacks.status('Ошибка подключения к PeerJS. Проверьте сеть.', ready);
  });
  return {
    submit(action) {
      if (!ready || !connection?.open) return false;
      try {
        connection.send({ v: protocol, kind: 'action', action });
        return true;
      } catch {
        retry(connection);
        return false;
      }
    },
    close() {
      stopped = true;
      clearTimeout(deadline);
      clearTimeout(retryTimer);
      peer.destroy();
    },
  };
}
