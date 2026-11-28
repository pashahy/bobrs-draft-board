(() => {
  'use strict';

  const tools = document.createElement('div');
  tools.id = 'seasonTools';
  tools.setAttribute('role', 'group');
  tools.setAttribute('aria-label', 'Звук');
  tools.innerHTML = `
    <button type="button" id="seasonMusic" aria-pressed="false">Музыка</button>`;
  const history = document.createElement('dialog');
  history.id = 'seasonChronicle';
  history.setAttribute('aria-labelledby', 'seasonChronicleTitle');
  history.innerHTML = `
    <h2 id="seasonChronicleTitle">Летопись Bobrs Battle</h2>
    <ol>
      <li><strong>Игра I. Грит против Аптеки</strong><span>Победил Грит.</span></li>
      <li><strong>Игра II. Темис против Мартина</strong><span>Победил Темис.</span></li>
      <li><strong>Игра III. Паша против Миши</strong><span>Текущий матч.</span></li>
    </ol>
    <form method="dialog"><button>Закрыть</button></form>`;
  document.body.append(tools, history);
  const button = document.getElementById('seasonMusic');

  const score = new Audio('media/audio/castle-theme.wav?v=organ');
  score.preload = 'auto';
  score.loop = true;
  score.volume = .32;
  const preference = 'bobrs-season-music';
  let enabled = true;
  try { enabled = localStorage.getItem(preference) !== 'off'; } catch {}
  let holds = 0;
  let attempt = 0;
  const movie = document.getElementById('movieFinal');
  const firstChronos = document.getElementById('chronosEvent');

  function update() {
    const pending = ++attempt;
    const filmVisible = movie?.classList.contains('active') && !movie.classList.contains('poster');
    const firstScene = firstChronos?.classList.contains('visible');
    if (!enabled || holds || document.hidden || filmVisible || firstScene) {
      score.pause();
      return;
    }
    score.play().catch(() => {
      if (attempt !== pending) return;
      button.setAttribute('aria-pressed', 'false');
    });
  }

  button.addEventListener('click', () => {
    enabled = score.paused && (!holds || !enabled);
    try { localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch {}
    update();
  });
  score.addEventListener('playing', () => button.setAttribute('aria-pressed', 'true'));
  score.addEventListener('pause', () => button.setAttribute('aria-pressed', 'false'));
  document.addEventListener('click', event => {
    if (event.target !== button && enabled && score.paused) update();
  }, {capture:true});
  document.addEventListener('visibilitychange', update);
  const observer = new MutationObserver(update);
  for (const stage of [movie, firstChronos]) {
    if (stage) observer.observe(stage, { attributeFilter: ['class'] });
  }

  update();

  window.bobrsMusic = {
    suspend() {
      holds++;
      update();
      return () => {
        holds--;
        update();
      };
    },
  };
})();
