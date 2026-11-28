window.grimoireVisual = (() => {
  const atlas = new Image();
  atlas.src = 'media/grimoire/book-lighting.webp';
  const ready = atlas.decode().catch(() => {});

  // These coordinates register the extracted textures to arena-throne-room.webp.
  const left = 546;
  const top = 630;
  const width = 444;
  const height = 224;
  const cover = new Path2D('M606 784 L651 664 L717 653 L766 647 L819 654 L882 659 L935 781 L795 785 L768 800 L738 786 Z');
  const leftLeaf = new Path2D('M616 775 L657 669 Q706 653 763 667 L765 782 Q692 764 616 775 Z');
  const rightLeaf = new Path2D('M765 782 L763 667 Q828 652 878 671 L923 774 Q845 765 765 782 Z');
  const runeBands = [
    { left: 639, width: 77, phase: 0, delay: 0 },
    { left: 827, width: 72, phase: .89, delay: .31 },
  ];
  let ritual = null;

  function begin() {
    const current = { time: 0, timing: null };
    ritual = current;
    return {
      update(time, timing) {
        current.time = time;
        current.timing = timing;
      },
      finish() {
        if (ritual === current) ritual = null;
      },
    };
  }

  function smooth(value) {
    const t = Math.min(1, Math.max(0, value));
    return t * t * (3 - 2 * t);
  }

  function drawPlate(context, index, opacity, x = left, plateWidth = width) {
    if (opacity <= 0) return;
    context.globalAlpha = Math.min(1, opacity);
    context.drawImage(atlas, x - left, index * height, plateWidth, height,
      x, top, plateWidth, height);
  }

  function disposition(time, { lift, deal, settle, end }) {
    const open = smooth((time - lift) / (deal - lift)) *
      (1 - smooth((time - settle) / (end - settle)));
    const pressure = smooth(time / lift) * (1 - smooth((time - deal) / 900));
    return { open, strength: .48 * open + .34 * pressure };
  }

  function paintOpenBook(context, open) {
    const hinge = 653;
    const angle = open * 1.07;
    const projection = Math.cos(angle) - Math.sin(angle) * .84;
    context.save();
    context.clip(cover);
    context.globalAlpha = 1;
    context.fillStyle = '#160d0b';
    context.fillRect(left, top, width, height);
    const leaves = context.createLinearGradient(628, 780, 874, 664);
    leaves.addColorStop(0, '#382719');
    leaves.addColorStop(.27, '#745237');
    leaves.addColorStop(.48, '#a87b51');
    leaves.addColorStop(.58, '#68472f');
    leaves.addColorStop(.68, '#a2774b');
    leaves.addColorStop(1, '#956e49');
    context.fillStyle = leaves;
    context.globalAlpha = .64 + .30 * open;
    for (const leaf of [leftLeaf, rightLeaf]) {
      context.fill(leaf);
      context.strokeStyle = '#edc7979e';
      context.lineWidth = 1.2;
      context.stroke(leaf);
    }
    context.globalAlpha = open * .65;
    context.strokeStyle = '#2d2118';
    context.lineWidth = .8;
    for (let row = 0; row < 9; row++) {
      const y = 685 + row * 8.5;
      for (let index = 0; index < 6; index++) {
        const run = 6 + (row * 7 + index * 11) % 8;
        const x = 672 - row * 1.9 + index * 13;
        context.beginPath();
        context.moveTo(x, y - Math.sin(index * .9) * 3);
        context.lineTo(x + run, y - Math.sin((index + 1) * .9) * 3);
        context.moveTo(x + 129 + row * .8, y);
        context.lineTo(x + 129 + row * .8 + run, y - 2);
        context.stroke();
      }
    }
    context.restore();

    context.save();
    context.translate(0, hinge);
    context.scale(1, projection);
    context.translate(0, -hinge);
    context.clip(cover);
    context.globalAlpha = 1;
    context.fillStyle = '#261818';
    context.fillRect(left, top, width, height);
    drawPlate(context, 0, projection < 0 ? .43 : 1);
    context.restore();
  }

  function drawMotes(context, ember, time, strength, compact) {
    if (!ember) return;
    const count = compact ? 3 : 6;
    for (let index = 0; index < count; index++) {
      const period = 4.6 + (index % 3) * 1.07;
      const age = (time + index * 2.13) % period;
      if (age > 1.6) continue;
      const lift = age / 1.6;
      const side = index % 2 ? -1 : 1;
      const x = 768 + side * (34 + index * 9 - lift * (14 + 12 * strength)) + Math.sin(age * 2.4 + index) * 4;
      const y = 761 - index * 3 - lift * (26 + 26 * strength);
      const size = (1.9 + index % 3 * .5) * (1 - lift * .44);
      context.globalAlpha = Math.sin(Math.PI * lift) ** 2 * (.22 + strength * .46);
      context.drawImage(ember, x, y, size, size * 2.1);
    }
  }

  function paint(context, ember, ambientTime, reduced, compact) {
    if (!atlas.complete || !atlas.naturalWidth) return;

    const { time, timing } = ritual ?? {};
    const { strength, open } = timing && !reduced
      ? disposition(time, timing) : { strength: 0, open: 0 };
    const breath = reduced ? .45 : .46 + Math.sin(ambientTime * 1.15) * .22 + Math.sin(ambientTime * 2.13) * .07;
    drawPlate(context, 0, 1);
    drawPlate(context, 1, .13 + breath * .13 + strength * .59);
    for (const band of runeBands) {
      const pulse = reduced ? .18 : .16 + (Math.sin(ambientTime * 1.55 + band.phase) + 1) * .075;
      const lit = strength ? smooth((time / timing.lift - band.delay) / .75) * strength : 0;
      drawPlate(context, 2, (pulse + lit * .72) * (1 - open), band.left, band.width);
    }
    if (open > .01) paintOpenBook(context, open);
    if (!reduced) drawMotes(context, ember, ambientTime, strength, compact);
    context.globalAlpha = 1;
  }

  return { begin, paint, ready };
})();
