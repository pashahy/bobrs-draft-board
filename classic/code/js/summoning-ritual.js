const summoningRitual = (() => {
  const clock = { lift: 460, deal: 1160, settle: 4040, end: 4670 };
  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = value => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };
  const image = path => {
    const sprite = new Image();
    sprite.src = path;
    sprite.decode().catch(() => {});
    return sprite;
  };
  const spirits = image('media/summoning/souls.webp');
  const fallback = image('media/captains/spirits-left.webp');
  const cardBack = image('media/images/draft-card-back.png');
  const haze = image('media/throne/fog-haze.webp');

  function compose(grid, layer, book, width, height) {
    const scene = layer.getBoundingClientRect();
    const source = book.getBoundingClientRect();
    const scale = width / scene.width;
    const yScale = height / scene.height;
    const fromX = (source.left + source.width * .50 - scene.left) * scale;
    const fromY = (source.top + source.height * .44 - scene.top) * yScale;
    const random = new Uint16Array(10 * 7);
    crypto.getRandomValues(random);
    const paths = Array.from(grid.children, (card, index) => {
      const slot = card.getBoundingClientRect();
      const sample = value => random[index * 7 + value] / 65535;
      return {
        start: clock.deal - 310 + index * 100 + sample(0) * 160,
        time: 1420 + sample(1) * 650,
        wing: (index % 2 ? 1 : -1) * (35 + sample(2) * 146) * width / 1000,
        lift: (26 + sample(3) * 102) * height / 562,
        phase: sample(4) * Math.PI * 2,
        size: (55 + sample(5) * 67) * height / 562,
        twist: (sample(6) - .5) * .78,
        tileWidth: slot.width * scale,
        tileHeight: slot.height * yScale,
        x: (slot.left + slot.width / 2 - scene.left) * scale,
        y: (slot.top + slot.height / 2 - scene.top) * yScale,
        form: index % 4,
      };
    });
    return { fromX, fromY, paths };
  }

  function makeDust(count) {
    const seeds = new Uint16Array(count * 5);
    crypto.getRandomValues(seeds);
    return Array.from({length: count}, (_, i) => {
      const [start, side, drift, life, grain] = seeds.subarray(i * 5, i * 5 + 5);
      return {
        start: 265 + start / 65535 * 2850,
        side: side / 32768 - 1,
        drift: drift / 65535 * Math.PI * 2,
        life: 620 + life / 65535 * 1900,
        size: .60 + grain / 65535 * 1.65,
        gold: i % 4 === 0,
      };
    });
  }

  function paintDust(ctx, now, dust, x, y, w, h) {
    const fade = 1 - ease((now - clock.settle) / 430);
    const unit = h / 562;
    for (const strand of dust) {
      const age = clamp((now - strand.start) / strand.life);
      if (!age || age === 1) continue;
      const rise = Math.pow(age, .72);
      const dx = strand.side * (7 + rise * 121) + Math.sin(rise * 9 + strand.drift) * (2 + 30 * rise);
      const width = strand.size * unit;
      ctx.globalAlpha = Math.sin(Math.PI * age) * fade * (strand.gold ? .91 : .76);
      ctx.fillStyle = strand.gold ? '#ffda9c' : '#c5ecf5';
      ctx.fillRect(x + dx * w / 1000, y - rise * 315 * unit, width, width * (1 + 1.6 * rise));
    }
  }

  function drawSpirit(ctx, form, width, height) {
    if (spirits.naturalWidth) {
      const sx = spirits.naturalWidth / 2;
      const sy = spirits.naturalHeight / 2;
      ctx.drawImage(spirits, form % 2 * sx, Math.floor(form / 2) * sy, sx, sy,
        -width / 2, -height * .51, width, height);
    } else if (fallback.naturalWidth) {
      const sx = fallback.naturalWidth / 5;
      const sy = fallback.naturalHeight / 4;
      ctx.drawImage(fallback, (form + 2) % 5 * sx, form * sy, sx, sy,
        -width / 2, -height * .56, width, height);
    }
  }

  function paintSoul(ctx, path, now, source) {
    const progress = (now - path.start) / path.time;
    if (progress <= 0) return;
    const t = clamp(progress);
    const travel = ease(t);
    const arc = Math.sin(Math.PI * t);
    const chase = Math.sin(path.phase + t * 13);
    const gather = ease((t - .60) / .40);
    const x = source.fromX + (path.x - source.fromX) * travel +
      path.wing * arc * (.70 + .37 * chase);
    const y = source.fromY + (path.y - source.fromY) * travel - path.lift * arc +
      chase * path.lift * .15 * arc;
    const breath = .41 + .65 * ease(t / .23);
    const height = path.size * (1.36 + .20 * chase) * breath;
    const width = path.size * (.92 + .12 * chase) * breath;

    ctx.save();
    ctx.translate(x,y);
    ctx.rotate((path.twist + chase * .19) * arc);
    ctx.globalAlpha = ease(t / .18) * (1 - gather) * .94;
    ctx.scale(1 - gather * .45, 1 + gather * .13);
    drawSpirit(ctx, path.form, width, height);
    ctx.restore();

    if (gather && cardBack.naturalWidth) {
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(path.twist * (1 - gather));
      ctx.scale(.69 + .31 * gather, .78 + .22 * gather);
      ctx.globalAlpha = gather;
      ctx.drawImage(cardBack, -path.tileWidth / 2, -path.tileHeight / 2, path.tileWidth, path.tileHeight);
      ctx.restore();
    }
  }

  async function play({ book, grid, layer, signal, onReveal, onBookFrame }) {
    if (signal.aborted || document.hidden) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) { onReveal(); return; }
    const rect = layer.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'summoning-canvas';
    canvas.setAttribute('aria-hidden','true');
    canvas.width = Math.min(1160, Math.max(480, Math.round(rect.width)));
    canvas.height = Math.round(canvas.width * rect.height / rect.width);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    layer.append(canvas);
    const { width, height } = canvas;
    const source = compose(grid, layer, book, width, height);
    const dust = makeDust(width < 750 ? 122 : 202);
    const redrawInterval = width < 750 ? 26 : 17;

    await new Promise(resolve => {
      let frame = 0;
      let start, last;
      let revealed = false;
      let finished = false;
      const timer = setTimeout(finish, clock.end + 600);
      signal.addEventListener('abort', finish, { once:true });
      window.addEventListener('resize', finish, { once:true });
      reduced.addEventListener('change', finish, { once:true });
      document.addEventListener('visibilitychange', pageHidden);

      function finish() {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        signal.removeEventListener('abort', finish);
        window.removeEventListener('resize', finish);
        reduced.removeEventListener('change', finish);
        document.removeEventListener('visibilitychange', pageHidden);
        canvas.remove();
        resolve();
      }

      function pageHidden() { if (document.hidden) finish(); }

      function draw(now) {
        start ??= now;
        const elapsed = now - start;
        if (elapsed >= clock.end) return finish();
        try {
          onBookFrame?.(elapsed, clock);
          if (elapsed >= clock.settle && !revealed) {
            revealed = true;
            onReveal();
          }
          if (last === undefined || now - last >= redrawInterval - .6) {
            last = now - ((now - (last ?? now)) % redrawInterval);
            ctx.clearRect(0,0,width,height);
            if (haze.naturalWidth && !revealed) {
              ctx.globalAlpha = .24 * ease(elapsed / 680) * (1 - ease((elapsed - 2890) / 950));
              ctx.drawImage(haze, source.fromX - width * .20, source.fromY - height * .14,
                width * .40, height * .20);
            }
            paintDust(ctx, elapsed, dust, source.fromX, source.fromY, width, height);
            ctx.globalAlpha = 1;
            if (!revealed) for (const path of source.paths) paintSoul(ctx, path, elapsed, source);
          }
          frame = requestAnimationFrame(draw);
        } catch (error) {
          console.warn('Summoning animation recovered:', error);
          finish();
        }
      }
      frame = requestAnimationFrame(draw);
    });
  }

  return { play };
})();
