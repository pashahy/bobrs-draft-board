const summoningRitual = (() => {
  const timing = { lift: 520, deal: 1140, settle: 2630, end: 3360 };
  const interval = 62;
  const flightTime = 890;

  function dealCards(book, cards) {
    const origin = book.getBoundingClientRect();
    const x = origin.left + origin.width * .5;
    const y = origin.top + origin.height * .35;
    return cards.map((card, index) => {
      const target = card.getBoundingClientRect();
      const dx = x - target.left - target.width / 2;
      const dy = y - target.top - target.height / 2;
      const direction = Math.sign(dx);
      const pose = (x, y, tilt, turn, scale) =>
        `perspective(780px) translate3d(${x}px,${y}px,0) rotateX(${tilt}deg) rotateZ(${turn}deg) scale(${scale})`;
      return card.animate([
        { opacity: 0, transform: pose(dx, dy, 65, -direction * 5, .38) },
        { offset: .23, opacity: 1, transform: pose(dx * .91, dy - origin.height * .82, 38, direction * 8, .66) },
        { offset: .61, opacity: 1, transform: pose(dx * .25, dy * .23 - target.height * .47, 13, direction * 6, 1.025) },
        { opacity: 1, transform: 'none' },
      ], {
        delay: index * interval, duration: flightTime, fill: 'both',
        easing: 'cubic-bezier(.25,.62,.25,1)',
      });
    });
  }

  async function play({ book, grid, signal, onReveal, onBookFrame }) {
    if (signal.aborted || document.hidden) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches || typeof book.animate !== 'function') {
      onReveal();
      await new Promise(resolve => {
        const timer = setTimeout(finish, 300);
        signal.addEventListener('abort', finish, { once: true });
        function finish() {
          clearTimeout(timer);
          signal.removeEventListener('abort', finish);
          resolve();
        }
      });
      return;
    }

    const cards = Array.from(grid.children);
    await new Promise(resolve => {
      let frame = 0;
      let start;
      let flights = null;
      const timer = setTimeout(finish, timing.end + 700);
      signal.addEventListener('abort', finish, { once: true });
      reduced.addEventListener('change', finish, { once: true });
      document.addEventListener('visibilitychange', visibilityChanged);
      window.addEventListener('resize', finish, { once: true });

      function finish() {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        for (const animation of flights ?? []) animation.cancel();
        signal.removeEventListener('abort', finish);
        reduced.removeEventListener('change', finish);
        document.removeEventListener('visibilitychange', visibilityChanged);
        window.removeEventListener('resize', finish);
        resolve();
      }

      function visibilityChanged() {
        if (document.hidden) finish();
      }

      function draw(now) {
        start ??= now;
        const time = now - start;
        if (time >= timing.end) {
          finish();
          return;
        }
        try {
          onBookFrame?.(time, timing);
          if (time >= timing.deal && flights === null) {
            onReveal();
            flights = dealCards(book, cards);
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
