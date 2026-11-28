import { actionName, apply, available, heroes, newDraft, teams, turnAt, turns } from './draft.js';
import { hostRoom, inviteLinks, joinRoom, loadSession, newSession, readInvite } from './room.js';
import { bindTeaser, impactCard, reducedMotion, startImpact, toggleSceneSound } from './cinema.js';

const $ = id => document.getElementById(id);
const create = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};
const portrait = hero => typeof deadlockPortraits === 'undefined' ? undefined : deadlockPortraits[hero];
const captainArt = ['./media/images/makarych.jpg', './media/images/artemon.jpg'];

let role = 'lobby';
let draft = newDraft();
let session;
let room;
let connected = false;
let guest = false;
let waiting = false;
let lastPreview;
let lastMoves;
let liveSnapshot = false;
let stopImpact;

const cards = new Map(heroes.map(hero => {
  const button = create('button', undefined, 'hero');
  button.type = 'button';
  const initials = create('b', hero.split(' ').filter(word => word !== '&')
    .slice(0, 2).map(word => word[0]).join('').toUpperCase());
  initials.setAttribute('aria-hidden', 'true');
  const art = portrait(hero);
  if (art) {
    const image = create('img');
    image.src = art;
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    button.append(image);
  } else {
    button.append(initials);
  }
  button.append(create('span', hero));
  button.onclick = () => submit('preview', hero);
  $('heroes').append(button);
  return [hero, button];
}));

const timeline = turns.map((kind, index) => {
  const item = create('li', String(index + 1));
  item.dataset.seat = turnAt(index).seat;
  item.append(create('span', actionName[kind]));
  item.setAttribute('aria-label', '#' + (index + 1) + ' · ' + teams[turnAt(index).seat] + ' · ' + actionName[kind]);
  $('timeline').append(item);
  return item;
});

function canPlay() {
  const { seat, kind } = turnAt(draft.moves.length);
  return Boolean(kind && (role === 'practice' ||
    (connected && guest && ((role === 'host' && seat === 0) || (role === 'captain' && seat === 1)))));
}

function showRole(next) {
  role = next;
  document.querySelector('main').dataset.role = role;
  $('lobby').hidden = role !== 'lobby';
  $('room-actions').hidden = role === 'lobby';
  $('role').textContent = { host: 'Капитан · Изумруд', captain: 'Капитан · Гром',
    spectator: 'Режим зрителя', practice: 'Локальный драфт' }[role] ?? '';
  $('role').dataset.seat = role === 'captain' ? 1 : 0;
}

function renderMoves() {
  const moves = draft.moves.map((hero, index) => ({ ...turnAt(index), hero, index }));
  for (const [seat, name] of teams.entries()) {
    const panel = $('team-' + seat);
    const heading = create('h2', name);
    const picks = moves.filter(move => move.seat === seat && move.kind === 'pick');
    const bans = moves.filter(move => move.seat === seat && move.kind === 'ban');
    const crest = create('div', undefined, 'captain');
    const art = create('img');
    art.src = captainArt[seat];
    art.alt = '';
    crest.append(art, heading);
    panel.replaceChildren(crest);
    for (const [label, list, count, className] of [['Пики', picks, 6, 'slots'], ['Баны', bans, 3, 'bans']]) {
      const slots = create('ul', undefined, className);
      for (let i = 0; i < count; i++) {
        const hero = list[i]?.hero;
        const slot = create('li', hero ?? '—', hero ? 'filled' : '');
        if (hero) slot.dataset.hero = hero;
        slots.append(slot);
      }
      panel.append(create('p', label + ' · ' + list.length + '/' + count, 'slot-label'), slots);
    }
  }
  $('empty-log').hidden = moves.length > 0;
  $('history').replaceChildren(...moves.slice().reverse().map(({ index, seat, kind, hero }) => {
    const item = create('li');
    const event = create('div');
    event.append(create('strong', hero), create('span', teams[seat] + ' · ' + actionName[kind]));
    item.dataset.seat = seat;
    item.append(create('span', String(index + 1).padStart(2, '0')), event);
    return item;
  }));
}

function animateImpact() {
  const hero = draft.moves.at(-1);
  const count = draft.moves.length;
  const { kind, seat } = turnAt(count - 1);
  const moment = count === 1 ? 'first-ban' : count === turns.length ? 'finale' : 'standard';
  stopImpact?.();
  if (reducedMotion.matches || document.hidden) return;
  const target = [...$('team-' + seat).querySelectorAll('[data-hero]')].find(slot => slot.dataset.hero === hero);
  stopImpact = startImpact({
    stage: $('dlFx'),
    card: impactCard(hero, kind, portrait(hero)),
    kind,
    moment,
    seat,
    target: () => target?.getBoundingClientRect(),
    onDone() {
      $('skip-scene').hidden = true;
      stopImpact = undefined;
    },
  });
  $('skip-scene').hidden = moment === 'standard';
}

function render(animateMove = false) {
  const n = draft.moves.length;
  const { seat, kind } = turnAt(n);
  const active = canPlay();
  const movesKey = draft.moves.join('|');
  if (lastMoves !== movesKey) {
    renderMoves();
    if (animateMove) animateImpact();
    lastMoves = movesKey;
  }
  $('current').dataset.seat = kind ? seat : 0;
  $('counter').textContent = kind ? 'Ход ' + (n + 1) + ' / ' + turns.length : turns.length + ' / ' + turns.length;
  $('turn').textContent = kind ? actionName[kind] + ' · ' + teams[seat] : 'Драфт завершён';
  for (const index of teams.keys()) $('team-' + index).classList.toggle('active', Boolean(kind && seat === index));
  for (const [index, item] of timeline.entries()) {
    item.classList.toggle('done', index < n);
    if (index === n) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  }

  const chosen = $('chosen');
  if (draft.preview !== lastPreview || !draft.preview) {
    if (draft.preview) {
      const preview = create('div', undefined, 'preview live');
      const art = portrait(draft.preview);
      if (art) {
        const image = create('img');
        image.src = art;
        image.alt = '';
        preview.append(image);
      }
      const label = create('div');
      label.append(create('strong', draft.preview), create('span', 'Капитан рассматривает героя'));
      preview.append(label);
      chosen.replaceChildren(preview);
    } else {
      const hint = !kind ? 'Итоговые составы по обе стороны' :
        active ? 'Выберите героя из списка' :
          (connected && !guest && role === 'host') ? 'Ожидаем второго капитана' :
            role === 'lobby' ? 'Доска готова к матчу' : 'Ожидаем выбор капитана';
      chosen.replaceChildren(create('span', hint));
    }
    lastPreview = draft.preview;
  }
  $('confirm').hidden = !active;
  $('confirm').disabled = waiting || !draft.preview;
  $('confirm').classList.toggle('selected', Boolean(draft.preview));
  $('confirm').textContent = (kind === 'ban' ? 'Подтвердить бан' : 'Подтвердить пик') +
    (draft.preview ? ' · ' + draft.preview : '');

  const query = $('search').value.trim().toLowerCase();
  const used = new Map(draft.moves.map((hero, index) => [hero, turnAt(index)]));
  let visible = 0;
  for (const [hero, button] of cards) {
    const move = used.get(hero);
    button.hidden = !hero.toLowerCase().includes(query);
    if (!button.hidden) visible++;
    button.disabled = !active || Boolean(move);
    button.dataset.seat = move?.seat ?? seat;
    button.classList.toggle('used', Boolean(move));
    button.classList.toggle('banned', move?.kind === 'ban');
    button.setAttribute('aria-pressed', String(draft.preview === hero));
    button.setAttribute('aria-label', move ? hero + ' · ' + actionName[move.kind] + ' · ' + teams[move.seat] : hero);
  }
  $('empty-search').hidden = visible > 0;
}

function submit(kind, hero) {
  if (!canPlay() || waiting || !available(draft, hero) || (kind === 'preview' && draft.preview === hero)) return;
  const action = { kind, hero, rev: draft.rev };
  if (role === 'practice') {
    const next = apply(draft, turnAt(draft.moves.length).seat, action);
    if (next) draft = next;
    render(Boolean(next && kind === 'commit'));
    return;
  }
  waiting = true;
  if (!room.submit(action)) waiting = false;
  render();
}

const receive = message => {
  if (message.draft.rev < draft.rev) return;
  const animateMove = liveSnapshot && message.draft.moves.length === draft.moves.length + 1;
  liveSnapshot = true;
  draft = message.draft;
  waiting = false;
  guest = message.guest;
  $('presence').hidden = false;
  $('presence').textContent = 'Капитаны ' + (guest ? '2/2' : '1/2') + ' · Зрители ' + message.viewers;
  render(animateMove);
};

function status(message, isConnected = connected) {
  connected = isConnected;
  if (!connected) waiting = false;
  $('status').textContent = message;
  render();
}

function online(invite, saved) {
  if (!window.Peer || !window.isSecureContext) {
    status('Для сетевой комнаты откройте страницу через HTTPS или localhost.', false);
    return;
  }
  try {
    if (invite) {
      showRole(invite.captain ? 'captain' : 'spectator');
      status('Подключаемся к комнате…', false);
      room = joinRoom(window.Peer, invite, { status, state: receive });
    } else {
      session = saved ?? newSession();
      draft = session.draft;
      showRole('host');
      status('Открываем комнату…', false);
      room = hostRoom(window.Peer, session, {
        state: receive,
        status(message) {
          if (message === 'Комната открыта') $('share').hidden = false;
          status(message, message === 'Комната открыта' || connected);
        },
      });
    }
  } catch {
    status('Не удалось открыть сетевую комнату. Проверьте подключение.', false);
  }
}

$('search').oninput = () => render();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopImpact?.();
});
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) stopImpact?.();
});
$('skip-scene').onclick = () => stopImpact?.();
$('scene-sound').onclick = async () => {
  const enabled = await toggleSceneSound();
  $('scene-sound').setAttribute('aria-pressed', String(enabled));
  $('scene-sound').textContent = enabled ? 'Звук сцен включён' : 'Звук сцен';
};
bindTeaser({ portrait, captainArt });
$('confirm').onclick = () => submit('commit', draft.preview);
$('create').onclick = () => online();
$('practice').onclick = () => {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  showRole('practice');
  status('Локальный драфт · ход передаётся между капитанами.');
};
$('test-finale').onclick = () => {
  $('teaser').close();
  const sample = heroes.slice(0, turns.length - 1);
  draft = { rev: sample.length, moves: sample, preview: heroes[sample.length] };
  showRole('practice');
  status('Тестовая партия · подтвердите последний пик, чтобы посмотреть сцену.');
  $('confirm').focus();
};
$('leave').onclick = () => {
  room?.close();
  if (role === 'host') {
    try { sessionStorage.removeItem('bobrs-draft-host-v1'); } catch {}
  }
  history.replaceState(null, '', location.pathname + location.search);
  location.reload();
};
$('share').onclick = () => {
  const links = inviteLinks(session, location.href);
  $('captain-link').value = links.captain;
  $('spectator-link').value = links.spectator;
  $('copy-status').textContent = '';
  $('invites').showModal();
};
for (const button of document.querySelectorAll('[data-copy]')) {
  button.onclick = async () => {
    const input = $(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(input.value);
      $('copy-status').textContent = 'Ссылка скопирована.';
    } catch {
      input.select();
      $('copy-status').textContent = 'Ссылка выделена для копирования.';
    }
  };
}

showRole('lobby');
render();
try {
  const invite = readInvite(location.hash);
  const saved = invite ? null : loadSession();
  if (invite || saved) online(invite, saved);
} catch (error) {
  status(error.message, false);
}
