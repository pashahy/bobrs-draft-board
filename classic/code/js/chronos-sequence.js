(() => {
  'use strict';
  const overlay = document.getElementById('c91oOverlay');
  const figure = document.getElementById('c91oChronos');
  const caption = document.getElementById('c91oDialog');
  const text = document.getElementById('c91oText');
  const { wait } = window.chronosCinema;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const opening = [
    ['В час вашей кончины я доверил вам крупицу своей власти — право выбирать.',6420],
    ['И это всё, на что вас хватило?.. Что ж.',4490],
    ['Быть может, даже это меня позабавит.',3020],
  ];
  const challenge = [
    ['Даже с этим вы не справились. Какое убожество.',5550],
    ['Довольно. Теперь я решу са…',3610],
  ];
  const answer = [
    ['Тц. Достал. Когда ты в первый раз прервал моё веселье, я закрыл на это глаза.',6470],
    ['Но не смей забываться, низшее существо. В моём зале решаю я.',5850],
  ];
  const endings = [
    { track: 'pavel-duo-away', line: ['Миш, это существо мне надоело. И твой расклад я тоже так не оставлю. А теперь я заберу…',6390] },
    { track: 'pavel-duo-home', line: ['Миш, если хочешь кого-то поменять — выбирай. Один обмен. Сегодня я щедр.',6430] },
  ];
  const splitEnding = { track: 'pavel-duo-split', line: ['Составы меня устраивают. Открывайте последнюю карту.',3650] };
  const royalArt = 'media/season/pavel-black-gold.webp';
  const misha = [['Тогда за мной первый вопрос, кого выберешь',2650]];
  const voices = ['chronos-arrival','chronos-return','pavel-main','misha-final',
    ...endings.map(ending => ending.track), splitEnding.track];
  const voiceBuffers = new Map();
  const voiceUnlock = new AbortController();
  let voiceContext;

  function prepareVoices() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    voiceContext ??= new AudioContext();
    voiceContext.resume().then(() => {
      if (voiceContext.state !== 'running' || voiceUnlock.signal.aborted) return;
      voiceUnlock.abort();
      for (const track of voices) {
        fetch(`media/chronos/voice-${track}.mp3?v=1`)
          .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.arrayBuffer();
          })
          .then(bytes => voiceContext.decodeAudioData(bytes))
          .then(buffer => voiceBuffers.set(track,buffer))
          .catch(error => console.warn('Voice track unavailable:',track,error));
      }
    }).catch(() => {});
  }

  for (const event of ['pointerdown','touchend','keydown','click']) {
    document.addEventListener(event,prepareVoices,{capture:true,signal:voiceUnlock.signal});
  }

  function playVoice(track) {
    const buffer = voiceBuffers.get(track);
    if (!buffer || voiceContext.state !== 'running') return () => {};
    const source = voiceContext.createBufferSource();
    source.buffer = buffer;
    source.connect(voiceContext.destination);
    source.start();
    return () => { source.stop(); source.disconnect(); };
  }
  const panes = [
    [[.55,.37],[.48,.24],[.41,.2],[.38,.13],[.31,.08],[.29,0]],
    [[.55,.37],[.60,.25],[.69,.22],[.70,.15],[.77,.10],[.84,0]],
    [[.55,.37],[.69,.35],[.73,.37],[.79,.34],[.88,.35],[1,.28]],
    [[.55,.37],[.63,.47],[.71,.50],[.72,.57],[.84,.64],[1,.68]],
    [[.55,.37],[.57,.52],[.61,.63],[.58,.72],[.63,.84],[.62,1]],
    [[.55,.37],[.48,.49],[.44,.54],[.40,.66],[.32,.77],[.25,1]],
    [[.55,.37],[.41,.41],[.36,.38],[.29,.44],[.17,.46],[0,.54]],
    [[.55,.37],[.55,.31],[.51,.28],[.50,.22]],
    [[.41,.2],[.34,.21],[.31,.16],[.18,.16],[.10,.08],[0,.06]],
    [[.69,.22],[.71,.27],[.76,.29],[.81,.26],[.91,.26],[.98,.2]],
    [[.72,.57],[.66,.64],[.68,.69],[.71,.74],[.72,.88],[.77,1]],
    [[.40,.66],[.34,.64],[.28,.66],[.23,.63],[.12,.69],[0,.7]],
    [[.61,.63],[.55,.64],[.51,.61],[.46,.63]],
    [[.29,.44],[.24,.40],[.18,.38],[.09,.37],[0,.31]],
    [[.88,.35],[.86,.47],[.93,.52],[.96,.61]],
    [[.53,.42],[.51,.37],[.52,.32],[.55,.31],[.59,.34],[.60,.40],[.56,.44],[.53,.42]],
  ];
  const portraits = [
    { src:royalArt, crop:[175,137,580,590], eye:.30, rate:.0021 },
  ];
  for (const portrait of portraits) {
    portrait.image = new Image();
    portrait.image.src = portrait.src;
    portrait.image.decode().catch(() => {});
  }
  let running = false;

  function animatePortrait(node, {image, crop, eye, rate}) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context || !image.complete || !image.naturalWidth) return () => {};
    node.append(canvas);
    node.classList.add('sequence-rendered');
    const [sx, sy, sw, sh] = crop;
    const start = performance.now();
    let frame;
    let last = 0;
    const slices = 28;

    function draw(now) {
      if (now - last >= 26 || !last) {
        const width = node.clientWidth;
        const height = node.clientHeight;
        const density = Math.min(devicePixelRatio || 1, 1.25);
        if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
          canvas.width = Math.round(width * density);
          canvas.height = Math.round(height * density);
        }
        context.setTransform(density,0,0,density,0,0);
        context.clearRect(0,0,width,height);
        const scale = Math.max(width * 1.14 / sw, height * .95 / sh);
        const dstWidth = sw * scale;
        const dstHeight = sh * scale;
        const left = (width - dstWidth) * .5;
        const top = height * .392 - dstHeight * eye;
        const elapsed = reducedMotion.matches ? 0 : now - start;
        const breath = Math.sin(elapsed * rate) * height * .007;
        const glance = Math.sin(elapsed * rate * .65) * width * .005;
        const rowHeight = dstHeight / slices;
        for (let j = 0; j < slices; j++) {
          const y = j / slices;
          const neck = Math.max(0, 1 - Math.abs(y - .32) * 2.9);
          const shoulder = Math.max(0, 1 - Math.abs(y - .73) * 2.7);
          context.drawImage(image, sx, sy + j * sh / slices, sw, sh / slices,
            left + glance * neck, top + j * rowHeight + breath * shoulder, dstWidth, rowHeight + 1.4);
        }
        last = now;
      }
      if (!reducedMotion.matches) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(frame);
  }

  function paintGlass(canvas) {
    const context = canvas.getContext('2d');
    if (!context) return;
    const width = overlay.clientWidth;
    const height = overlay.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.scale(ratio, ratio);
    context.lineJoin = 'round';

    for (const [index, rays] of panes.entries()) {
      context.beginPath();
      for (const [i, [x, y]] of rays.entries()) {
        if (i === 0) context.moveTo(x * width, y * height);
        else context.lineTo(x * width, y * height);
      }
      context.strokeStyle = '#07060bba';
      context.lineWidth = index < 7 ? 3.5 : 1.9;
      context.stroke();
      context.translate(.6, -.8);
      context.strokeStyle = index < 7 ? '#e2e9decc' : '#a1a9a683';
      context.lineWidth = index < 7 ? 1.12 : .64;
      context.stroke();
      context.translate(-.6, .8);
    }
  }

  async function playSequence(signal, isOpening, exchangeSeat, revealRoyal, isMisha = false) {
    if (running || signal?.aborted) return;
    running = true;
    const local = new AbortController();
    const cancel = () => local.abort();
    const resumeMusic = window.bobrsMusic?.suspend();
    const focus = document.activeElement;
    const arena = document.querySelector('main.arena');
    const arenaWasInert = arena.inert;
    const landscape = document.createElement('div');
    landscape.className = 'sequence-landscape';
    landscape.setAttribute('aria-hidden','true');
    const subject = document.createElement('div');
    subject.className = 'sequence-subject sequence-first';
    const card = new Image();
    card.className = 'sequence-royal-card';
    card.src = isMisha ? 'media/cards/mishanya.png' : royalArt;
    card.alt = '';
    landscape.append(subject,card);
    if (!isOpening) overlay.insertBefore(landscape,caption);
    const glass = document.createElement('canvas');
    glass.className = 'sequence-glass';
    glass.hidden = true;
    glass.setAttribute('aria-hidden','true');
    if (!isOpening) overlay.append(glass);
    const skip = document.createElement('button');
    skip.className = 'sequence-skip';
    skip.textContent = 'Пропустить сцену';
    skip.type = 'button';
    overlay.append(skip);
    const speaker = document.createElement('strong');
    text.before(speaker);
    const model = document.createElement('video');
    model.className = 'sequence-model';
    model.src = isOpening ? 'media/chronos/aside-motion.mp4?v=4' : 'media/chronos/figure-motion.mp4?v=4';
    model.muted = true;
    model.playsInline = true;
    const impactTime = 7.5;
    const speechLead = isOpening ? 1000 : 850;
    const challengeLength = challenge.reduce((total,[,duration]) => total + duration,0);
    model.playbackRate = isOpening ? .91 : impactTime * 1000 / (speechLead + challengeLength);
    model.setAttribute('aria-hidden','true');
    figure.append(model);
    model.addEventListener('playing', () => figure.classList.add('sequence-model-active'), {once:true});
    let stopPortrait;
    const redraw = () => paintGlass(glass);
    const speak = async (name,lines,track) => {
      speaker.textContent = name;
      const stopVoice = playVoice(track);
      try {
        for (const [line,duration] of lines) {
          const paragraph = document.createElement('p');
          paragraph.textContent = line;
          text.replaceChildren(paragraph);
          await wait(duration,local.signal);
        }
      } finally {
        stopVoice();
      }
    };

    signal?.addEventListener('abort',cancel,{once:true});
    skip.addEventListener('click',cancel);
    try {
      arena.inert = true;
      if (isOpening) overlay.dataset.view = 'opening';
      overlay.setAttribute('aria-hidden','false');
      overlay.classList.add('show','chronos-dim');
      if (isMisha) {
        overlay.dataset.view = 'misha';
        subject.style.backgroundImage = 'url("media/captains/mishanya-full.png")';
        skip.focus({preventScroll:true});
        await wait(520,local.signal);
        caption.classList.add('sequence-caption');
        overlay.classList.add('chronos-speaking');
        await speak('Миша',misha,'misha-final');
        return;
      }
      figure.classList.add('show');
      if (!reducedMotion.matches) model.play().catch(() => {});
      skip.focus({preventScroll:true});
      await wait(speechLead,local.signal);
      caption.classList.add('sequence-caption');
      overlay.classList.add('chronos-speaking');
      if (isOpening) {
        await speak('Кронос',opening,'chronos-arrival');
        overlay.classList.add('sequence-exit');
        await wait(420,local.signal);
        return;
      }
      await speak('Кронос',challenge,'chronos-return');
      if (!reducedMotion.matches) {
        if (model.readyState && Math.abs(model.currentTime - impactTime) > .12) model.currentTime = impactTime;
        model.playbackRate = 1;
      }
      overlay.dataset.view = 'impact';
      glass.hidden = false;
      redraw();
      window.addEventListener('resize',redraw);
      if (!reducedMotion.matches) {
        glass.animate([
          { clipPath:'circle(0% at 55% 37%)', opacity:.8 },
          { clipPath:'circle(105% at 55% 37%)', opacity:.78 },
        ], { duration:320, easing:'ease-out' });
      }
      text.replaceChildren();
      await wait(reducedMotion.matches ? 380 : 1650,local.signal);
      model.pause();
      overlay.dataset.view = 'a';
      stopPortrait = animatePortrait(subject,portraits[0]);
      revealRoyal?.();
      const ending = endings[exchangeSeat] ?? splitEnding;
      const king = 'Истинный король грязнулек Павел';
      await speak(king,answer,'pavel-main');
      await speak(king,[ending.line],ending.track);
    } catch (error) {
      if (!local.signal.aborted) throw error;
      if (signal?.aborted) throw signal.reason;
    } finally {
      model.pause();
      stopPortrait?.();
      resumeMusic?.();
      signal?.removeEventListener('abort',cancel);
      window.removeEventListener('resize',redraw);
      arena.inert = arenaWasInert;
      if (document.activeElement === skip && focus instanceof HTMLElement) focus.focus({preventScroll:true});
      overlay.classList.remove('show','chronos-dim','chronos-speaking','sequence-exit');
      delete overlay.dataset.view;
      overlay.setAttribute('aria-hidden','true');
      caption.classList.remove('sequence-caption');
      figure.classList.remove('show','sequence-model-active');
      text.replaceChildren();
      for (const node of [speaker,skip,glass,landscape,model]) node.remove();
      running = false;
    }
  }

  window.chronosPresentation = {
    remark: signal => playSequence(signal,true),
    announceMisha: signal => playSequence(signal,false,null,null,true),
  };
  window.playChronosSecret91 = (signal,exchangeSeat,revealRoyal) => playSequence(signal,false,exchangeSeat,revealRoyal);
})();
