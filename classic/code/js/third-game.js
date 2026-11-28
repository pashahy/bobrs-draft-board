(() => {
  'use strict';

  const tools = document.createElement('div');
  tools.id = 'seasonTools';
  tools.setAttribute('role', 'group');
  tools.setAttribute('aria-label', 'Музыка и летопись');
  tools.innerHTML = `
    <button type="button" id="seasonMusic" aria-pressed="false">Музыка</button>
    <button type="button" id="seasonHistory">Летопись</button>`;
  const history = document.createElement('dialog');
  history.id = 'seasonChronicle';
  history.setAttribute('aria-labelledby', 'seasonChronicleTitle');
  history.innerHTML = `
    <h2 id="seasonChronicleTitle">Летопись Bobrs Battle</h2>
    <ol>
      <li><strong>Игра I. Грит против Аптеки</strong><span>Победил Грит. Паша стал MVP на Graves, и его карточка получила новый образ.</span></li>
      <li><strong>Игра II. Темис против Мартина</strong><span>Победил Темис.</span></li>
      <li><strong>Игра III. Паша против Миши</strong><span>Текущий матч.</span></li>
    </ol>
    <form method="dialog"><button>Закрыть</button></form>`;
  document.body.append(tools, history);
  const button = document.getElementById('seasonMusic');
  document.getElementById('seasonHistory').addEventListener('click', () => history.showModal());

  const score = new Audio('media/audio/castle-theme.wav');
  score.preload = 'none';
  score.loop = true;
  score.volume = .32;
  let enabled = false;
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
      enabled = false;
      button.setAttribute('aria-pressed', 'false');
    });
  }

  button.addEventListener('click', () => {
    enabled = !enabled;
    button.setAttribute('aria-pressed', String(enabled));
    update();
  });
  document.addEventListener('visibilitychange', update);
  const observer = new MutationObserver(update);
  for (const stage of [movie, firstChronos]) {
    if (stage) observer.observe(stage, { attributeFilter: ['class'] });
  }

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
