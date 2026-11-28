window.clockDamage = (() => {
  const space = 'http://www.w3.org/2000/svg';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clocks = new WeakMap();
  const cuts = [
    ['0 0, 52% 0, 46% 21%, 55% 43%, 39% 54%, 0 46%', -1, -1, -1],
    ['52% 0, 100% 0, 100% 46%, 66% 49%, 55% 43%, 46% 21%', 1, -1, 1],
    ['0 46%, 39% 54%, 52% 62%, 42% 100%, 0 100%', -1, 1, 1],
    ['55% 43%, 66% 49%, 100% 46%, 100% 100%, 42% 100%, 52% 62%, 39% 54%', 1, 1, -1],
  ];
  // Detachment, then loss of arc length, and finally dust.
  const states = [
    [0, 0, 1, 1],
    [1.75, 5, .96, 1],
    [4.5, 13, .88, .87],
    [9, 24, .71, .52],
    [23, 47, .43, 0],
  ];

  function initialize(mark) {
    const svg = mark.querySelector('svg');
    const drawing = svg.querySelector(':scope > g');
    drawing.id = mark.id + '-drawing';
    svg.classList.add('clock-original');
    const pieces = cuts.map(([shape]) => {
      const svg = document.createElementNS(space,'svg');
      const use = document.createElementNS(space,'use');
      svg.setAttribute('viewBox','0 0 400 400');
      use.setAttribute('href','#'+drawing.id);
      svg.classList.add('clock-shard');
      svg.style.clipPath = 'polygon('+shape+')';
      svg.append(use);
      mark.append(svg);
      return svg;
    });
    const clock = {stage:0,target:0,timers:[],pieces};
    clocks.set(mark,clock);
    return clock;
  }

  function paint(mark, clock, stage) {
    clock.stage = stage;
    mark.dataset.damage = String(stage);
    const [distance,angle,scale,alpha] = states[stage];
    clock.pieces.forEach((piece,index) => {
      const [,x,y,twist] = cuts[index];
      const spread = index % 2 ? 1.26 : 1;
      piece.style.transform = `translate(${x*distance*spread}%,${y*distance*.83}%) rotate(${angle*twist}deg) scale(${scale})`;
      piece.style.opacity = String(stage===3&&index===1 ? alpha*.44 : alpha);
    });
  }

  function update(mark, stage) {
    if (!mark || (!stage && !clocks.has(mark) && !mark.classList.contains('mark-active'))) return;
    const clock = clocks.get(mark) ?? initialize(mark);
    if (clock.target===stage) return;
    clock.timers.forEach(clearTimeout);
    clock.timers = [];
    clock.target = stage;
    if (stage<=clock.stage || reduced.matches) {
      paint(mark,clock,stage);
      return;
    }
    const first = clock.stage + 1;
    paint(mark,clock,first);
    for (let next=first+1;next<=stage;next++) {
      clock.timers.push(setTimeout(()=>paint(mark,clock,next),(next-first)*170));
    }
  }

  return { update };
})();
