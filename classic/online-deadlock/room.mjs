import { players } from './draft-data.mjs';
import { applyAction, moveAt, newDraft, permits, validDraft, validTeams } from './rules.mjs';

const $ = id => document.getElementById(id);
const version = 2;
const signalTimeout = 12000;
const retryDelay = attempt => Math.min(15000, 1500 * 2 ** Math.min(attempt, 4))
  + Math.random() * 500;
const idPattern = /^[a-f0-9]{32}$/;
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
  byte.toString(16).padStart(2, '0')).join('');
export const roomToken = token;
const legacyGame = {
  view: window.DeadlockRoomView,
  initial: newDraft,
  valid: validDraft,
  validTeams,
  permits,
  apply: applyAction,
};

function launch() {
  if (!location.hash) return null;
  if (location.hash.length > 1024) throw new Error('Ссылка комнаты повреждена.');
  const query = new URLSearchParams(location.hash.slice(1));
  const teams = query.get('teams');
  const room = query.get('room');
  if (teams !== null && room === null) {
    let roster;
    try { roster = JSON.parse(teams); } catch {}
    if (!validTeams(roster)) throw new Error('Составы не получены. Откройте онлайн-режим из итогов первого драфта.');
    if (query.get('local') === '1') return { local: true, teams: roster };
    const hostRoom = query.get('hostRoom');
    const resuming = idPattern.test(hostRoom ?? '');
    return { side: 0, room: resuming ? hostRoom : token(), teams: roster, resuming };
  }
  if (teams === null && idPattern.test(room ?? '')) return { room, ...invitationRole(query) };
  throw new Error('Ссылка комнаты повреждена.');
}

function localDraftLink(teams) {
  const link = document.createElement('a');
  link.className = 'room-local';
  link.href = '#' + new URLSearchParams({ teams: JSON.stringify(teams), local: '1' });
  link.textContent = 'Продолжить локально';
  // A fresh load uses the offline controls and closes any existing PeerJS connection.
  link.onclick = event => {
    event.preventDefault();
    history.replaceState(null, '', link.href);
    location.reload();
  };
  return link;
}

export function invitationRole(query) {
  if (query.get('watch') === '1') return { side: 2 };
  const authorization = query.get('captain');
  if (!idPattern.test(authorization ?? '')) throw new Error('Откройте отдельную ссылку капитана или зрителя.');
  return { side: 1, authorization };
}

function seatKey(room) {
  const name = 'bobrs-deadlock-seat:' + room;
  const key = token();
  try {
    const saved = localStorage.getItem(name);
    if (idPattern.test(saved ?? '')) return saved;
    localStorage.setItem(name, key);
  } catch {
    // The current tab can still reconnect when storage is unavailable.
  }
  return key;
}

export function openRoom({ side, room, authorization, teams: initialTeams, game = legacyGame, invitationKey = 'room', resuming = false }) {
  const { view } = game;
  const peerId = 'bobrs-board-part3-' + (game.protocol ?? invitationKey) + '-' + room;
  if (typeof window.Peer !== 'function' || typeof RTCPeerConnection !== 'function') {
    throw new Error('Этот браузер не предоставил PeerJS или WebRTC. Откройте ссылку в браузере с WebRTC.');
  }

  const host = side === 0;
  const watching = side === 2;
  const checkpointKey = 'bobrs-room:' + peerId;
  let saved;
  if (host) {
    try {
      const checkpoint = JSON.parse(sessionStorage.getItem(checkpointKey));
      if (checkpoint && idPattern.test(checkpoint.invitationSecret) && game.valid(checkpoint.draft) &&
          (!checkpoint.guestKey || idPattern.test(checkpoint.guestKey)) &&
          (game.rosterIds || JSON.stringify(checkpoint.teams) === JSON.stringify(initialTeams))) saved = checkpoint;
    } catch { /* Storage is optional. */ }
  }
  if (resuming && !saved) throw new Error('Сохранение комнаты доступно во вкладке ведущего. Откройте главную страницу, чтобы создать новую комнату.');
  const invitationSecret = host ? saved?.invitationSecret ?? token() : authorization;
  const spectators = new Set();
  const revisions = [];
  // Supplying both IDs lets PeerJS open its WebSocket without fetching /peerjs/id.
  const ownPeerId = host ? peerId : 'bobrs-guest-' + token();
  let peer;
  const myKey = side === 1 ? seatKey(room) : null;
  let guestKey = saved?.guestKey ?? null;
  let guestAcceptsRosters = false;
  let teams = initialTeams;
  let authority = host ? saved?.draft ?? game.initial() : null;
  let link = null;
  let dialing = null;
  let retryTimer = 0;
  let joinAttempts = 0;
  let signalTimer = 0;
  let signalDeadline = 0;
  let signalRetries = 0;
  let signalStopped = false;
  let lastPacket = 0;
  let blocked = false;
  let stopped = false;
  let opened = false;
  let ready = false;
  let pending = false;
  let latest = null;
  let shown = null;
  let rendering = false;
  let peerRev = -1;

  function saveRoom() {
    if (!host) return;
    try {
      sessionStorage.setItem(checkpointKey, JSON.stringify({ invitationSecret, guestKey, teams, draft: authority }));
    } catch { /* The in-memory room remains available. */ }
  }

  const role = host ? 'Паша' : watching ? 'Зритель' : 'Миша';
  const report = message => {
    const status = role + ' · ' + message;
    if ($('roomStatus').textContent !== status) $('roomStatus').textContent = status;
    if ($('lobbyStatus')) $('lobbyStatus').textContent = message;
  };
  const connected = () => ready && link?.open;
  const synced = () => !game.waitForPeer || !host || peerRev === authority.rev;
  const allowed = (kind, hero) => Boolean(!watching && connected() && !pending && !rendering && shown?.rev === latest?.rev &&
    synced() && game.permits(shown, side, kind, hero));

  function send(connection, type, data = {}) {
    if (!connection?.open) return false;
    try {
      connection.send({ v: version, type, ...data });
      return true;
    } catch {
      connection.close();
      return false;
    }
  }

  function refresh() {
    if (opened) view.refresh();
    if (offlineLink) offlineLink.hidden = authority.coin !== null || Boolean(connected());
  }

  function rostersFor(draft) {
    const ids = game.rosterIds?.(draft) ?? teams;
    return ids.map(team => team.map(id => players.find(player => player.id === id)));
  }

  async function render() {
    if (rendering || !opened) return;
    rendering = true;
    try {
      while (watching ? revisions.length : latest && latest !== shown) {
        const firstView = shown === null;
        const next = watching ? revisions.shift() : latest;
        const animate = shown !== null && next.rev === shown.rev + 1;
        await view.paint(shown, next, { animate, moveAt, rosters: rostersFor(next) });
        shown = next;
        if (firstView && !host && game.waitForPeer && !signalStopped) report('Паша подключён');
        if (host && next === authority) {
          const settled = game.settle?.(next);
          if (settled) publish(settled);
        }
        if (side === 1 && game.waitForPeer) send(link, 'shown', { rev: shown.rev });
      }
    } catch (error) {
      pending = true;
      report('Не удалось отобразить драфт. Обновите страницу или переподключитесь.');
      console.error('Deadlock room render failed', error);
    } finally {
      rendering = false;
      refresh();
    }
  }

  function receive(draft) {
    if (!game.valid(draft) || (latest && draft.rev < latest.rev)) return;
    pending = false;
    if (!latest || draft.rev > latest.rev) {
      latest = draft;
      if (watching) revisions.push(draft);
    }
    void render();
    refresh();
  }

  function showGame(draft) {
    if (opened) return;
    opened = true;
    if ($('roomLobby')) $('roomLobby').hidden = true;
    $('roomBar').hidden = false;
    view.open(rostersFor(draft), submit, allowed);
  }

  function snapshot(target) {
    // Older campaign clients expect an empty field and read the roster from draft.first.
    const rosters = game.rosterIds ? (guestAcceptsRosters ? game.rosterIds(authority) : []) : teams;
    send(target, 'state', { teams: rosters, draft: authority });
  }

  function accept(sideOfSender, action) {
    if (!connected()) return;
    const next = synced() && game.apply(authority, sideOfSender, action,
      () => (crypto.getRandomValues(new Uint8Array(1))[0] & 1) ? 'tails' : 'heads');
    if (next) publish(next);
    else {
      receive(authority);
      snapshot(link);
    }
  }

  function publish(next) {
    authority = next;
    saveRoom();
    receive(next);
    snapshot(link);
    for (const viewer of spectators) snapshot(viewer);
  }

  function submit(kind, hero) {
    if (!allowed(kind, hero)) return false;
    pending = true;
    refresh();
    const action = { kind, hero, rev: latest.rev };
    if (host) accept(0, action);
    else if (!send(link, 'action', { action })) { lost(link); return false; }
    return true;
  }

  function retry(reason) {
    if (host || blocked || stopped || signalStopped) return;
    if (retryTimer) return;
    report(reason + ' Переподключаемся…');
    retryTimer = setTimeout(() => {
      retryTimer = 0;
      if (peer.disconnected) restoreSignal();
      else if (!connected() && !dialing && peer.open) dial();
    }, retryDelay(Math.max(0, joinAttempts - 1)));
  }

  function lost(connection, reason = 'Связь с ведущим прервана.') {
    if (link !== connection && dialing !== connection) return;
    if (link === connection) link = null;
    if (dialing === connection) dialing = null;
    ready = false;
    peerRev = -1;
    pending = false;
    refresh();
    if (signalStopped) {
      report('Связь с комнатой прервана. PeerJS недоступен. Обновите страницу для новой попытки.');
      return;
    }
    if (host) report('Миша отключился. Ожидаем переподключения.');
    else retry(reason);
  }

  function reject(connection) {
    send(connection, 'occupied');
    setTimeout(() => connection.close(), 700);
  }

  function registerGuest(connection) {
    const expiry = setTimeout(() => {
      if (link !== connection) connection.close();
    }, 12000);
    connection.on('data', message => {
      if (message?.v !== version) return;
      if (spectators.has(connection)) {
        if (message.type === 'pulse') send(connection, 'pulse');
        return;
      }
      if (message.type === 'hello') {
        if (message.watch === true && link !== connection) {
          clearTimeout(expiry);
          spectators.add(connection);
          snapshot(connection);
          return;
        }
        if (message.authorization !== invitationSecret || !idPattern.test(message.key ?? '') ||
            (guestKey !== null && guestKey !== message.key)) {
          reject(connection);
          return;
        }
        guestKey = message.key;
        saveRoom();
        guestAcceptsRosters = message.rosters === true;
        const previous = link;
        link = connection;
        peerRev = -1;
        if (previous && previous !== connection) previous.close();
        clearTimeout(expiry);
        lastPacket = Date.now();
        ready = true;
        report(game.waitForPeer ? 'Миша подключён · ждём входа в зал' : 'Миша подключён');
        snapshot(connection);
        refresh();
        return;
      }
      if (link !== connection || !ready) return;
      lastPacket = Date.now();
      if (message.type === 'shown' && message.rev === authority.rev) {
        if (peerRev < 0 && !signalStopped) report('Миша подключён');
        peerRev = message.rev;
        refresh();
      }
      if (message.type === 'action') accept(1, message.action);
    });
    connection.on('close', () => { clearTimeout(expiry); spectators.delete(connection); lost(connection); });
    connection.on('error', () => { lost(connection); connection.close(); });
  }

  function dial() {
    if (stopped || blocked || signalStopped || dialing || connected()) return;
    joinAttempts++;
    report(latest ? 'Восстанавливаем комнату…' : 'Устанавливаем связь с ведущим…');
    const connection = peer.connect(peerId, { reliable: true, serialization: 'json' });
    if (!connection) {
      retry('Сигнализация недоступна.');
      return;
    }
    dialing = connection;
    const expiry = setTimeout(() => {
      if (dialing !== connection) return;
      lost(connection, 'Канал WebRTC не открылся.');
      connection.close();
    }, 16000);
    connection.on('open', () => send(connection, 'hello', {
      key: myKey, authorization: invitationSecret, watch: watching, rosters: Boolean(game.rosterIds),
    }));
    connection.on('data', message => {
      if (message?.v !== version || (link !== connection && dialing !== connection)) return;
      if (message.type === 'occupied') {
        blocked = true;
        clearTimeout(expiry);
        lost(connection);
        connection.close();
        report('Место Миши занято. Для восстановления откройте ссылку в прежнем браузере.');
        return;
      }
      lastPacket = Date.now();
      if (message.type !== 'state' || !game.valid(message.draft) || !game.validTeams(message.teams, message.draft)) return;
      if (!game.rosterIds && teams && JSON.stringify(teams) !== JSON.stringify(message.teams)) return;
      teams = message.teams;
      clearTimeout(expiry);
      clearTimeout(retryTimer);
      retryTimer = 0;
      link = connection;
      dialing = null;
      ready = true;
      joinAttempts = 0;
      showGame(message.draft);
      report(game.waitForPeer && !shown && $('intro-stage')
        ? 'Паша подключён · откройте ворота'
        : 'Паша подключён');
      receive(message.draft);
      if (side === 1 && game.waitForPeer && shown?.rev === message.draft.rev) {
        send(link, 'shown', { rev: shown.rev });
      }
    });
    connection.on('close', () => { clearTimeout(expiry); lost(connection); });
    connection.on('error', () => { lost(connection); connection.close(); });
  }

  function stopSignal(reason) {
    if (stopped || signalStopped) return;
    signalStopped = true;
    clearTimeout(signalTimer);
    clearTimeout(signalDeadline);
    clearTimeout(retryTimer);
    report(connected() ? reason + ' Текущий канал игры остаётся открыт.' : reason);
  }

  function watchSignal() {
    clearTimeout(signalDeadline);
    signalDeadline = setTimeout(() => {
      if (!peer.open) {
        if (!peer.destroyed && !peer.disconnected) peer.disconnect();
        restoreSignal();
      }
    }, signalTimeout);
  }

  function restoreSignal() {
    if (stopped || signalStopped || signalTimer) return;
    clearTimeout(signalDeadline);
    signalTimer = setTimeout(() => {
      signalTimer = 0;
      if (peer.destroyed || peer.disconnected) {
        signalRetries++;
        try {
          watchSignal();
          if (peer.destroyed) connectSignal();
          else peer.reconnect();
        } catch {
          restoreSignal();
        }
      }
    }, retryDelay(signalRetries));
  }

  function connectSignal() {
    const instance = new window.Peer(ownPeerId);
    peer = instance;
    watchSignal();
    const onCurrent = (event, handler) => instance.on(event, (...args) => {
      if (!stopped && peer === instance) handler(...args);
    });
    onCurrent('open', () => {
    clearTimeout(signalDeadline);
    if (signalStopped) return;
    signalRetries = 0;
    if (host) {
      if (!connected()) report(guestKey ? 'Ожидаем переподключения Миши' : 'Отправьте приглашение Мише');
    } else dial();
    });
    onCurrent('connection', connection => {
    if (host) registerGuest(connection);
    else connection.close();
    });
    onCurrent('disconnected', () => {
    if (stopped || signalStopped) return;
    if (!connected()) report('Связь с PeerJS прервана. Восстанавливаем подключение…');
    restoreSignal();
    });
    onCurrent('close', restoreSignal);
    onCurrent('error', error => {
    if (error.type === 'peer-unavailable' && !host) {
      if (dialing) {
        const candidate = dialing;
        lost(candidate, 'Ведущий комнаты пока недоступен.');
        candidate.close();
      } else if (!connected()) retry('Ведущий комнаты пока недоступен.');
      return;
    }
    if (error.type === 'webrtc') return;
    if (['invalid-id', 'invalid-key', 'browser-incompatible'].includes(error.type)) {
      stopSignal('Сервер PeerJS отклонил соединение (' + error.type + ').');
      return;
    }
    if (['network', 'socket-error', 'socket-closed', 'server-error', 'unavailable-id'].includes(error.type)) {
      if (!connected()) report('Сервер PeerJS недоступен. Повторяем подключение…');
      if (!instance.destroyed && !instance.disconnected) instance.disconnect();
      restoreSignal();
    }
    });
  }

  const heartbeat = setInterval(() => {
    if (!connected()) return;
    if (Date.now() - lastPacket > 45000) {
      const dead = link;
      lost(dead);
      dead.close();
    } else send(link, 'pulse');
  }, 5000);
  const offlineLink = host && game === legacyGame ? localDraftLink(initialTeams) : null;
  if (offlineLink) $('roomBar').append(offlineLink);
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    stopped = true;
    clearInterval(heartbeat);
    clearTimeout(retryTimer);
    clearTimeout(signalTimer);
    clearTimeout(signalDeadline);
    peer.destroy();
  });

  window.addEventListener('online', () => {
    if (peer.disconnected || peer.destroyed) restoreSignal();
    else if (!host && !connected() && !dialing) dial();
  });

  if (host) {
    const address = new URL(location.href);
    const parameters = new URLSearchParams(address.hash.slice(1));
    parameters.set('hostRoom', room);
    address.hash = parameters.toString();
    history.replaceState(null, '', address);
    saveRoom();
    showGame(authority);
    receive(authority);
    report('Подключаемся к PeerJS…');
    const invitation = new URL(location.href);
    invitation.hash = new URLSearchParams({ [invitationKey]: room, captain: invitationSecret }).toString();
    $('inviteUrl').value = invitation.href;
    invitation.hash = new URLSearchParams({ [invitationKey]: room, watch: '1' }).toString();
    $('spectatorUrl').value = invitation.href;
    $('roomInvite').hidden = false;
    $('roomInvite').open = true;
    const copyLink = async input => {
      try {
        await navigator.clipboard.writeText(input.value);
        $('copyStatus').textContent = 'Ссылка скопирована.';
      } catch {
        input.focus();
        input.select();
        $('copyStatus').textContent = 'Скопируйте выделенную ссылку.';
      }
    };
    $('copyInvite').onclick = () => copyLink($('inviteUrl'));
    $('copySpectator').onclick = () => copyLink($('spectatorUrl'));
  } else report('Подключаемся к PeerJS…');
  connectSignal();
}

try {
  const options = $('roomLobby') ? launch() : null;
  if (options?.local) {
    legacyGame.view.openLocal(options.teams.map(team => team.map(id => players.find(player => player.id === id))));
    $('roomLobby').hidden = true;
  } else if (options) {
    if (options.side === 0) $('roomLobby').append(localDraftLink(options.teams));
    openRoom(options);
  }
} catch (error) {
  $('lobbyStatus').textContent = error.message;
}
