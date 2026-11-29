globalThis.royalExchange = (() => {
  const duo = ['preset-3','preset-4'];
  const owner = teams => teams.findIndex(team => duo.every(id => team.includes(id)));
  function recipient(teams, remaining) {
    if (remaining !== 1 || teams[0].length + teams[1].length !== 9) return null;
    const holder = owner(teams);
    return holder < 0 ? null : 1 - holder;
  }
  function validSwap(teams, side, ids) {
    return (side === 0 || side === 1) && Array.isArray(ids) && ids.length === 2 &&
      ids[0] !== ids[1] && teams[side].includes(ids[0]) && teams[1-side].includes(ids[1]);
  }

  let view;
  function close() {
    if (view?.dialog.open) view.dialog.close();
    view = null;
  }

  function refresh() {
    if (!view) return;
    const { dialog, allowed, picked, teams, side } = view;
    const editable = allowed() && !view.busy;
    for (const button of dialog.querySelectorAll('[data-team]')) {
      button.disabled = !editable;
      button.setAttribute('aria-pressed', String(picked[Number(button.dataset.team)] === button.dataset.id));
    }
    const source = teams[side].find(card => card.id === picked[side]);
    const target = teams[1-side].find(card => card.id === picked[1-side]);
    dialog.querySelector('[data-confirm]').disabled = !editable || !source || !target;
    dialog.querySelector('[data-pass]').disabled = !editable;
    dialog.querySelector('[data-summary]').textContent = source && target ?
      `Отдаёт: ${source.name} · получает: ${target.name}` : 'По одной карте из каждой команды';
    const captain = side === 0 ? 'Павел' : 'Миша';
    dialog.querySelector('[data-role]').textContent = allowed() ?
      captain + ' может провести один обмен' : 'Решение принимает ' + captain;
  }

  function open({teams, side, allowed, dispatch}) {
    close();
    const dialog = document.getElementById('royalExchange');
    const picked = [null,null];
    view = { dialog, teams, side, allowed, picked, busy:false };
    const active = view;
    const columns = dialog.querySelectorAll('[data-column]');
    teams.forEach((team,index) => {
      columns[index].replaceChildren();
      for (const card of team) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.team = String(index);
        button.dataset.id = card.id;
        const image = new Image();
        image.src = card.image;
        image.alt = '';
        const title = document.createElement('span');
        title.textContent = card.name;
        button.append(image,title);
        button.onclick = () => {
          if (view !== active || active.busy || !allowed()) return;
          picked[index] = picked[index] === card.id ? null : card.id;
          refresh();
        };
        columns[index].append(button);
      }
    });
    const submit = (kind,payload) => {
      if (view !== active || active.busy || !allowed()) return;
      active.busy = true;
      refresh();
      if (dispatch(kind,payload) === false) {
        active.busy = false;
        refresh();
      }
    };
    dialog.querySelector('[data-confirm]').onclick = () => {
      const payload = [picked[side],picked[1-side]];
      if (validSwap(teams.map(team=>team.map(card=>card.id)),side,payload)) submit('exchange',payload);
    };
    dialog.querySelector('[data-pass]').onclick = () => submit('decline');
    dialog.oncancel = event => event.preventDefault();
    refresh();
    dialog.showModal();
  }

  async function animateSwap(ids) {
    if (!view || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cards = ids.map(id => Array.from(view.dialog.querySelectorAll('[data-id]'))
      .find(button => button.dataset.id === id));
    if (cards.some(card => !card || typeof card.animate !== 'function')) return;
    const positions = cards.map(card => card.getBoundingClientRect());
    const animations = cards.map((card,index) => {
      const from = positions[index];
      const to = positions[1-index];
      const x = to.left-from.left+(to.width-from.width)/2;
      const y = to.top-from.top+(to.height-from.height)/2;
      card.classList.add('royal-moving');
      return card.animate([
        {transform:'none',filter:'brightness(1)'},
        {transform:`translate(${x*.52}px,${y*.5+(index===0?-22:18)}px) scale(1.09)`,filter:'brightness(1.34)'},
        {transform:`translate(${x}px,${y}px)`,filter:'brightness(1)'},
      ],{duration:560,easing:'cubic-bezier(.23,.72,.24,1)',fill:'forwards'});
    });
    let watchdog;
    try {
      await Promise.race([
        Promise.allSettled(animations.map(animation=>animation.finished)),
        new Promise(resolve=>{ watchdog=setTimeout(resolve,740); }),
      ]);
    } finally { clearTimeout(watchdog); }
  }

  return { owner, recipient, validSwap, open, close, refresh, animateSwap };
})();
