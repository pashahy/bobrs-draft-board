import { actionName } from './draft.js';

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let audio;
let audioEnabled = false;
let playVoice;

export async function toggleSceneSound() {
  if (audioEnabled) {
    audioEnabled = false;
    playVoice?.stop();
    return false;
  }
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return false;
  try {
    audio ??= new Audio();
    await audio.resume();
    audioEnabled = audio.state === 'running';
  } catch {
    audioEnabled = false;
  }
  return audioEnabled;
}

function cue(moment) {
  if (!audioEnabled || audio?.state !== 'running') return;
  playVoice?.stop();
  const now = audio.currentTime;
  const nodes = [];
  const note = (type, start, length, from, to, volume) => {
    const wave = audio.createOscillator();
    const gain = audio.createGain();
    wave.type = type;
    wave.frequency.setValueAtTime(from, now + start);
    wave.frequency.exponentialRampToValueAtTime(to, now + start + length);
    gain.gain.setValueAtTime(.001, now + start);
    gain.gain.exponentialRampToValueAtTime(volume, now + start + .035);
    gain.gain.exponentialRampToValueAtTime(.001, now + start + length);
    wave.connect(gain).connect(audio.destination);
    wave.start(now + start);
    wave.stop(now + start + length + .02);
    wave.onended = () => { wave.disconnect(); gain.disconnect(); };
    nodes.push(wave);
  };
  if (moment === 'first-ban') {
    note('sine', .25, .55, 96, 34, .24);
  } else if (moment === 'finale') {
    note('triangle', .21, .46, 290, 114, .064);
    note('triangle', .73, .44, 210, 109, .064);
    note('sine', 1.9, .69, 92, 36, .2);
  }
  const voice = {
    stop() {
      for (const wave of nodes) {
        try { wave.stop(); } catch {}
      }
      if (playVoice === voice) playVoice = undefined;
    },
  };
  playVoice = voice;
  return voice;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function artImage(source, className = '') {
  const image = element('img', className);
  image.src = source;
  image.alt = '';
  image.decoding = 'async';
  return image;
}

export function impactCard(hero, kind, art) {
  const card = element('figure', 'draft-impact-card');
  if (art) card.append(artImage(art));
  else card.append(element('div', 'impact-initial', hero.slice(0, 1)));
  const caption = element('figcaption', '');
  caption.append(element('span', 'draft-impact-kind', actionName[kind]), hero);
  card.append(caption);
  return card;
}

export function chronosArt() {
  const chamber = element('div', 'chronos-guardian');
  chamber.append(
    artImage('./media/chronos/clock-wheel.webp', 'chronos-wheel'),
    artImage('./media/images/chronos.png', 'chronos-portrait'),
    artImage('./media/chronos/ash-fog.webp', 'chronos-ash'),
  );
  return chamber;
}

export function startImpact({ stage, card, kind, moment, seat, target, onDone }) {
  if (reducedMotion.matches || document.hidden) return null;
  const dramatic = moment === 'finale' || moment === 'first-ban';
  const darkness = element('div', 'candle-blackout');
  const wave = element('div', 'draft-impact-wave');
  const direction = seat === 0 ? -1 : 1;
  const recap = element('div', 'chronos-title', 'Составы готовы');
  const effects = [wave, card];
  if (moment === 'first-ban') effects.unshift(darkness);
  if (moment === 'finale') {
    effects.unshift(chronosArt());
    effects.push(recap);
    stage.style.setProperty('--direction', direction);
  }
  stage.replaceChildren(...effects);
  stage.className = 'dl-fx draft-impact is-' + kind + (dramatic ? ' scene-' + moment : '');
  const voice = dramatic ? cue(moment) : undefined;
  let stopped = false;
  let flight;

  function fly() {
    const to = target();
    const from = card.getBoundingClientRect();
    const bound = (value, size) => Math.min(size - 24, Math.max(24, value));
    const x = to ? bound(to.left + to.width / 2, innerWidth) - from.left - from.width / 2 : 0;
    const y = to ? bound(to.top + to.height / 2, innerHeight) - from.top - from.height / 2 : 0;
    const held = moment === 'finale';
    stage.classList.add('in-flight');
    flight = card.animate([
      { transform: held ? `translate3d(${direction * Math.min(140, Math.max(45, innerWidth * .12))}px,-32px,0) rotateY(${direction * 18}deg) scale(.88)` : 'none', opacity: 1 },
      { transform: `translate3d(${x * .46}px,${y * .45 - 36}px,0) rotateY(${x < 0 ? -20 : 20}deg) scale(.78)`, opacity: .98, offset: .49 },
      { transform: `translate3d(${x}px,${y}px,0) scale(.3)`, opacity: 0 },
    ], { duration: 610, easing: 'cubic-bezier(.22,.48,.18,1)', fill: 'forwards' });
  }

  const launch = setTimeout(fly, moment === 'finale' ? 1970 : moment === 'first-ban' ? 1420 : 730);
  const finish = setTimeout(stop, moment === 'finale' ? 3050 : moment === 'first-ban' ? 2050 : 1360);
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(launch);
    clearTimeout(finish);
    flight?.cancel();
    voice?.stop();
    stage.className = 'dl-fx';
    stage.replaceChildren();
    onDone();
  }
  return stop;
}

export function bindTeaser({ portrait, captainArt }) {
  const get = id => document.getElementById(id);
  const dialog = get('teaser');
  const layer = get('teaser-layer');
  const line = get('teaser-line');
  const join = get('teaser-join');
  const progress = get('teaser-progress');
  let timer;
  let progressMotion;
  let voice;

  const scenes = [
    {
      name: 'freeze', duration: 2350, text: 'Последняя карта не хочет падать.',
      art: () => [chronosArt(), impactCard('Ivy', 'pick', portrait('Ivy'))],
    },
    {
      name: 'duel', duration: 2700, text: 'Два капитана. Каждый ход меняет состав.',
      art: () => captainArt.map((source, seat) => {
        const captain = element('figure', 'teaser-captain');
        captain.append(artImage(source), element('figcaption', '', seat ? 'Гром' : 'Изумруд'));
        return captain;
      }),
    },
    {
      name: 'moves', duration: 2850, text: 'Сначала бан. Затем ответный пик.',
      art: () => [impactCard('Abrams', 'ban', portrait('Abrams')), impactCard('Haze', 'pick', portrait('Haze'))],
    },
    {
      name: 'watch', duration: 2600, text: 'Зрители видят выбор в тот же момент.',
      art: () => {
        const board = element('div', 'teaser-board');
        board.append(element('p', 'eyebrow', 'Журнал · пример матча'));
        for (const [kind, hero, seat] of [
          ['Бан', 'Abrams', 'Изумруд'], ['Бан', 'Baba', 'Гром'], ['Пик', 'Haze', 'Изумруд'],
        ]) {
          const entry = element('div', 'teaser-log-entry');
          entry.append(element('span', '', seat + ' · ' + kind), element('strong', '', hero));
          board.append(entry);
        }
        return [board];
      },
    },
    {
      name: 'end', duration: 3500, text: 'Создай комнату. Позови капитана и зрителей.',
      art: () => [artImage('./media/images/altar-header.jpg', 'teaser-wordmark')],
    },
  ];
  const length = scenes.reduce((total, scene) => total + scene.duration, 0);
  let elapsed = 0;

  function reset() {
    clearTimeout(timer);
    progressMotion?.cancel();
    voice?.stop();
    elapsed = 0;
  }

  function show(index) {
    const scene = scenes[index];
    layer.dataset.chapter = scene.name;
    layer.replaceChildren(...scene.art());
    line.textContent = scene.text;
    join.hidden = index !== scenes.length - 1;
    if (scene.name === 'freeze' || scene.name === 'moves') voice = cue(scene.name === 'freeze' ? 'finale' : 'first-ban');
    if (reducedMotion.matches) {
      elapsed += scene.duration;
      progress.style.transform = `scaleX(${elapsed / length})`;
    }
    if (index + 1 < scenes.length) timer = setTimeout(() => show(index + 1), scene.duration);
  }

  function replay() {
    reset();
    progress.style.transform = 'scaleX(0)';
    if (!reducedMotion.matches) {
      progressMotion = progress.animate([
        { transform: 'scaleX(0)' }, { transform: 'scaleX(1)' },
      ], { duration: length, fill: 'forwards' });
    }
    show(0);
  }

  get('show-teaser').onclick = () => {
    dialog.showModal();
    replay();
  };
  get('teaser-replay').onclick = replay;
  join.onclick = () => {
    dialog.close();
    get('create').focus();
  };
  dialog.addEventListener('close', reset);
}
