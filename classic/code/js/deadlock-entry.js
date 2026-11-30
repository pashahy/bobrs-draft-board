(() => {
  const button = document.getElementById('goDeadlock');
  if (!button) return;

  function openLocal() {
    if (typeof window.openDeadlockDraft !== 'function') {
      alert('Модуль Deadlock не загрузился');
      return;
    }
    window.BobrsNewDraft?.closeBattle();
    document.getElementById('finish')?.classList.remove('visible');
    window.openDeadlockDraft();
  }

  const dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') {
    button.addEventListener('click', openLocal);
    return;
  }
  dialog.id = 'deadlockMode';
  dialog.setAttribute('aria-labelledby', 'deadlockModeTitle');
  dialog.innerHTML = `
    <h2 id="deadlockModeTitle">Драфт героев Deadlock</h2>
    <p>Выберите режим второго этапа</p>
    <div class="deadlock-mode-actions">
      <button type="button" id="deadlockLocal" autofocus>Локально</button>
      <a id="deadlockOnline" target="_blank" rel="noopener noreferrer">Онлайн с капитаном</a>
    </div>
    <button type="button" id="deadlockModeBack">Назад</button>
  `;
  document.body.append(dialog);

  const online = dialog.querySelector('#deadlockOnline');
  function onlinePage(teams) {
    const page = location.protocol === 'file:'
      ? new URL('https://pashahy.github.io/bobrs-draft-board/deadlock.html')
      : new URL('./deadlock.html', location.href);
    page.hash = new URLSearchParams({ teams: JSON.stringify(teams) }).toString();
    return page.href;
  }

  button.addEventListener('click', () => {
    const teams = window.BobrsNewDraft.teams().map(team => team.map(player => player.id));
    online.href = onlinePage(teams);
    dialog.showModal();
  });
  dialog.querySelector('#deadlockLocal').addEventListener('click', () => {
    dialog.close();
    openLocal();
  });
  online.addEventListener('click', () => dialog.close());
  dialog.querySelector('#deadlockModeBack').addEventListener('click', () => dialog.close());

  function installReadyDraft() {
    const trigger = document.getElementById('readyDraft');
    if (!trigger || new URLSearchParams(location.hash.slice(1)).has('campaign')) return;
    const draft = window.BobrsNewDraft;
    const setup = document.createElement('dialog');
    setup.id = 'readyDraftDialog';
    setup.setAttribute('aria-labelledby', 'readyDraftTitle');
    setup.innerHTML = `
      <h2 id="readyDraftTitle">Готовый драфт</h2>
      <p>Перетащите игроков или выберите команду в списке.</p>
      <div class="ready-columns">
        <section data-team="pool"><h3>Игроки</h3><ul></ul></section>
        <section data-team="pasha"><h3>Команда Паши <span></span></h3><ul></ul></section>
        <section data-team="misha"><h3>Команда Миши <span></span></h3><ul></ul></section>
      </div>
      <p data-ready-status role="status"></p>
      <div class="deadlock-mode-actions">
        <button type="button" data-local>К драфту героев</button>
        <button type="button" data-online>Сетевая комната</button>
        <form method="dialog"><button>Закрыть</button></form>
      </div>`;
    document.body.append(setup);
    const sections = Object.fromEntries([...setup.querySelectorAll('[data-team]')].map(node => [node.dataset.team,node]));
    const notices = setup.querySelector('[data-ready-status]');
    const localButton = setup.querySelector('[data-local]');
    const onlineButton = setup.querySelector('[data-online]');
    const rows = new Map();
    let dragged = null;

    const list = team => sections[team].querySelector('ul');
    const readTeam = team => [...list(team).children].map(row => row.dataset.player);
    function refreshTeams(message = '') {
      const teams = [readTeam('pasha'), readTeam('misha')];
      ['pasha','misha'].forEach((team, index) => {
        sections[team].querySelector('span').textContent = `${teams[index].length}/5`;
      });
      const ready = teams.every(team => team.length === 5);
      localButton.disabled = onlineButton.disabled = !ready;
      notices.textContent = message || (ready ? 'Составы готовы' : 'Нужно по пять игроков в каждой команде.');
      return teams;
    }
    function move(id, team) {
      const row = rows.get(id);
      if (!row || !sections[team]) return;
      const select = row.querySelector('select');
      if (row.parentNode === list(team)) return;
      if (team !== 'pool' && list(team).children.length >= 5) {
        select.value = row.closest('[data-team]').dataset.team;
        refreshTeams('В этой команде уже пять игроков.');
        return;
      }
      const restoreFocus = document.activeElement === select;
      list(team).append(row);
      select.value = team;
      if (restoreFocus) select.focus({preventScroll:true});
      refreshTeams();
    }
    for (const player of draft.players()) {
      const row = document.createElement('li');
      row.dataset.player = player.id;
      row.draggable = true;
      const name = document.createElement('span');
      name.textContent = player.name;
      const select = document.createElement('select');
      select.setAttribute('aria-label', player.name + ' — команда');
      select.add(new Option('Без команды', 'pool'));
      select.add(new Option('Паша', 'pasha'));
      select.add(new Option('Миша', 'misha'));
      select.addEventListener('change', () => move(player.id, select.value));
      row.append(name, select);
      row.addEventListener('dragstart', event => {
        dragged = player.id;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', player.id);
      });
      row.addEventListener('dragend', () => { dragged = null; });
      rows.set(player.id,row);
      list('pool').append(row);
    }
    for (const [team,section] of Object.entries(sections)) {
      section.addEventListener('dragover', event => { if (dragged) event.preventDefault(); });
      section.addEventListener('drop', event => {
        if (!dragged) return;
        event.preventDefault();
        move(dragged, team);
        dragged = null;
      });
    }
    trigger.addEventListener('click', () => {
      if (draft.phase() === 'idle') setup.showModal();
    });
    localButton.addEventListener('click', () => {
      if (!draft.setReadyTeams(refreshTeams())) return;
      setup.close();
      openLocal();
    });
    onlineButton.addEventListener('click', () => {
      const teams = refreshTeams();
      if (teams.every(team => team.length === 5)) location.assign(onlinePage(teams));
    });
    const gate = document.getElementById('intro-stage');
    let entered = !gate;
    const updateTrigger = () => { trigger.hidden = !entered || draft.phase() !== 'idle'; };
    gate?.addEventListener('intro:complete', () => {
      entered = true;
      updateTrigger();
    }, {once:true});
    new MutationObserver(updateTrigger).observe(document.getElementById('book'), {attributes:true,attributeFilter:['disabled']});
    refreshTeams();
    updateTrigger();
  }

  document.addEventListener('DOMContentLoaded', installReadyDraft, {once:true});
})();
